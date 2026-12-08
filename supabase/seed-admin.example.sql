-- Execute manualmente no Supabase SQL Editor com role administrativa.
-- Troque o valor de exemplo por uma senha temporária antes de executar.
-- O banco armazena somente o hash bcrypt; nunca grave a senha em texto puro.
insert into public.crm_users(email,display_name,password_hash,is_active,must_change_password)
values(
 'getassessoria.adrianasilva@gmail.com',
 'Adriana',
 crypt('SUBSTITUA_POR_SENHA_TEMPORARIA',gen_salt('bf',12)),
 true,
 true
)
on conflict(email) do nothing;

-- Primeiro login exige troca de senha por uma nova com 12+ caracteres (letras e números).
