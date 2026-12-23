# Próximo Mês

Controle do mês: quanto entra, o que já está combinado e quanto sobra depois da reserva.

Cada mês guarda as próprias rendas, os gastos e a reserva. O número **livre para o próximo mês** é a renda menos os gastos menos a reserva. A linha do mês mostra se algum compromisso chega antes do dinheiro entrar. Um gasto pode ser parcelado: o valor total se divide e cada parcela entra no mês seguinte.

## Cartões

A aba **Cartões** guarda cada cartão com limite, dia de fechamento e dia de vencimento. Cada compra é lançada à mão: valor, cartão, parcelas e, se o limite foi emprestado, o nome de quem usou.

- A compra cai na fatura pelo dia de fechamento: comprou no dia do fechamento ou depois, vai para a fatura seguinte. Parceladas ocupam as faturas seguintes, uma parcela em cada.
- O limite disponível desconta tudo que ainda não foi pago. Uma fatura conta como paga quando passa do vencimento ou quando você marca "Já paguei essa fatura".
- **Quem te deve** soma o que cada pessoa usou do seu limite até você marcar que ela pagou.
- **Quem você deve** anota dívidas suas com outras pessoas (empréstimo, boleto de amigo). Marca “Já paguei” quando quitar.
- Um gasto pode ser pago com um cartão (campo "Pago com"). Aí ele deixa de sair no próprio dia e entra na fatura desse cartão que vence no mesmo mês. Ele só ocupa limite na próxima fatura em aberto; os meses seguintes ainda são plano. Se o gasto no cartão for parcelado, ele vira um lançamento do cartão e cada parcela cai na fatura correspondente.
- A fatura que vence num mês entra no menu **Mês**, no dia do vencimento, e sai do que sobra para o próximo mês. No mês atual, a fatura que já está aberta e vence no começo do mês seguinte também entra no que sobra. As compras do mês aparecem em **Meus gastos no cartão**, só com o que é seu. O que foi emprestado entra na fatura e em quem te deve.

## Menus

**Mês** mostra o que entra, o que sai, a reserva, a linha do mês e as faturas em aberto de cada cartão.

**Painel** mostra os gastos dos últimos 12 meses, o que está em aberto, quando o mês fica mais folgado e quanto foi emprestado no último ano, pra quem e quem ainda deve. No mês atual, o livre desconta a fatura que já está aberta, e o gasto conta só as compras suas no cartão. O que foi emprestado aparece à parte.

**Cartões** guarda os cartões, as compras e as pessoas: quem te deve e quem você deve. O filtro por pessoa fica só neste menu.

## Conta

Dá para entrar com a conta Google ou com email e senha (Supabase Auth). Depois do login, o app pede uma **senha de criptografia** (diferente do login). O navegador cifra os números com **AES-GCM** antes de gravar em `ledgers`; no banco só fica ciphertext. A senha e a chave em claro não sobem pro servidor. Guarde a chave de recuperação da primeira vez — sem ela, esquecer a senha de criptografia perde o acesso aos números. Cada conta só lê e grava a própria linha (RLS). Dados antigos em texto claro migram pro cofre no primeiro desbloqueio.

Uma conta nova começa em dezembro de 2026 com os números da tela original: duas rendas somando R$ 1.000,00, um gasto de R$ 322,00 e reserva de R$ 100,00.

## App no celular (PWA)

No Android/Chrome, o site oferece **Instalar**. No iPhone, usa Compartilhar → **Adicionar à Tela de Início**. O app abre em tela cheia (standalone), com ícone e tema verde do Próximo Mês.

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

A chave publicável é feita para ir ao navegador. Quem protege o conteúdo é a criptografia de ponta a ponta no cliente; a RLS só limita quem acessa cada linha cifrada.

## Publicar na Vercel

```bash
npx vercel@latest deploy --prod
```

Depois, no Supabase (Authentication → URL Configuration), coloque o endereço da Vercel em **Site URL** e adicione `https://<seu-app>.vercel.app/auth/callback` em **Redirect URLs**, para o link de confirmação do email voltar para o app.
