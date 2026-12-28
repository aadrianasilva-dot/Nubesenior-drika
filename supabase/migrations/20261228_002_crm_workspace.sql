-- NubeSenior V2: perfis de acesso, documentos, indicadores e transferência.
-- Preserva as tabelas existentes e a autenticação de sessão própria.
begin;
alter table public.crm_users add column if not exists role text not null default 'operador';
alter table public.crm_users drop constraint if exists crm_users_role_check;
alter table public.crm_users add constraint crm_users_role_check check(role in ('admin','gestor','operador'));
-- A administradora existente, proprietária deste ambiente, mantém sua senha.
update public.crm_users set role='admin'
where lower(email)='getassessoria.adrianasilva@gmail.com' and is_active=true;
create unique index if not exists crm_users_email_ci_idx on public.crm_users(lower(email));

create table if not exists public.crm_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.crm_users(id) on delete cascade,
  client_id uuid references public.crm_clients(id) on delete set null,
  kind text not null check(kind in ('relatorio','dossie','apontamento','comparativo')),
  title text not null check(length(trim(title)) between 2 and 180),
  body text not null default '' check(length(body)<=100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crm_documents_owner_idx on public.crm_documents(owner_id,updated_at desc);
create index if not exists crm_documents_client_idx on public.crm_documents(client_id);
alter table public.crm_documents enable row level security;
revoke all on public.crm_documents from public,anon,authenticated;

create table if not exists public.crm_user_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null references public.crm_users(id),
 target_id uuid not null references public.crm_users(id),
 action text not null,
 created_at timestamptz not null default now()
);
create index if not exists crm_user_audit_actor_idx on public.crm_user_audit(actor_id,created_at desc);
create index if not exists crm_user_audit_target_idx on public.crm_user_audit(target_id);
alter table public.crm_user_audit enable row level security;
revoke all on public.crm_user_audit from public,anon,authenticated;

-- Protege vínculos entre registros e clientes mesmo em chamadas RPC diretas.
create or replace function public.crm_check_client_owner()
returns trigger language plpgsql security invoker set search_path=''
as $$
begin
 if new.client_id is not null and not exists (
   select 1 from public.crm_clients where id=new.client_id and owner_id=new.owner_id
 ) then raise exception 'Cliente não pertence ao seu espaço de trabalho.'; end if;
 return new;
end $$;
revoke all on function public.crm_check_client_owner() from public,anon,authenticated;
drop trigger if exists crm_tasks_check_client on public.crm_tasks;
create trigger crm_tasks_check_client before insert or update of client_id,owner_id on public.crm_tasks
for each row execute function public.crm_check_client_owner();
drop trigger if exists crm_processes_check_client on public.crm_processes;
create trigger crm_processes_check_client before insert or update of client_id,owner_id on public.crm_processes
for each row execute function public.crm_check_client_owner();
drop trigger if exists crm_activities_check_client on public.crm_activities;
create trigger crm_activities_check_client before insert or update of client_id,owner_id on public.crm_activities
for each row execute function public.crm_check_client_owner();
drop trigger if exists crm_documents_check_client on public.crm_documents;
create trigger crm_documents_check_client before insert or update of client_id,owner_id on public.crm_documents
for each row execute function public.crm_check_client_owner();

-- Única entrada RPC dos módulos V2. Como o login é próprio, a sessão é
-- validada pela assinatura criptográfica do token e pela conta ativa.
create or replace function public.crm_workspace(p_token text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 actor public.crm_users%rowtype; target_user public.crm_users%rowtype;
 target_id uuid; client_id_value uuid; doc_id uuid; result jsonb;
 new_email text; new_name text; new_role text; temp_password text;
 kind_value text; title_value text; body_value text;
 entity_value text; table_value text; rows_value jsonb; item jsonb;
 page_offset integer; page_limit integer; imported integer:=0;
 from_date date; to_date date; today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 select u.* into actor from public.crm_sessions s join public.crm_users u on u.id=s.user_id
 where s.token_hash=encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex')
 and s.revoked_at is null and s.expires_at>now() and u.is_active and not u.must_change_password
 limit 1;
 if not found then raise exception 'Sessão inválida ou primeiro acesso não concluído.'; end if;
 if p_action='access' then
  return jsonb_build_object('role',actor.role,'can_manage_users',actor.role='admin','can_transfer',actor.role in ('admin','gestor'));
 end if;
 if p_action in ('users-list','user-create','user-update','user-reset','audit-list') then
  if actor.role<>'admin' then raise exception 'Acesso restrito à administração.'; end if;
  if p_action='users-list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.display_name),'[]'::jsonb) into result
   from (select id,email,display_name,role,is_active,must_change_password,last_login_at,created_at from public.crm_users) q;
   return result;
  elsif p_action='audit-list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb) into result
   from (select a.id,a.action,a.created_at, u.display_name as target_name
    from public.crm_user_audit a join public.crm_users u on u.id=a.target_id order by a.created_at desc limit 50) q;
   return result;
  elsif p_action='user-create' then
   new_email:=lower(trim(coalesce(p_data->>'email','')));
   new_name:=trim(coalesce(p_data->>'display_name',''));
   new_role:=coalesce(p_data->>'role','operador');
   temp_password:=coalesce(p_data->>'password','');
   if new_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(new_email)>254
      or length(new_name) not between 2 and 180 or new_role not in ('gestor','operador')
   then raise exception 'Informe nome, e-mail e perfil válidos.'; end if;
   if length(temp_password)<12 or octet_length(temp_password)>72 or temp_password !~ '[A-Za-z]' or temp_password !~ '[0-9]'
   then raise exception 'Use uma senha provisória de 12 a 72 bytes, com letras e números.'; end if;
   if exists(select 1 from public.crm_users where lower(email)=new_email) then raise exception 'E-mail já cadastrado.'; end if;
   insert into public.crm_users(email,display_name,role,password_hash,is_active,must_change_password)
   values(new_email,new_name,new_role,extensions.crypt(temp_password,extensions.gen_salt('bf',12)),true,true)
   returning id into target_id;
  else
   target_id:=nullif(p_data->>'id','')::uuid;
   select * into target_user from public.crm_users where id=target_id for update;
   if not found or target_user.role='admin' or target_user.id=actor.id then raise exception 'Conta administrativa protegida.'; end if;
   if p_action='user-update' then
    new_name:=trim(coalesce(p_data->>'display_name',target_user.display_name));
    new_role:=coalesce(p_data->>'role',target_user.role);
    if length(new_name) not between 2 and 180 or new_role not in ('gestor','operador')
      then raise exception 'Perfil ou nome inválido.'; end if;
    update public.crm_users set display_name=new_name,role=new_role,
      is_active=coalesce((p_data->>'is_active')::boolean,is_active),updated_at=now() where id=target_id;
   else
    temp_password:=coalesce(p_data->>'password','');
    if length(temp_password)<12 or octet_length(temp_password)>72 or temp_password !~ '[A-Za-z]' or temp_password !~ '[0-9]'
      then raise exception 'Use uma senha provisória de 12 a 72 bytes, com letras e números.'; end if;
    update public.crm_users set password_hash=extensions.crypt(temp_password,extensions.gen_salt('bf',12)),
      must_change_password=true,login_failures=0,locked_until=null,updated_at=now() where id=target_id;
   end if;
   -- Mudanças de acesso invalidam sessões anteriores da conta afetada.
   update public.crm_sessions set revoked_at=now() where user_id=target_id and revoked_at is null;
  end if;
  insert into public.crm_user_audit(actor_id,target_id,action) values(actor.id,target_id,p_action);
  return jsonb_build_object('ok',true,'id',target_id);
 end if;

 if p_action='documents-list' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc),'[]'::jsonb) into result from
    (select d.id,d.client_id,d.kind,d.title,d.body,d.created_at,d.updated_at,c.name as client_name
     from public.crm_documents d left join public.crm_clients c on c.id=d.client_id and c.owner_id=actor.id
     where d.owner_id=actor.id order by d.updated_at desc limit 500) q;
  return result;
 elsif p_action='document-save' then
  doc_id:=nullif(p_data->>'id','')::uuid;
  client_id_value:=nullif(p_data->>'client_id','')::uuid;
  kind_value:=p_data->>'kind'; title_value:=trim(coalesce(p_data->>'title','')); body_value:=coalesce(p_data->>'body','');
  if kind_value not in ('relatorio','dossie','apontamento','comparativo') or kind_value is null
     or length(title_value) not between 2 and 180 or length(body_value)>100000 then raise exception 'Documento inválido.'; end if;
  if doc_id is null then
    insert into public.crm_documents(owner_id,client_id,kind,title,body) values(actor.id,client_id_value,kind_value,title_value,body_value) returning id into doc_id;
  else
    update public.crm_documents set client_id=client_id_value,kind=kind_value,title=title_value,body=body_value,updated_at=now()
    where id=doc_id and owner_id=actor.id;
    if not found then raise exception 'Documento não encontrado.'; end if;
  end if;
  return jsonb_build_object('ok',true,'id',doc_id);
 elsif p_action='document-delete' then
  delete from public.crm_documents where id=nullif(p_data->>'id','')::uuid and owner_id=actor.id;
  if not found then raise exception 'Documento não encontrado.'; end if;
  return jsonb_build_object('ok',true);
 elsif p_action='client-context' then
  client_id_value:=nullif(p_data->>'client_id','')::uuid;
  select to_jsonb(c)-'owner_id' into result from public.crm_clients c where c.id=client_id_value and c.owner_id=actor.id;
  if result is null then raise exception 'Cliente não encontrado.'; end if;
  return jsonb_build_object('client',result,
   'tasks',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select title,category,status,priority,due_date,description from public.crm_tasks where client_id=client_id_value and owner_id=actor.id order by created_at desc limit 100) q),
   'processes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select process_number,court,process_type,status,next_deadline,notes from public.crm_processes where client_id=client_id_value and owner_id=actor.id order by created_at desc limit 100) q),
   'activities',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select subject,channel,contacted_at,description,outcome from public.crm_activities where client_id=client_id_value and owner_id=actor.id order by contacted_at desc limit 100) q));
 end if;

 if p_action='dashboard' then
  from_date:=coalesce(nullif(p_data->>'from','')::date,date_trunc('month',today)::date);
  to_date:=coalesce(nullif(p_data->>'to','')::date,today);
  if from_date>to_date or to_date-from_date>366 then raise exception 'Escolha um período de até 366 dias.'; end if;
  return jsonb_build_object(
   'clients_total',(select count(*) from public.crm_clients where owner_id=actor.id),
   'clients_new',(select count(*) from public.crm_clients where owner_id=actor.id and (created_at at time zone 'America/Sao_Paulo')::date between from_date and to_date),
   'tasks_open',(select count(*) from public.crm_tasks where owner_id=actor.id and status in ('pendente','em_andamento')),
   'tasks_overdue',(select count(*) from public.crm_tasks where owner_id=actor.id and status in ('pendente','em_andamento') and due_date<today),
   'processes_active',(select count(*) from public.crm_processes where owner_id=actor.id and status<>'encerrado'),
   'processes_overdue',(select count(*) from public.crm_processes where owner_id=actor.id and status<>'encerrado' and next_deadline<today),
   'deadlines_week',(select count(*) from public.crm_tasks where owner_id=actor.id and status in ('pendente','em_andamento') and due_date between today and today+7)+(select count(*) from public.crm_processes where owner_id=actor.id and status<>'encerrado' and next_deadline between today and today+7),
   'activities_period',(select count(*) from public.crm_activities where owner_id=actor.id and (contacted_at at time zone 'America/Sao_Paulo')::date between from_date and to_date),
   'tasks_created',(select count(*) from public.crm_tasks where owner_id=actor.id and (created_at at time zone 'America/Sao_Paulo')::date between from_date and to_date),
   'tasks_done',(select count(*) from public.crm_tasks where owner_id=actor.id and status='concluida' and (created_at at time zone 'America/Sao_Paulo')::date between from_date and to_date),
   'client_status',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from public.crm_clients where owner_id=actor.id group by status) q),
   'task_status',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from public.crm_tasks where owner_id=actor.id group by status) q),
   'channels',(select coalesce(jsonb_object_agg(channel,n),'{}'::jsonb) from (select channel,count(*) n from public.crm_activities where owner_id=actor.id and (contacted_at at time zone 'America/Sao_Paulo')::date between from_date and to_date group by channel) q),
   'months',(select coalesce(jsonb_agg(to_jsonb(q) order by q.month_key),'[]'::jsonb) from (select to_char((contacted_at at time zone 'America/Sao_Paulo')::date,'YYYY-MM') as month_key,count(*) total from public.crm_activities where owner_id=actor.id and (contacted_at at time zone 'America/Sao_Paulo')::date between from_date and to_date group by 1) q)
  );
 end if;

 if p_action in ('export','import') then
  if actor.role not in ('admin','gestor') then raise exception 'Importação e exportação restritas à gestão.'; end if;
  entity_value:=p_data->>'entity';
  case entity_value
   when 'clients' then table_value:='crm_clients';
   when 'tasks' then table_value:='crm_tasks';
   when 'processes' then table_value:='crm_processes';
   when 'activities' then table_value:='crm_activities';
   when 'institutions' then table_value:='crm_institutions';
   else raise exception 'Área de transferência inválida.';
  end case;
  if p_action='export' then
   page_offset:=greatest(0,coalesce((p_data->>'offset')::integer,0));
   page_limit:=least(500,greatest(1,coalesce((p_data->>'limit')::integer,500)));
   execute format('select coalesce(jsonb_agg(to_jsonb(q)-''owner_id'' order by q.id),''[]''::jsonb) from (select * from public.%I where owner_id=$1 order by id offset $2 limit $3) q',table_value)
      into result using actor.id,page_offset,page_limit;
   return result;
  else
   rows_value:=p_data->'rows';
   if rows_value is null or jsonb_typeof(rows_value)<>'array' then raise exception 'Formato de importação inválido.'; end if;
   if jsonb_array_length(rows_value) not between 1 and 200 or octet_length(rows_value::text)>1000000 then raise exception 'Importe até 200 linhas por vez (1 MB de dados).'; end if;
   for item in select value from jsonb_array_elements(rows_value) loop
    imported:=imported+1;
    begin
     if jsonb_typeof(item)<>'object' then raise exception 'Linha inválida.'; end if;
     perform public.crm_records(p_token,'create',entity_value,null,item-'id'-'owner_id'-'created_at'-'updated_at');
    exception when others then raise exception 'Linha %: %. Nenhum registro desta importação foi salvo.',imported,sqlerrm;
    end;
   end loop;
   return jsonb_build_object('ok',true,'imported',imported);
  end if;
 end if;
 raise exception 'Operação inválida.';
end $$;
revoke all on function public.crm_workspace(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_workspace(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
