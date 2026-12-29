-- Single-use recovery credentials for CRM SQL authentication.
-- Recovery code plaintext is returned once, never stored; changing a password
-- invalidates the previous code. Existing users and sessions are untouched.
create schema if not exists crm_recovery_private;
revoke all on schema crm_recovery_private from public, anon, authenticated;
create table if not exists crm_recovery_private.codes (
  user_id uuid primary key references public.crm_users(id) on delete cascade,
  code_hash text not null,
  password_marker text not null,
  created_at timestamptz not null default now()
);
alter table crm_recovery_private.codes enable row level security;
revoke all on table crm_recovery_private.codes from public, anon, authenticated;

create or replace function crm_recovery_private.manage(p_token text,p_action text,p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u public.crm_users%rowtype;
  raw text;
  session_hash text := pg_catalog.encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex');
  active_code boolean;
  failures integer;
begin
  select a.* into u from public.crm_users a join public.crm_sessions s on s.user_id=a.id
    where s.token_hash=session_hash and s.revoked_at is null and s.expires_at>now()
      and a.is_active and not a.must_change_password limit 1 for update of a;
  if not found then return jsonb_build_object('ok',false,'error','Sessão inválida. Entre novamente.'); end if;
  if not exists(select 1 from public.crm_sessions s where s.user_id=u.id and s.token_hash=session_hash and s.revoked_at is null and s.expires_at>now())
    then return jsonb_build_object('ok',false,'error','Sessão inválida. Entre novamente.'); end if;
  select exists(select 1 from crm_recovery_private.codes c where c.user_id=u.id and c.password_marker=pg_catalog.encode(extensions.digest(u.password_hash,'sha256'),'hex')) into active_code;
  if p_action='status' then return jsonb_build_object('ok',true,'configured',active_code); end if;
  if p_action not in ('generate','disable') or p_action is null then return jsonb_build_object('ok',false,'error','Ação inválida.'); end if;
  if u.locked_until is not null and u.locked_until>now() then
    return jsonb_build_object('ok',false,'error','Acesso temporariamente bloqueado. Aguarde alguns minutos.');
  end if;
  if coalesce(p_password,'')='' or octet_length(p_password)>72 or extensions.crypt(p_password,u.password_hash) is distinct from u.password_hash then
    failures := case when u.locked_until is not null and u.locked_until<=now() then 1 else u.login_failures+1 end;
    update public.crm_users set login_failures=failures,locked_until=case when failures>=5 then now()+interval '15 minutes' else null end,updated_at=now() where id=u.id;
    return jsonb_build_object('ok',false,'error','Senha atual incorreta.');
  end if;
  update public.crm_users set login_failures=0,locked_until=null,updated_at=now() where id=u.id;
  if p_action='disable' then
    delete from crm_recovery_private.codes where user_id=u.id;
    return jsonb_build_object('ok',true,'configured',false);
  end if;
  raw := pg_catalog.encode(extensions.gen_random_bytes(24),'hex');
  insert into crm_recovery_private.codes(user_id,code_hash,password_marker,created_at)
    values(u.id,pg_catalog.encode(extensions.digest(raw,'sha256'),'hex'),pg_catalog.encode(extensions.digest(u.password_hash,'sha256'),'hex'),now())
    on conflict(user_id) do update set code_hash=excluded.code_hash,password_marker=excluded.password_marker,created_at=excluded.created_at;
  return jsonb_build_object('ok',true,'configured',true,'code',raw);
end $$;

create or replace function crm_recovery_private.reset(p_email text,p_code text,p_new_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u public.crm_users%rowtype; normalized text := lower(trim(coalesce(p_code,'')));
  invalid jsonb := jsonb_build_object('ok',false,'error','E-mail ou código de recuperação inválido ou já utilizado.');
begin
  if length(normalized)<>48 or normalized !~ '^[0-9a-f]{48}$' or length(coalesce(p_email,''))>254 then return invalid; end if;
  if length(coalesce(p_new_password,''))<12 or octet_length(p_new_password)>72 or p_new_password !~ '[A-Za-z]' or p_new_password !~ '[0-9]' then
    return jsonb_build_object('ok',false,'error','Use ao menos 12 caracteres (até 72 bytes), com letras e números.');
  end if;
  -- Check the high-entropy code before password hashing or locking the user.
  select a.* into u from public.crm_users a join crm_recovery_private.codes c on c.user_id=a.id
    where lower(a.email)=lower(trim(coalesce(p_email,''))) and a.is_active and not a.must_change_password
      and c.code_hash=pg_catalog.encode(extensions.digest(normalized,'sha256'),'hex')
      and c.password_marker=pg_catalog.encode(extensions.digest(a.password_hash,'sha256'),'hex')
    limit 1 for update of a;
  if not found then return invalid; end if;
  -- Consume atomically and recheck against the locked user to prevent replay.
  delete from crm_recovery_private.codes c where c.user_id=u.id
    and c.code_hash=pg_catalog.encode(extensions.digest(normalized,'sha256'),'hex')
    and c.password_marker=pg_catalog.encode(extensions.digest(u.password_hash,'sha256'),'hex');
  if not found then return invalid; end if;
  update public.crm_users set password_hash=extensions.crypt(p_new_password,extensions.gen_salt('bf',12)),
    must_change_password=false,login_failures=0,locked_until=null,updated_at=now() where id=u.id;
  update public.crm_sessions set revoked_at=now() where user_id=u.id and revoked_at is null;
  return jsonb_build_object('ok',true);
end $$;

-- Only the explicit RPC wrappers are exposed to PostgREST. The private functions
-- enforce a valid current CRM session or the single-use recovery secret.
revoke all on function crm_recovery_private.manage(text,text,text) from public,anon,authenticated;
revoke all on function crm_recovery_private.reset(text,text,text) from public,anon,authenticated;
grant usage on schema crm_recovery_private to anon;
grant execute on function crm_recovery_private.manage(text,text,text) to anon;
grant execute on function crm_recovery_private.reset(text,text,text) to anon;

create or replace function public.crm_recovery_manage(p_token text,p_action text,p_password text)
returns jsonb language sql security invoker set search_path = '' as $$
 select crm_recovery_private.manage(p_token,p_action,p_password);
$$;
create or replace function public.crm_recovery_reset(p_email text,p_code text,p_new_password text)
returns jsonb language sql security invoker set search_path = '' as $$
 select crm_recovery_private.reset(p_email,p_code,p_new_password);
$$;
revoke all on function public.crm_recovery_manage(text,text,text) from public,anon,authenticated;
revoke all on function public.crm_recovery_reset(text,text,text) from public,anon,authenticated;
grant execute on function public.crm_recovery_manage(text,text,text) to anon;
grant execute on function public.crm_recovery_reset(text,text,text) to anon;
