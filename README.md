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

Os números ficam neste navegador, neste aparelho. Trocar de navegador ou de aparelho começa de novo.

Dezembro de 2026 abre com os números da tela original: duas rendas somando R$ 1.000,00, um gasto fixo de R$ 322,00 e reserva de R$ 100,00. O nome e o dia do gasto fixo dão para editar — na tela original só aparecia o total.

## Rodar

```bash
npm install
npm run dev
```

Abre em [http://127.0.0.1:4187](http://127.0.0.1:4187).
