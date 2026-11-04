# Ghost Hunt — site independente

Site Next.js separado do aplicativo Streamlit. Ele reutiliza o Supabase existente e não cria, apaga ou altera tabelas.

## O que já está preparado
- Página inicial responsiva com identidade visual própria Ghost Hunt.
- Ranking por mês usando as regras do aplicativo atual (limites de guerras, liga, doações e jogos; penalidades descontadas).
- Consulta de jogadores, eventos recentes e meses arquivados.
- Login de administrador principal, operador e jogadores.
- Cadastro de jogador sem aprovação.
- Sessão protegida por cookie HttpOnly assinado no servidor.
- Rotas administrativas básicas para inserir/editar/excluir lançamentos e adicionar/editar/excluir jogadores.
- Chave secreta do Supabase usada somente no servidor.

## Configuração local
1. Instale Node.js 20 ou superior.
2. Na pasta do projeto, execute `npm install`.
3. Copie `.env.example` para `.env.local`.
4. Preencha no `.env.local` as variáveis já existentes do projeto Supabase: `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `ADMIN_PASSWORD`. Defina `OPERATOR_PASSWORD` com a senha do operador e gere um `SESSION_SECRET` aleatório longo (32+ caracteres).
5. Execute `npm run dev` e abra `http://localhost:3000`.

## Publicação
Pode ser publicado como um projeto separado na Vercel. Cadastre as mesmas variáveis em Project Settings → Environment Variables. Não coloque `SUPABASE_SECRET_KEY` em variáveis `NEXT_PUBLIC_*`, nem em arquivos enviados ao GitHub.

## Compatibilidade com o banco existente
O site utiliza as tabelas `players`, `events`, `monthly_rankings` e `player_accounts`, com os campos já utilizados pelo app Streamlit. Não executa migrations. A tabela `device_sessions` não é necessária para a sessão web deste novo site. O cadastro grava `status: approved` para manter compatibilidade com o aplicativo atual, mas o acesso é liberado automaticamente.

## Observações da primeira versão
- A tela administrativa já permite lançar pontos e cadastrar jogadores. As rotas também aceitam edição e exclusão de lançamentos/jogadores; a interface de edição detalhada e exportação Excel serão etapas seguintes.
- O ranking do mês usa os eventos existentes. O endpoint limita a leitura a 5.000 eventos por mês; para temporadas com mais registros, deve-se implementar paginação.
- O login do administrador principal exige usuário em branco e a senha configurada no servidor. O operador usa o usuário `operador` e a senha definida em `OPERATOR_PASSWORD`.
