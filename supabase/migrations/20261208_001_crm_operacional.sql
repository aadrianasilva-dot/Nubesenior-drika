-- CRM Operacional: PostgreSQL com login SQL próprio (sem Supabase Auth).
-- Aplicar uma vez no SQL Editor do projeto Supabase de destino.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.crm_users (
 id uuid primary key default gen_random_uuid(),
 email text not null unique,
 display_name text not null,
 password_hash text not null,
 is_active boolean not null default true,
 must_change_password boolean not null default true,
 login_failures integer not null default 0,
 locked_until timestamptz,
 last_login_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.crm_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.crm_users(id) on delete cascade,
 token_hash text not null unique,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz
);
create index if not exists crm_sessions_user_idx on public.crm_sessions(user_id);
create index if not exists crm_sessions_expiry_idx on public.crm_sessions(expires_at);

create table if not exists public.crm_clients (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.crm_users(id) on delete cascade,
 name text not null, document text, phone text, email text, institution text,
 status text not null default 'em_andamento', notes text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.crm_tasks (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.crm_users(id) on delete cascade,
 client_id uuid references public.crm_clients(id) on delete set null,
 title text not null, category text not null default 'atendimento', description text,
 due_date date, priority text not null default 'media', status text not null default 'pendente',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.crm_processes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.crm_users(id) on delete cascade,
 client_id uuid references public.crm_clients(id) on delete set null,
 process_number text, court text, process_type text not null default 'civel',
 status text not null default 'em_andamento', next_deadline date, notes text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.crm_activities (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.crm_users(id) on delete cascade,
 client_id uuid references public.crm_clients(id) on delete set null,
 channel text not null default 'interno', subject text not null, description text,
 outcome text, contacted_at timestamptz not null default now(),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.crm_institutions (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.crm_users(id) on delete cascade,
 name text not null, kind text not null default 'financeira', contact_name text,
 phone text, email text, notes text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(owner_id,name)
);

create table if not exists public.crm_settings (
 user_id uuid primary key references public.crm_users(id) on delete cascade,
 theme text not null default 'azul', updated_at timestamptz not null default now()
);

create index if not exists crm_clients_owner_created_idx on public.crm_clients(owner_id,created_at desc);
create index if not exists crm_tasks_owner_due_idx on public.crm_tasks(owner_id,due_date);
create index if not exists crm_tasks_client_id_idx on public.crm_tasks(client_id);
create index if not exists crm_processes_owner_deadline_idx on public.crm_processes(owner_id,next_deadline);
create index if not exists crm_processes_client_id_idx on public.crm_processes(client_id);
create index if not exists crm_activities_owner_contacted_idx on public.crm_activities(owner_id,contacted_at desc);
create index if not exists crm_activities_client_id_idx on public.crm_activities(client_id);
create index if not exists crm_institutions_owner_name_idx on public.crm_institutions(owner_id,name);

alter table public.crm_users enable row level security;
alter table public.crm_sessions enable row level security;
alter table public.crm_clients enable row level security;
alter table public.crm_tasks enable row level security;
alter table public.crm_processes enable row level security;
alter table public.crm_activities enable row level security;
alter table public.crm_institutions enable row level security;
alter table public.crm_settings enable row level security;

-- Sem acesso direto às tabelas via API REST. O acesso é apenas pelas funções SQL abaixo.
revoke all on public.crm_users,public.crm_sessions,public.crm_clients,public.crm_tasks,
 public.crm_processes,public.crm_activities,public.crm_institutions,public.crm_settings
from anon,authenticated,public;
grant usage on schema public to anon;

create or replace function public.crm_login(p_email text,p_password text)
returns jsonb language plpgsql security definer set search_path=public,extensions
as $$
declare v_user public.crm_users%rowtype; v_token text;
begin
 select * into v_user from public.crm_users where lower(email)=lower(trim(coalesce(p_email,''))) limit 1;
 if not found or not v_user.is_active then return jsonb_build_object('ok',false,'error','E-mail ou senha inválidos.'); end if;
 if v_user.locked_until is not null and v_user.locked_until>now() then return jsonb_build_object('ok',false,'error','Acesso temporariamente bloqueado.'); end if;
 if crypt(coalesce(p_password,''),v_user.password_hash)<>v_user.password_hash then
  update public.crm_users set login_failures=case when locked_until is not null and locked_until<=now() then 1 else login_failures+1 end,
   locked_until=case when (case when locked_until is not null and locked_until<=now() then 1 else login_failures+1 end)>=5 then now()+interval '15 minutes' else null end,
   updated_at=now() where id=v_user.id;
  return jsonb_build_object('ok',false,'error','E-mail ou senha inválidos.');
 end if;
 update public.crm_users set login_failures=0,locked_until=null,last_login_at=now(),updated_at=now() where id=v_user.id;
 v_token:=encode(gen_random_bytes(32),'hex');
 insert into public.crm_sessions(user_id,token_hash,expires_at) values(v_user.id,encode(digest(v_token,'sha256'),'hex'),now()+interval '8 hours');
 return jsonb_build_object('ok',true,'token',v_token,'user',jsonb_build_object('id',v_user.id,'email',v_user.email,'display_name',v_user.display_name,'must_change_password',v_user.must_change_password));
end $$;

create or replace function public.crm_session(p_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions
as $$
declare v_result jsonb;
begin
 select jsonb_build_object('id',u.id,'email',u.email,'display_name',u.display_name,'must_change_password',u.must_change_password)
 into v_result from public.crm_sessions s join public.crm_users u on u.id=s.user_id
 where s.token_hash=encode(digest(coalesce(p_token,''),'sha256'),'hex') and s.revoked_at is null and s.expires_at>now() and u.is_active=true limit 1;
 return v_result;
end $$;

create or replace function public.crm_logout(p_token text)
returns boolean language plpgsql security definer set search_path=public,extensions
as $$
begin
 update public.crm_sessions set revoked_at=now()
 where token_hash=encode(digest(coalesce(p_token,''),'sha256'),'hex') and revoked_at is null;
 return true;
end $$;

create or replace function public.crm_finish_setup(p_token text,p_new_password text)
returns jsonb language plpgsql security definer set search_path=public,extensions
as $$
declare v_user_id uuid; v_user public.crm_users%rowtype;
begin
 select u.id into v_user_id from public.crm_sessions s join public.crm_users u on u.id=s.user_id
 where s.token_hash=encode(digest(coalesce(p_token,''),'sha256'),'hex') and s.revoked_at is null and s.expires_at>now() and u.is_active=true limit 1;
 if v_user_id is null then return jsonb_build_object('ok',false,'error','Sessão expirada. Entre novamente.'); end if;
 select * into v_user from public.crm_users where id=v_user_id for update;
 if not v_user.must_change_password then return jsonb_build_object('ok',false,'error','A configuração inicial já foi concluída.'); end if;
 if length(coalesce(p_new_password,''))<12 or p_new_password !~ '[A-Za-z]' or p_new_password !~ '[0-9]' then
  return jsonb_build_object('ok',false,'error','A nova senha precisa ter ao menos 12 caracteres, com letras e números.');
 end if;
 update public.crm_users set password_hash=crypt(p_new_password,gen_salt('bf',12)),must_change_password=false,login_failures=0,locked_until=null,updated_at=now() where id=v_user_id;
 return jsonb_build_object('ok',true,'user',jsonb_build_object('id',v_user.id,'email',v_user.email,'display_name',v_user.display_name,'must_change_password',false));
end $$;

create or replace function public.crm_records(p_token text,p_action text,p_entity text,p_record_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions
as $$
declare v_user_id uuid; v_table text; v_allowed text[]; v_defaults jsonb:='{}'::jsonb; v_payload jsonb:='{}'::jsonb; v_columns text; v_result jsonb; v_input_count integer; v_allowed_count integer;
begin
 select u.id into v_user_id from public.crm_sessions s join public.crm_users u on u.id=s.user_id
 where s.token_hash=encode(digest(coalesce(p_token,''),'sha256'),'hex') and s.revoked_at is null and s.expires_at>now() and u.is_active=true limit 1;
 if v_user_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 case p_entity
 when 'clients' then v_table:='crm_clients';v_allowed:=array['name','document','phone','email','institution','status','notes'];v_defaults:=jsonb_build_object('status','em_andamento');
 when 'tasks' then v_table:='crm_tasks';v_allowed:=array['client_id','title','category','description','due_date','priority','status'];v_defaults:=jsonb_build_object('category','atendimento','priority','media','status','pendente');
 when 'processes' then v_table:='crm_processes';v_allowed:=array['client_id','process_number','court','process_type','status','next_deadline','notes'];v_defaults:=jsonb_build_object('process_type','civel','status','em_andamento');
 when 'activities' then v_table:='crm_activities';v_allowed:=array['client_id','channel','subject','description','outcome','contacted_at'];v_defaults:=jsonb_build_object('channel','interno','contacted_at',now());
 when 'institutions' then v_table:='crm_institutions';v_allowed:=array['name','kind','contact_name','phone','email','notes'];v_defaults:=jsonb_build_object('kind','financeira');
 else raise exception 'Área não permitida.';
 end case;
 if p_action='list' then
  execute format('select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),''[]''::jsonb) from (select * from public.%I where owner_id=$1 order by created_at desc limit 300) q',v_table) into v_result using v_user_id;
  return coalesce(v_result,'[]'::jsonb);
 end if;
 select count(*) into v_input_count from jsonb_object_keys(coalesce(p_data,'{}'::jsonb)) k where k<>all(array['id','owner_id','created_at','updated_at']);
 select count(*) into v_allowed_count from jsonb_object_keys(coalesce(p_data,'{}'::jsonb)) k where k=any(v_allowed);
 if v_input_count<>v_allowed_count then raise exception 'Campo não permitido para esta área.'; end if;
 select coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb) into v_payload from jsonb_each(coalesce(p_data,'{}'::jsonb)) e where e.key=any(v_allowed);
 if p_action='create' then
  v_payload:=v_defaults||v_payload||jsonb_build_object('id',gen_random_uuid(),'owner_id',v_user_id,'created_at',now(),'updated_at',now());
  execute format('insert into public.%I as rec select (jsonb_populate_record(null::public.%I,$1)).* returning to_jsonb(rec)',v_table,v_table) into v_result using v_payload;
  return v_result;
 elsif p_action='update' then
  if p_record_id is null then raise exception 'ID obrigatório.'; end if;
  v_payload:=v_payload||jsonb_build_object('updated_at',now());
  select string_agg(format('%I',e.key),', ' order by e.key) into v_columns from jsonb_object_keys(v_payload) e(key);
  if v_columns is null then raise exception 'Informe ao menos um campo para atualizar.'; end if;
  execute format('update public.%I as rec set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1)) where rec.id=$2 and rec.owner_id=$3 returning to_jsonb(rec)',v_table,v_columns,v_columns,v_table) into v_result using v_payload,p_record_id,v_user_id;
  if v_result is null then raise exception 'Registro não encontrado.'; end if; return v_result;
 elsif p_action='delete' then
  if p_record_id is null then raise exception 'ID obrigatório.'; end if;
  execute format('delete from public.%I as rec where rec.id=$1 and rec.owner_id=$2 returning to_jsonb(rec)',v_table) into v_result using p_record_id,v_user_id;
  if v_result is null then raise exception 'Registro não encontrado.'; end if; return v_result;
 end if;
 raise exception 'Operação inválida.';
end $$;

revoke all on function public.crm_login(text,text) from public,authenticated;
revoke all on function public.crm_session(text) from public,authenticated;
revoke all on function public.crm_logout(text) from public,authenticated;
revoke all on function public.crm_finish_setup(text,text) from public,authenticated;
revoke all on function public.crm_records(text,text,text,uuid,jsonb) from public,authenticated;
grant execute on function public.crm_login(text,text) to anon;
grant execute on function public.crm_session(text) to anon;
grant execute on function public.crm_logout(text) to anon;
grant execute on function public.crm_finish_setup(text,text) to anon;
grant execute on function public.crm_records(text,text,text,uuid,jsonb) to anon;
