-- Run after migrations on a test database. The fixture and every change roll back.
begin;
do $$
declare
  address text:='recovery-test-'||gen_random_uuid()::text||'@invalid.example';
  other_address text:='recovery-other-'||gen_random_uuid()::text||'@invalid.example';
  uid uuid; other_id uuid; x jsonb; token text; code text; new_code text; other_token text;
  initial text:='Test-Recovery-123!'; next_password text:='Test-Recovery-456!';
begin
  if has_table_privilege('anon','crm_recovery_private.codes','select') or has_table_privilege('authenticated','crm_recovery_private.codes','select') then raise exception 'recovery table exposed'; end if;
  if has_function_privilege('authenticated','public.crm_recovery_reset(text,text,text)','execute') then raise exception 'unexpected RPC grant'; end if;
  insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password,role)
    values(address,'Temporary recovery test',extensions.crypt(initial,extensions.gen_salt('bf',10)),true,false,'operador') returning id into uid;
  insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password,role)
    values(other_address,'Temporary recovery test 2',extensions.crypt(initial,extensions.gen_salt('bf',10)),true,false,'operador') returning id into other_id;
  set local role anon;
  x:=public.crm_recovery_manage('invalid','status',''); if x->>'ok'<>'false' then raise exception 'unauthenticated status accepted'; end if;
  x:=public.crm_login(address,initial); token:=x->>'token'; if token is null then raise exception 'initial login failed'; end if;
  x:=public.crm_login(other_address,initial); other_token:=x->>'token'; if other_token is null then raise exception 'other login failed'; end if;
  x:=public.crm_recovery_manage(token,'status',''); if x->>'configured'<>'false' then raise exception 'unexpected recovery status'; end if;
  x:=public.crm_recovery_manage(token,'generate','incorrect'); if x->>'ok'<>'false' then raise exception 'incorrect password accepted'; end if;
  x:=public.crm_recovery_manage(token,'generate',initial); code:=x->>'code'; if code is null or length(code)<>48 then raise exception 'code generation failed'; end if;
  x:=public.crm_recovery_manage(token,'status',''); if x->>'configured'<>'true' or x ? 'code' then raise exception 'status leaks code or not active'; end if;
  x:=public.crm_recovery_manage(other_token,'status',''); if x->>'configured'<>'false' then raise exception 'cross-account visibility'; end if;
  x:=public.crm_recovery_reset(other_address,code,next_password); if x->>'ok'<>'false' then raise exception 'cross-account reset accepted'; end if;
  x:=public.crm_recovery_reset(address,repeat('0',48),next_password); if x->>'ok'<>'false' then raise exception 'invalid code accepted'; end if;
  x:=public.crm_recovery_reset(address,code,'weak'); if x->>'ok'<>'false' then raise exception 'weak password accepted'; end if;
  x:=public.crm_recovery_manage(token,'generate',initial); new_code:=x->>'code'; if new_code=code or new_code is null then raise exception 'rotation failed'; end if;
  x:=public.crm_recovery_reset(address,code,next_password); if x->>'ok'<>'false' then raise exception 'rotated code accepted'; end if;
  x:=public.crm_recovery_reset(address,new_code,next_password); if x->>'ok'<>'true' then raise exception 'valid code reset failed'; end if;
  x:=public.crm_recovery_reset(address,new_code,initial); if x->>'ok'<>'false' then raise exception 'code replay accepted'; end if;
  if public.crm_session(token) is not null then raise exception 'old session not revoked'; end if;
  if public.crm_session(other_token) is null then raise exception 'other user session revoked'; end if;
  x:=public.crm_login(address,initial); if x->>'ok'<>'false' then raise exception 'old password accepted'; end if;
  x:=public.crm_login(address,next_password); token:=x->>'token'; if token is null then raise exception 'new login failed'; end if;
  x:=public.crm_recovery_manage(token,'generate',next_password); code:=x->>'code'; if code is null then raise exception 'regeneration failed'; end if;
  x:=public.crm_recovery_manage(token,'disable',next_password); if x->>'configured'<>'false' then raise exception 'disable failed'; end if;
  x:=public.crm_recovery_reset(address,code,initial); if x->>'ok'<>'false' then raise exception 'disabled code accepted'; end if;
  x:=public.crm_recovery_manage(token,'generate',next_password); code:=x->>'code'; if code is null then raise exception 'regeneration failed'; end if;
  reset role;
  update public.crm_users set password_hash=extensions.crypt(initial,extensions.gen_salt('bf',10)),must_change_password=true where id=uid;
  set local role anon;
  x:=public.crm_recovery_reset(address,code,next_password); if x->>'ok'<>'false' then raise exception 'code after admin reset accepted'; end if;
  reset role;
end $$;
rollback;
select 'Recovery tests passed (fixture rolled back)' as result;
