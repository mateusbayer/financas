# Finanças

Controle pessoal de gastos, receitas e cartões. Funciona no computador e no celular.

- **Resumo do mês:** renda, despesas, sobra, previstos do mês e quanto resta de cada fonte de entrada.
- **Lançamentos:** dinheiro, Pix, débito ou crédito, com parcelas.
- **Cartões:** limite disponível e faturas por data de fechamento.
- **Fixos:** contas e receitas que se repetem todo mês.
- Tema claro e escuro, backup em JSON e exportação do mês em CSV.

Nenhum lançamento fica neste repositório. Sem a sincronização ligada, os dados ficam só no navegador.

## Instalar como aplicativo

- **Android:** no Chrome, menu de três pontos e **Adicionar à tela inicial**.
- **iPhone:** no Safari, **Compartilhar** e **Adicionar à Tela de Início**.
- **Computador:** no Chrome ou Edge, ícone de instalar na barra de endereço.

Depois da primeira abertura, funciona sem internet.

## Ligar a sincronização

1. Crie um projeto grátis em <https://supabase.com>.
2. Em **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Em **Authentication > URL Configuration**, coloque o endereço do site em **Site URL** e em **Redirect URLs**.
4. Em **Project Settings > API**, copie a URL do projeto e a chave **publishable** (ou **anon**) para `config.js`. Nunca use a chave **secret** ou **service_role**.
5. Abra o site e crie sua conta. O que já foi lançado naquele navegador vai junto.
6. Em **Authentication**, desligue a criação de novas contas, para que só você use o projeto.

## Trazer os dados do Pauta

No Pauta, vá em **Configurações > Exportar backup**. Aqui, vá em **Configurações > Importar backup**. Só as finanças são lidas, e importar de novo não duplica nada. Investimentos do Pauta entram como despesa, na categoria "Investimentos".

## Rodar no computador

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
