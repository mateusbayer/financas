import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/core.js';

const withCard = (closingDay = 10) => { const s = F.defaultState(); s.finance.cards.push({ id: 'c1', name: 'Nu', limit: 1000, closingDay, dueDay: 20, color: '#866556', created: 1 }); return s; };
const buy = (s, date, amount, installments) => F.addTransaction(s, { desc: 'x', amount, date, method: 'credito', cardId: 'c1', installments });

test('lê valores no formato brasileiro', () => {
  for (const [a, b] of [['45,90', 45.9], ['1.200,00', 1200], ['1.500', 1500], ['R$ 2.345,67', 2345.67], ['12.5', 12.5], [10, 10]]) assert.equal(F.parseMoney(a), b);
  for (const v of ['', 'abc', null]) assert.ok(Number.isNaN(F.parseMoney(v)));
});
test('somar meses respeita o fim do mês e a virada do ano', () => {
  assert.equal(F.addMonthsISO('2026-01-31', 1), '2026-02-28');
  assert.equal(F.addMonthsISO('2028-01-31', 1), '2028-02-29');
  assert.equal(F.addMonthsISO('2026-12-15', 1), '2027-01-15');
  assert.equal(F.prevMonth('2027-01'), '2026-12');
});
test('parcelas somam exatamente o total', () => {
  for (const [v, n] of [[100, 3], [0.29, 2], [1999.99, 12], [4.35, 7]]) {
    const s = withCard(); assert.equal(buy(s, '2026-01-05', v, n), n);
    assert.equal(F.sum(s.transactions), v);
  }
});
test('compra depois do fechamento vai para a fatura seguinte', () => {
  const s = withCard(10); buy(s, '2026-01-10', 50); buy(s, '2026-01-11', 70);
  assert.equal(F.cardInvoice(s, 'c1', '2026-01'), 50); assert.equal(F.cardInvoice(s, 'c1', '2026-02'), 70);
});
test('parcelas do dia 31 caem uma em cada fatura', () => {
  const s = withCard(30); buy(s, '2026-01-31', 300, 3);
  assert.deepEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05'].map(m => F.cardInvoice(s, 'c1', m)), [0, 100, 100, 100, 0]);
});
test('pagar a fatura devolve só o limite dela', () => {
  const s = withCard(); buy(s, '2026-01-05', 300, 3);
  assert.equal(F.cardUsed(s, 'c1'), 300);
  s.finance.paidInvoices[F.invKey('c1', '2026-01')] = '2026-01-20';
  assert.equal(F.cardUsed(s, 'c1'), 200);
});
test('relatório separa tipos, fontes e gastos sem fonte', () => {
  const s = F.defaultState(), add = d => F.addTransaction(s, { date: '2026-05-05', ...d });
  add({ kind: 'receita', desc: 'Salário', amount: 3000, incomeType: 'salario' });
  add({ desc: 'Aluguel', amount: 1000.1, group: 'fixa', sourceId: 'salario' });
  add({ desc: 'Pizza', amount: 50.2, category: 'Lazer' });
  const r = F.finReport(s, '2026-05');
  assert.deepEqual([r.totalInc, r.totalExp, r.left, r.totalFixed, r.totalVar], [3000, 1050.3, 1949.7, 1000.1, 50.2]);
  assert.equal(r.bySource[0].left, 1999.9); assert.equal(r.unsourced.length, 1);
});
test('fixo aparece como previsto até ser lançado, no último dia de meses curtos', () => {
  const s = F.normalize({ finance: { recurring: [{ id: 'r1', kind: 'despesa', desc: 'Aluguel', amount: 900, day: 31, start: '2026-02' }] } });
  assert.equal(F.pendingRecurring(s, '2026-01').length, 0);
  assert.equal(F.pendingRecurring(s, '2026-02').length, 1);
  F.launchRecurring(s, s.finance.recurring[0], '2026-02', 950);
  assert.equal(s.transactions[0].date, '2026-02-28'); assert.equal(s.transactions[0].amount, 950);
  assert.equal(F.pendingRecurring(s, '2026-02').length, 0); assert.equal(F.pendingRecurring(s, '2026-03').length, 1);
});
test('editar troca o tipo sem deixar restos de parcela', () => {
  const s = withCard(); buy(s, '2026-01-05', 300, 3); const t = s.transactions[0];
  F.editTransaction(s, t.id, { kind: 'despesa', desc: 'y', amount: 80, date: t.date, method: 'pix', group: 'variavel' });
  assert.equal(t.cardId, ''); assert.equal(t.parentId, undefined); assert.equal(F.cardUsed(s, 'c1'), 200);
});
test('investimento vindo do Pauta vira despesa e a sobra continua certa', () => {
  const s = F.normalize({ transactions: [{ id: 'r', kind: 'receita', desc: 'Salário', amount: 1000, date: '2026-04-01' }, { id: 'i', kind: 'investimento', desc: 'CDB', amount: 300, category: 'Tesouro', date: '2026-04-02' }], finance: { recurring: [{ id: 'x', kind: 'investimento', desc: 'Aporte', amount: 100 }] } });
  assert.deepEqual([s.transactions[1].kind, s.transactions[1].category, s.finance.recurring[0].kind], ['despesa', 'Investimentos', 'despesa']);
  assert.equal(F.finReport(s, '2026-04').left, 700);
});
test('backup do Pauta: só finanças entram, e conteúdo perigoso é limpo', () => {
  const s = F.normalize({ tasks: [{ id: 't' }], habits: [], transactions: [
    { id: 'a', kind: 'receita', desc: 'Freela', amount: '200', date: '2026-04-01', incomeType: 'zz' },
    { id: 'b"><img src=x>', kind: 'despesa', desc: 'x', amount: 1, date: '2026-04-01' }, { id: 'c', kind: 'despesa', desc: 'x', amount: 1, date: '2026-02-31' }],
    finance: { cards: [{ id: 'k', name: 'K', color: 'red;x:url(//e)', limit: '500' }], paidInvoices: { 'k:2026-04': '2026-04-10', 'lixo': 1 } } });
  assert.equal(s.tasks, undefined); assert.deepEqual(s.transactions.map(t => t.id), ['a']);
  assert.ok(F.getSource(s, 'zz')); assert.equal(s.finance.cards[0].color, F.CARD_COLORS[0]); assert.deepEqual(Object.keys(s.finance.paidInvoices), ['k:2026-04']);
  assert.deepEqual(F.normalize(s), s);
});
