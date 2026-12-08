# CRM Operacional — Nubesenior Drika

MVP independente para gestão de clientes, tarefas, processos, atividades e instituições.

## Stack
- Next.js 15 e React 19
- Supabase PostgreSQL e Data API
- Autenticação própria por SQL (não utiliza Supabase Auth)
- Vercel
- Sessão aleatória de 256 bits em cookie HttpOnly, Secure em produção, SameSite=Lax e expiração de 8 horas
- Senhas armazenadas com bcrypt por meio de pgcrypto/crypt
- Bloqueio temporário de login após cinco tentativas inválidas

## Configuração do banco
1. Abra o projeto Supabase que será usado pelo CRM.
2. Execute supabase/migrations/20261208_001_crm_operacional.sql no SQL Editor.
3. Copie supabase/seed-admin.example.sql, substitua o texto de exemplo por uma senha temporária e execute uma única vez no SQL Editor.
4. Faça o primeiro login; o sistema exigirá a troca da senha.

A tabela crm_users é própria da aplicação. Não é necessário criar usuários em auth.users nem configurar Supabase Auth. As tabelas operacionais não concedem acesso direto a anon ou authenticated; o servidor chama somente funções SQL autorizadas, que validam sessão e aplicam o filtro do usuário.

Nunca coloque senhas, hashes de credenciais reais, chaves service_role, chaves secretas ou arquivos .env no repositório.

## Variáveis de ambiente Vercel
- NEXT_PUBLIC_SUPABASE_URL: URL do projeto Supabase.
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: chave publishable, utilizada pelo servidor para chamar funções RPC.
N���q�^