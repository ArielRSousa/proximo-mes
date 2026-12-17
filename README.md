# Próximo Mês

Controle do mês: quanto entra, o que já está combinado e quanto sobra depois da reserva.

Cada mês guarda as próprias rendas, os gastos fixos e a reserva. O número **livre para o próximo mês** é a renda menos os gastos fixos menos a reserva. A linha do mês mostra se algum compromisso chega antes do dinheiro entrar.

## Cartões

A aba **Cartões** guarda cada cartão com limite, dia de fechamento e dia de vencimento. Cada compra é lançada à mão: valor, cartão, parcelas e, se o limite foi emprestado, o nome de quem usou.

- A compra cai na fatura pelo dia de fechamento: comprou no dia do fechamento ou depois, vai para a fatura seguinte. Parceladas ocupam as faturas seguintes, uma parcela em cada.
- O limite disponível desconta tudo que ainda não foi pago. Uma fatura conta como paga quando passa do vencimento ou quando você marca "Já paguei essa fatura".
- **Quem te deve** soma o que cada pessoa usou do seu limite até você marcar que ela pagou.
- Um gasto fixo pode ser pago com um cartão (campo "Pago com"). Aí ele deixa de sair no próprio dia e entra na fatura desse cartão que vence no mesmo mês. Ele só ocupa limite na próxima fatura em aberto; os meses seguintes ainda são plano.
- A fatura que vence num mês entra na aba **Mês**, no dia do vencimento, e sai do que sobra para o próximo mês.

## Dashboard de gastos

A aba **Gastos** mostra o total comprometido do mês (fixos + faturas + reserva), o que sobra, um gráfico dos últimos 6 meses e a lista de movimentos (rendas, fixos, compras e faturas).

## Conta

Dá para entrar com a conta Google ou com email e senha (Supabase Auth). O botão do Google só funciona depois de ligar o provedor Google no Supabase (Authentication → Sign In / Providers → Google), com o Client ID e o Client Secret de um OAuth Client do Google Cloud cuja Authorized redirect URI seja `https://fksulfvddfjefjhjzpro.supabase.co/auth/v1/callback`. Enquanto estiver desligado, o botão avisa e a pessoa entra com email e senha. Os números ficam salvos na conta, numa linha da tabela `ledgers` por pessoa, e abrem igual em qualquer aparelho. Cada conta só lê e grava a própria linha (row level security). Quem já tinha números guardados no navegador, da versão sem login, vê um aviso para trazê-los para a conta.

Uma conta nova começa em dezembro de 2026 com os números da tela original: duas rendas somando R$ 1.000,00, um gasto fixo de R$ 322,00 e reserva de R$ 100,00.

## Rodar

```bash
npm install
npm run dev
```

Abre em [http://127.0.0.1:4187](http://127.0.0.1:4187).

O app já aponta para o projeto Supabase `proximo-mes`. Para usar outro projeto, rode a migration de `supabase/migrations/` nele e defina:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

A chave publicável é feita para ir ao navegador; quem protege os dados é a row level security.

## Publicar na Vercel

```bash
npx vercel@latest deploy --prod
```

Depois, no Supabase (Authentication → URL Configuration), coloque o endereço da Vercel em **Site URL** e adicione `https://<seu-app>.vercel.app/auth/callback` em **Redirect URLs**, para o link de confirmação do email voltar para o app.
