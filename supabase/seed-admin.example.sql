-- Execute uma única vez no Supabase SQL Editor com acesso administrativo.
-- Substitua o texto de exemplo por uma senha temporária, antes de executar.
-- O Postgres grava apenas o hash bcrypt; não grava a senha em texto puro.
insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password)
values (
  'getassessoria.adrianasilva@gmail.com',
  'Adriana',
  crypt('SUBSTITUA_POR_SENHA_TEMPORARIA',gen_salt('bf',12)),
  true,
  true
)
on conflict (email) do nothing;
