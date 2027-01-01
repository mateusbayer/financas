# Finanças

Controle pessoal de gastos, receitas e cartões. Funciona no computador e no celular.

- **Resumo do mês:** renda, despesas, seu dinheiro (o saldo passa de um mês para o outro), previstos do mês e quanto resta de cada fonte de entrada.
- **Lançamentos:** dinheiro, Pix, débito ou crédito, com parcelas.
- **Cartões:** limite disponível e faturas por data de fechamento.
- **Fixos:** contas e receitas que se repetem todo mês.
- Tema claro e escuro, backup em JSON e exportação do mês em CSV.

Nenhum lançamento fica neste repositório. Sem a sincronização ligada, os dados ficam só no navegador.

## Ter a sua própria cópia

Não precisa saber programar nem instalar nada. Só é preciso uma conta grátis no [GitHub](https://github.com/signup).

1. Nesta página, clique em **Fork** (no alto, à direita) e depois em **Create fork**. Isso cria uma cópia na sua conta.
2. Na sua cópia, abra **Settings** e, no menu ao lado, **Pages**.
3. Em **Branch**, troque **None** por **main**, deixe a pasta em **/ (root)** e clique em **Save**.
4. Espere um ou dois minutos e abra `https://SEU-USUARIO.github.io/financas/`, com o seu usuário do GitHub no lugar de `SEU-USUARIO`.

O sistema começa vazio e já pode ser usado. Cada aparelho guarda os próprios lançamentos: para ver os mesmos dados no computador e no celular, siga também **Ligar a sincronização**.

Faça um backup de vez em quando em **Ajustes > Exportar backup**. Sem a sincronização, limpar os dados do navegador apaga os lançamentos.

## Instalar como aplicativo

Abra o endereço da sua cópia e siga o caminho do seu aparelho:

- **Android:** no Chrome, menu de três pontos e **Adicionar à tela inicial**.
- **iPhone:** no Safari, **Compartilhar** e **Adicionar à Tela de Início**.
- **Computador:** no Chrome ou Edge, ícone de instalar na barra de endereço.

Depois da primeira abertura, funciona sem internet.

## Ligar a sincronização

Opcional. Cada pessoa usa o próprio projeto do Supabase, separado dos outros.

1. Crie um projeto grátis em <https://supabase.com>.
2. Em **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Em **Authentication > URL Configuration**, coloque o endereço do site em **Site URL** e em **Redirect URLs**.
4. Em **Project Settings > API**, copie a URL do projeto e a chave **publishable** (ou **anon**) para o arquivo `config.js` da sua cópia: no GitHub, abra o arquivo, clique no lápis, cole os dois valores entre as aspas e clique em **Commit changes**. Nunca use a chave **secret** ou **service_role**.
5. Espere um ou dois minutos, abra o site e crie sua conta. O que já foi lançado naquele navegador vai junto.
6. Em **Authentication**, desligue a criação de novas contas, para que só você use o projeto.

## Trazer os dados do Pauta

No Pauta, vá em **Configurações > Exportar backup**. Aqui, vá em **Configurações > Importar backup**. Só as finanças são lidas, e importar de novo não duplica nada. Investimentos do Pauta entram como despesa, na categoria "Investimentos".

## Rodar no computador

Para quem quer mexer no código. Abrir o `index.html` com dois cliques não funciona: é preciso o servidor abaixo.

Precisa do Node 22 ou mais novo. Não há nada para instalar.

    npm start            # sem nuvem, em http://localhost:4181
    npm run start:nuvem  # com uma nuvem falsa, só para testes, em http://localhost:4180
    npm test

## Código

| Arquivo | O que faz |
| --- | --- |
| `js/core.js` | Regras: datas, valores, parcelas, faturas e relatório |
| `js/sync.js` | Junta as alterações de vários aparelhos, registro a registro |
| `js/cloud.js` | Login e acesso ao Supabase |
| `js/views.js` | Telas |
| `js/app.js` | Liga tudo e trata os cliques |
| `supabase/schema.sql` | Tabela e regras de acesso |
