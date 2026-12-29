-- Read all owner-scoped records in deterministic pages, without altering legacy RPCs.
create schema if not exists crm_read_private;
revoke all on schema crm_read_private from public,anon,authenticated;

create or replace function crm_read_private.records_page(p_token text,p_entity text,p_offset integer,p_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid; table_name text; result jsonb; total_count bigint;
  page_offset integer:=greatest(0,coalesce(p_offset,0));
  page_limit integer:=least(500,greatest(1,coalesce(p_limit,300)));
begin
  select u.id into actor_id from public.crm_sessions s join public.crm_users u on u.id=s.user_id
    where s.token_hash=pg_catalog.encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex')
      and s.revoked_at is null and s.expires_at>now() and u.is_active and not u.must_change_password limit 1;
  if actor_id is null then raise exception 'Sessão inválida. Entre novamente.'; end if;
  table_name:=case p_entity when 'clients' then 'crm_clients' when 'tasks' then 'crm_tasks'
    when 'processes' then 'crm_processes' when 'activities' then 'crm_activities'
    when 'institutions' then 'crm_institutions' else null end;
  if table_name is null then raise exception 'Área não permitida.'; end if;
  execute format('select count(*) from public.%I where owner_id=$1', table_name) into total_count using actor_id;
  execute format('select coalesce(jsonb_agg(to_jsonb(q)-''owner_id'' order by q.created_at desc,q.id desc),''[]''::jsonb) from (select * from public.%I where owner_id=$1 order by created_at desc,id desc offset $2 limit $3) q',table_name)
    into result using actor_id,page_offset,page_limit;
  return jsonb_build_object('rows',result,'total',total_count,'offset',page_offset,'limit',page_limit);
end $$;
revoke all on function crm_read_private.records_page(text,text,integer,integer) from public,anon,authenticated;
grant usage on schema crm_read_private to anon;
grant execute on function crm_read_private.records_page(text,text,integer,integer) to anon;

create or replace function public.crm_records_page(p_token text,p_entity text,p_offset integer,p_limit integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select crm_read_private.records_page(p_token,p_entity,p_offset,p_limit)
$$;
revoke all on function public.crm_records_page(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.crm_records_page(text,text,integer,integer) to anon;
