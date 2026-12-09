-- Execute no SQL Editor do projeto Supabase usando uma role administrativa.
-- Substitua o texto da senha provisória abaixo. Ela será gravada somente como hash bcrypt.
-- O primeiro acesso no CRM exige troca para uma senha de 12+ caracteres (letras e números).

insert into public.crm_users(
  email,
  display_name,
  password_hash,
  is_active,
  must_change_password
)
values(
  'getassessoria.adrianasilva@gmail.com',
  'Adriana',
  extensions.crypt('SUBSTITUA_POR_SENHA_TEMPORARIA', extensions.gen_salt('bf', 12)),
  true,
  true
)
on conflict(email) do update
set display_name = excluded.display_name,
    password_hash = excluded.password_hash,
    is_active = true,
    must_change_password = true,
    login_failures = 0,
    locked_until = null,
    updated_at = now();

-- Verifique se a conta foi criada:
select email, display_name, is_active, must_change_password
from public.crm_users
where lower(email) = lower('getassessoria.adrianasilva@gmail.com');
