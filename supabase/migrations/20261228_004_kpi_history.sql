-- Histórico de indicadores: dados consolidados ficam separados dos registros operacionais.
begin;
create table if not exists public.crm_kpi_snapshots (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.crm_users(id) on delete cascade,
 period_start date not null,
 period_end date not null check(period_end>=period_start),
 source_name text not null check(length(source_name) between 1 and 240),
 metrics jsonb not null check(jsonb_typeof(metrics)='object'),
 imported_at timestamptz not null default now(),
 unique(owner_id,period_start,period_end,metrics)
);
create index if not exists crm_kpi_snapshots_owner_idx on public.crm_kpi_snapshots(owner_id,period_end desc,imported_at desc);
alter table public.crm_kpi_snapshots enable row level security;
revoke all on public.crm_kpi_snapshots from public,anon,authenticated;

create or replace function public.crm_kpi_history(p_token text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare actor public.crm_users%rowtype; start_date date; end_date date;
 vals jsonb; entry record; result jsonb; inserted_id uuid; source_value text;
 allowed text[]:=array['clients_total','clients_new','tasks_open','tasks_overdue','processes_active','processes_overdue','deadlines_week','activities_period','completion_rate'];
begin
 select u.* into actor from public.crm_sessions s join public.crm_users u on u.id=s.user_id
 where s.token_hash=encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex')
 and s.revoked_at is null and s.expires_at>now() and u.is_active and not u.must_change_password
 limit 1;
 if not found then raise exception 'Sessão inválida ou primeiro acesso não concluído.'; end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.period_end desc,q.imported_at desc),'[]'::jsonb) into result
   from (select id,period_start,period_end,source_name,metrics,imported_at from public.crm_kpi_snapshots
    where owner_id=actor.id order by period_end desc,imported_at desc limit 500) q;
  return result;
 end if;
 if p_action<>'import' then raise exception 'Operação inválida.'; end if;
 if actor.role not in ('admin','gestor') then raise exception 'Importação restrita à gestão.'; end if;
 vals:=p_data->'metrics';
 if vals is null or jsonb_typeof(vals)<>'object' or vals='{}'::jsonb then raise exception 'Indicadores inválidos.'; end if;
 if octet_length(vals::text)>4096 then raise exception 'Arquivo de indicadores inválido.'; end if;
 for entry in select key,value from jsonb_each(vals) loop
  if not entry.key=any(allowed) then raise exception 'Indicador desconhecido.'; end if;
  if entry.value='null'::jsonb then continue; end if;
  if jsonb_typeof(entry.value)<>'number' then raise exception 'Valores devem ser numéricos.'; end if;
  if entry.key='completion_rate' then
   if (entry.value::text)::numeric not between 0 and 100 then raise exception 'Taxa de conclusão fora do intervalo.'; end if;
  elsif (entry.value::text)::numeric not between 0 and 1000000000 or trunc((entry.value::text)::numeric)<>(entry.value::text)::numeric then
   raise exception 'Os indicadores de contagem devem ser inteiros não negativos.';
  end if;
 end loop;
 start_date:=nullif(p_data->>'from','')::date; end_date:=nullif(p_data->>'to','')::date;
 if start_date is null or end_date is null or start_date>end_date then raise exception 'Informe o período válido do arquivo.'; end if;
 source_value:=left(trim(coalesce(p_data->>'source_name','')),240);
 if source_value='' then source_value:='Importação de indicadores'; end if;
 insert into public.crm_kpi_snapshots(owner_id,period_start,period_end,source_name,metrics)
 values(actor.id,start_date,end_date,source_value,vals)
 on conflict(owner_id,period_start,period_end,metrics) do nothing
 returning id into inserted_id;
 if inserted_id is null then return jsonb_build_object('ok',true,'duplicate',true); end if;
 return jsonb_build_object('ok',true,'id',inserted_id,'duplicate',false);
end $$;
revoke all on function public.crm_kpi_history(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_kpi_history(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
