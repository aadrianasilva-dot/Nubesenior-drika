# NubeSenior — CRM Operacional

MVP para cadastro e acompanhamento de clientes, tarefas, processos, atividades e instituições.

## Arquitetura

- Next.js 15 / React 19
- Vercel para hospedagem e rotas do servidor
- Supabase PostgreSQL como banco de dados
- Autenticação própria em SQL; **não usa Supabase Auth**
- Sessão aleatória armazenada como hash no PostgreSQL, entregue ao navegador em cookie HttpOnly, Secure em produção, SameSite=Lax e validade de 8 horas
- Senhas armazenadas com bcrypt via pgcrypto
- Bloqueio temporário após cinco tentativas incorretas
- RLS habilitada e acesso direto às tabelas revogado para anon/authenticated; o CRUD é exposto somente pelas funções SQL autorizadas

## Configuração do Supabase

1. No projeto Supabase de destino, abra o SQL Editor.
2. Execute \`supabase/migrations/20261208_001_crm_operacional.sql\`.
3. Para criar o primeiro usuário, copie \`supabase/seed-admin.example.sql\`, substitua o valor \`SUBSTITUA_POR_SENHA_TEMPORARIA\` por uma senha provisória e execute no SQL Editor com uma role administrativa.
4. Entre no CRM. No primeiro login, o sistema exige que a senha provisória seja substituída por outra com pelo menos 12 caracteres, incluindo letras e números.

**Não coloque senha real, hash de senha, chave service_role, segredo de bootstrap ou arquivo .env neste repositório.** A senha é armazenada no banco somente como hash bcrypt.

A tabela \`crm_users\` é própria do CRM. Não crie usuários em \`auth.users\`; a autenticação não depende do Supabase Auth.

## Variáveis de ambiente da Vercel

Configure em Production, Preview e Development:

- \`NEXT_PUBLIC_SUPABASE_URL\`: URL do projeto Supabase.
- \`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY\`: chave publishable do projeto.

A chave publishable é usada pelo servidor somente para chamar funções RPC. Não é necessária a chave \`service_role\`.

## Desenvolvimento local

\`\`\`bash
npm install
cp .env.example .env.local
npm run dev
\`\`\`

## Módulos do MVP

- Painel de indicadores básicos
- CRUD de clientes
- CRUD de tarefas com prazos e prioridades
- CRUD de processos com próximos prazos
- Histórico de atividades por canal
- Cadastro de instituições
- Busca textual e associação de tarefas/processos/atividades a clientes

Integração WhatsApp, importação Excel, relatórios PDF, permissões multi-equipe (RBAC) e trilha de auditoria ampliada ainda não fazem parte deste MVP.

## Ambiente conectado

O ambiente de desenvolvimento utilizado nesta entrega está ligado ao projeto Supabase \`icovkircgdeuolxqihuk\`. Nenhum dado real de clientes foi importado automaticamente.

## Versão 2 — gestão operacional
- Dashboard com KPIs calculados no banco, filtros de período, status da carteira, tarefas, prazos e canais.
- Gestão de usuários: administradora gerencia contas de gestor/operador, bloqueios, redefinição de senhas provisórias e histórico de alterações. A conta administrativa existente é preservada na migração; não é possível promover novas contas à administração pela interface.
- Cada conta acessa somente os próprios registros. Gestores e administradora podem importar/exportar; operadora também pode registrar atividades, consultar indicadores e elaborar documentos, mas não transferir dados em massa.
- Relatórios editáveis persistidos no banco: Dossiê Resumo, Relatório de Apontamento Padrão, Quadro Comparativo e Relatório Gerencial; texto e impressão/PDF pelo navegador.
- Importação XLSX, CSV e JSON: até 200 registros e 1 MB de dados por operação (arquivo até 5 MB); somente novos registros, transação atômica. Exportação paginada até 10.000 registros por módulo. Aceita modelo de colunas do CRM; valida vínculos de clientes por proprietário.
- Migração adicional: `supabase/migrations/20261228_002_crm_workspace.sql`. Aplique depois da migração inicial. Não contém senha real.
- Testes de transferência: `node --test tests/transfer.test.js`.

## Indicadores históricos
O Dashboard e a área Planilhas e dados aceitam o layout de indicadores consolidado: colunas `indicador` e `valor`, CSV com ponto e vírgula e UTF-8 (incluindo BOM), Excel ou JSON no mesmo formato. O período é extraído de nomes `indicadores-AAAA-MM-DD-AAAA-MM-DD.csv` e confirmado antes de importar. Zeros e campos em branco têm significados distintos. A importação registra um período histórico por proprietário, sem criar clientes ou tarefas fictícias. Arquivos idênticos no mesmo período não são duplicados. A migração `20261228_004_kpi_history.sql` adiciona o histórico protegido e as funções RPC; apenas administradora e gestor podem importar/exportar.

## Recuperação de acesso
A migração `20261229_005_recovery.sql` adiciona recuperação com código aleatório de 192 bits, de uso único. Em Segurança da conta, um usuário com sessão válida confirma a senha atual e gera ou desativa o código. O banco guarda apenas o hash e vincula o código à senha vigente. O usuário guarda o código separadamente, e, se esquecer a senha, seleciona “Esqueci minha senha” na tela inicial; o código é consumido na redefinição e as sessões anteriores são revogadas. Não depende de SMTP; o envio por e-mail não está implementado.

## Carteiras grandes e consulta judicial
A listagem usa `crm_records_page` (migração `20261229_006_records_paging.sql`) com páginas no servidor, sessão válida e isolamento por proprietário. A interface pesquisa na carteira carregada por inteiro e exibe 50 registros por página.
Consulta CNJ permite escolher processos da carteira, definir período de disponibilização, copiar número e filtros, abrir o DJEN oficial e exportar uma fila contendo somente CNJ, datas e status do CRM. Identificadores fora do padrão de 20 dígitos são sinalizados e excluídos da fila. A pesquisa no portal é manual; monitoramento automático não está habilitado. A data de cadastro de registros históricos é a data de importação, não a data de contratação.
