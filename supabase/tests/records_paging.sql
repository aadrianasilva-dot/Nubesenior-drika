begin;
do $$
declare
 actor uuid; other_actor uuid; setup_actor uuid; email text:='paging-test-'||gen_random_uuid()||'@invalid.example';
 other_email text:='paging-other-'||gen_random_uuid()||'@invalid.example';
 setup_email text:='paging-setup-'||gen_random_uuid()||'@invalid.example';
 password text:='SyntheticPaging123!'; token text; other_token text; setup_token text; a jsonb; b jsonb;
begin
 insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password,role)
 values(email,'Synthetic paging',extensions.crypt(password,extensions.gen_salt('bf',10)),true,false,'operador') returning id into actor;
 insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password,role)
 values(other_email,'Synthetic other',extensions.crypt(password,extensions.gen_salt('bf',10)),true,false,'operador') returning id into other_actor;
 insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password,role)
 values(setup_email,'Synthetic setup',extensions.crypt(password,extensions.gen_salt('bf',10)),true,true,'operador') returning id into setup_actor;
 insert into public.crm_clients(owner_id,name) select actor,'Paging test '||i from generate_series(1,321) i;
 insert into public.crm_clients(owner_id,name) values(other_actor,'Other owner client'),(setup_actor,'Setup-only client');
 set local role anon;
 token:=public.crm_login(email,password)->>'token';
 other_token:=public.crm_login(other_email,password)->>'token';
 setup_token:=public.crm_login(setup_email,password)->>'token';
 a:=public.crm_records_page(token,'clients',0,300);
 b:=public.crm_records_page(token,'clients',300,300);
 if (a->>'total')::int<>321 or jsonb_array_length(a->'rows')<>300 or jsonb_array_length(b->'rows')<>21 then raise exception 'Pagination count failed'; end if;
 if exists(select 1 from jsonb_array_elements(a->'rows') x join jsonb_array_elements(b->'rows') y on x->>'id'=y->>'id') then raise exception 'Page overlap'; end if;
 if exists(select 1 from jsonb_array_elements(a->'rows') x where x?'owner_id') then raise exception 'Owner metadata returned'; end if;
 if (public.crm_records_page(other_token,'clients',0,300)->>'total')::int<>1 then raise exception 'Owner isolation failed'; end if;
 begin
  perform public.crm_records_page('invalid-token','clients',0,300);
  raise exception 'invalid token accepted';
 exception when others then if sqlerrm not like 'Sessão inválida%' then raise;end if;end;
 begin
  perform public.crm_records_page(setup_token,'clients',0,300);
  raise exception 'setup session accepted';
 exception when others then if sqlerrm not like 'Sessão inválida%' then raise;end if;end;
 begin
  perform public.crm_records_page(token,'crm_users',0,300);
  raise exception 'invalid entity accepted';
 exception when others then if sqlerrm not like 'Área não permitida%' then raise;end if;end;
 reset role;
end $$;
rollback;
select 'Pagination and ownership tests passed; fixture rolled back' as result;
