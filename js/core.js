// Regras de finanças: datas, dinheiro, faturas, parcelas e relatório do mês.
// Não toca na tela nem na rede, por isso dá para testar direto no Node.

export const FIN_METHODS = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito' };
export const FIN_KINDS = { despesa: 'Despesa', receita: 'Receita' };
export const FIN_CATS = ['Alimentação', 'Mercado', 'Transporte', 'Moradia', 'Contas da casa', 'Saúde', 'Lazer', 'Educação', 'Assinaturas', 'Compras', 'Trabalho', 'Pets', 'Outros'];
export const CARD_COLORS = ['#00412E', '#4B7D40', '#24556B', '#5B4A78', '#8A3B4A', '#8A5A1C', '#3A4A44', '#111A16'];
export const SRC_COLORS = ['#2E8560', '#96BF8A', '#D1A13D', '#4F8FA8', '#7D8F84', '#8E6BA8', '#C46A55', '#5C7A3C'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MON_S = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* ---------- datas ---------- */
export const pad2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); }
export const todayISO = () => iso(new Date());
export const monthOf = s => s.slice(0, 7);
export const curMonth = () => monthOf(todayISO());
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export function shiftMonth(m, n) { const [y, mm] = m.split('-').map(Number); return monthOf(iso(new Date(y, mm - 1 + n, 1))); }
export const prevMonth = m => shiftMonth(m, -1);
export const nextMonth = m => shiftMonth(m, 1);
export const monthName = m => MONTHS[Number(m.slice(5)) - 1];
export const monthShort = m => MON_S[Number(m.slice(5)) - 1];
export const monthLabel = m => `${cap(monthName(m))} de ${m.slice(0, 4)}`;
export function daysInMonth(m) { const [y, mm] = m.split('-').map(Number); return new Date(y, mm, 0).getDate(); }
// 31/01 + 1 mês = 28/02 (ou 29), nunca 03/03
export function addMonthsISO(ds, n) { const m = shiftMonth(monthOf(ds), n); return `${m}-${pad2(Math.min(parse(ds).getDate(), daysInMonth(m)))}`; }

/* ---------- dinheiro ---------- */
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const cents = v => Math.round(v * 100) / 100;
export const money = v => BRL.format(cents(Number(v) || 0) || 0);
export function parseMoney(v) {
  if (typeof v === 'number') return cents(v);
  let s = String(v == null ? '' : v).replace(/R\$|\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.500 = mil e quinhentos
  const n = Number(s);
  return isFinite(n) ? cents(n) : NaN;
}
export const moneyIn = v => (v === '' || v == null || isNaN(Number(v))) ? '' : Number(v).toFixed(2).replace('.', ',');
export const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export const sum = arr => cents(arr.reduce((s, t) => s + t.amount, 0));

/* ---------- estado ---------- */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const defaultState = () => normalize({});

const str = (v, max = 300) => (typeof v === 'string' || typeof v === 'number') ? String(v).slice(0, max) : '';
const idOk = v => typeof v === 'string' && /^[\w-]{1,80}$/.test(v);
const idOr = v => idOk(v) ? v : '';
const color = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
const day = v => { const n = Math.trunc(Number(v)); return n >= 1 && n <= 31 ? n : ''; };
const isMonth = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const isDate = v => typeof v === 'string' && isMonth(v.slice(0, 7)) && /^\d{4}-\d\d-\d\d$/.test(v) && iso(parse(v)) === v;
const list = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && idOk(x.id)) : [];
const byCreated = (a, b) => a.created - b.created || (a.id < b.id ? -1 : 1);

// Este sistema não tem investimentos. Os que vierem do Pauta viram despesa, para o saldo continuar certo.
const asExpense = t => t.kind === 'investimento' ? { ...t, kind: 'despesa', category: 'Investimentos' } : t;

// Aceita o estado deste sistema ou um backup do Pauta (de onde só lê finanças).
// Tudo o que vem de fora passa por aqui, então ids e cores são seguros para a tela.
export function normalize(raw) {
  const f = (raw && raw.finance) || {};
  const s = { version: 1, transactions: [], finance: { cards: [], recurring: [], incomeSources: [], paidInvoices: {} } };
  s.transactions = list(raw && raw.transactions).map(asExpense).map(t => {
    const kind = FIN_KINDS[t.kind] ? t.kind : 'despesa', exp = kind === 'despesa';
    const method = exp ? (FIN_METHODS[t.method] ? t.method : 'pix') : '';
    const o = {
      id: t.id, kind, desc: str(t.desc) || 'Sem descrição', amount: cents(Number(t.amount) || 0), date: t.date, method,
      cardId: method === 'credito' ? idOr(t.cardId) : '', category: kind === 'receita' ? '' : str(t.category, 80),
      group: exp ? (t.group === 'fixa' ? 'fixa' : 'variavel') : '', incomeType: kind === 'receita' ? (idOr(t.incomeType) || 'salario') : '',
      sourceId: kind === 'receita' ? '' : idOr(t.sourceId), recurringId: idOr(t.recurringId), created: Number(t.created) || 0,
    };
    if (Number(t.installments) > 1) {
      Object.assign(o, { installments: Math.trunc(Number(t.installments)), installment: Math.trunc(Number(t.installment)) || 1, parentId: idOr(t.parentId), totalAmount: Number(t.totalAmount) || 0 });
      if (isDate(t.purchaseDate)) o.purchaseDate = t.purchaseDate;
    }
    return o;
  }).filter(t => isDate(t.date) && t.amount > 0);
  s.finance.cards = list(f.cards).map((c, i) => ({
    id: c.id, name: str(c.name, 80) || 'Cartão', limit: Math.max(0, Number(c.limit) || 0), closingDay: day(c.closingDay), dueDay: day(c.dueDay),
    color: color(c.color, CARD_COLORS[0]), archived: !!c.archived, created: Number(c.created) || i + 1,
  })).sort(byCreated);
  s.finance.recurring = list(f.recurring).map(asExpense).map((r, i) => {
    const kind = FIN_KINDS[r.kind] ? r.kind : 'despesa', method = kind === 'despesa' ? (FIN_METHODS[r.method] ? r.method : 'pix') : '';
    return {
      id: r.id, kind, desc: str(r.desc) || 'Sem descrição', amount: cents(Number(r.amount) || 0), day: day(r.day) || 1, method,
      cardId: method === 'credito' ? idOr(r.cardId) : '', category: str(r.category, 80), incomeType: kind === 'receita' ? (idOr(r.incomeType) || 'salario') : '',
      sourceId: kind === 'receita' ? '' : idOr(r.sourceId), start: isMonth(r.start) ? r.start : '', active: r.active !== false, created: Number(r.created) || i + 1,
    };
  }).sort(byCreated);
  s.finance.incomeSources = list(f.incomeSources).map((x, i) => ({ id: x.id, name: str(x.name, 80) || 'Fonte', color: color(x.color, SRC_COLORS[4]), created: Number(x.created) || i + 1 })).sort(byCreated);
  const src = s.finance.incomeSources;
  if (!src.length) src.push({ id: 'salario', name: 'Salário', color: SRC_COLORS[0], created: 1 }, { id: 'extra', name: 'Renda extra', color: SRC_COLORS[1], created: 2 });
  // toda entrada precisa de uma fonte que exista, senão some do detalhamento
  s.transactions.concat(s.finance.recurring).forEach(t => ensureSource(s, t.incomeType));
  src.sort(byCreated);
  Object.entries(f.paidInvoices || {}).forEach(([k, v]) => {
    const i = k.lastIndexOf(':');
    if (v && idOk(k.slice(0, i)) && isMonth(k.slice(i + 1))) s.finance.paidInvoices[k] = isDate(v) ? v : todayISO();
  });
  return s;
}
function ensureSource(s, id) {
  if (id && !s.finance.incomeSources.some(x => x.id === id)) s.finance.incomeSources.push({ id, name: id === 'salario' ? 'Salário' : id === 'extra' ? 'Renda extra' : 'Fonte recuperada', color: SRC_COLORS[4], created: 1 });
}

/* ---------- consultas ---------- */
export const getCard = (s, id) => s.finance.cards.find(c => c.id === id);
export const activeCards = s => s.finance.cards.filter(c => !c.archived);
export const getSource = (s, id) => s.finance.incomeSources.find(x => x.id === id);
export const sourceName = (s, id) => (getSource(s, id) || {}).name || '';
export function resolveSource(s, name) {
  name = (name || '').trim().slice(0, 80);
  if (!name) return '';
  const src = s.finance.incomeSources, found = src.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const x = { id: uid(), name, color: SRC_COLORS[src.length % SRC_COLORS.length], created: Date.now() };
  src.push(x);
  return x.id;
}
export const sourceInUse = (s, id) => s.transactions.concat(s.finance.recurring).some(t => t.incomeType === id || t.sourceId === id);
export const categories = s => [...new Set(FIN_CATS.concat(s.transactions.map(t => t.category).filter(Boolean)))];
export const monthTx = (s, m) => s.transactions.filter(t => monthOf(t.date) === m).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);

/* ---------- cartões ---------- */
// compras depois do dia de fechamento entram na fatura do mês seguinte
export function invoiceMonth(card, ds) {
  const m = monthOf(ds), cd = Number(card && card.closingDay) || 0;
  return cd && parse(ds).getDate() > cd ? nextMonth(m) : m;
}
// Parcelas contam a partir da fatura da compra. Sem isso, uma compra em 31/01 num cartão
// que fecha dia 30 colocaria a 1ª e a 2ª parcela na mesma fatura de fevereiro.
export function txInvoice(card, t) {
  return t.purchaseDate ? shiftMonth(invoiceMonth(card, t.purchaseDate), t.installment - 1) : invoiceMonth(card, t.date);
}
export const invKey = (cid, m) => `${cid}:${m}`;
export const invoicePaid = (s, cid, m) => !!s.finance.paidInvoices[invKey(cid, m)];
export const cardTx = (s, cid) => s.transactions.filter(t => t.kind === 'despesa' && t.method === 'credito' && t.cardId === cid);
export function cardInvoice(s, cid, m) { const c = getCard(s, cid); return sum(cardTx(s, cid).filter(t => txInvoice(c, t) === m)); }
export function cardUsed(s, cid) { const c = getCard(s, cid); return sum(cardTx(s, cid).filter(t => !invoicePaid(s, cid, txInvoice(c, t)))); }

/* ---------- lançamentos ---------- */
export function addTransaction(s, d) {
  const amount = parseMoney(d.amount), desc = (d.desc || '').trim();
  if (!(amount > 0) || !desc) return 0;
  const kind = d.kind || 'despesa', exp = kind === 'despesa', date = d.date || todayISO();
  const base = {
    kind, desc, date, method: exp ? (d.method || 'pix') : '', cardId: exp && d.method === 'credito' ? (d.cardId || '') : '',
    category: kind === 'receita' ? '' : (d.category || '').trim(), group: exp ? (d.group || 'variavel') : '', incomeType: kind === 'receita' ? (d.incomeType || 'salario') : '',
    sourceId: kind !== 'receita' ? (d.sourceId || '') : '', recurringId: d.recurringId || '', created: Date.now(),
  };
  ensureSource(s, base.incomeType);
  const total = Math.round(amount * 100);
  const n = base.method === 'credito' ? Math.max(1, Math.min(48, total, Math.trunc(Number(d.installments)) || 1)) : 1;
  if (n === 1) { s.transactions.push({ ...base, id: uid(), amount }); return 1; }
  const parentId = uid(), per = Math.floor(total / n); // a última parcela leva os centavos que sobram
  for (let i = 0; i < n; i++) {
    s.transactions.push({ ...base, id: uid(), amount: (i === n - 1 ? total - per * (n - 1) : per) / 100, date: addMonthsISO(date, i), installments: n, installment: i + 1, parentId, totalAmount: amount, purchaseDate: date });
  }
  return n;
}
export function editTransaction(s, id, d) {
  const t = s.transactions.find(x => x.id === id), amount = parseMoney(d.amount);
  if (!t || !(amount > 0)) return null;
  const exp = d.kind === 'despesa', credit = exp && d.method === 'credito';
  if (d.date !== t.date) delete t.purchaseDate; // data mudada à mão passa a valer para a fatura
  Object.assign(t, {
    kind: d.kind, desc: d.desc.trim() || t.desc, amount, date: d.date, method: exp ? d.method : '', cardId: credit ? d.cardId : '', group: exp ? d.group : '',
    category: d.kind === 'receita' ? '' : (d.category || '').trim(), incomeType: d.kind === 'receita' ? (d.incomeType || 'salario') : '', sourceId: d.kind !== 'receita' ? (d.sourceId || '') : '',
  });
  if (!credit) ['installments', 'installment', 'parentId', 'totalAmount', 'purchaseDate'].forEach(k => delete t[k]);
  ensureSource(s, t.incomeType);
  return t;
}
export function pendingRecurring(s, m) {
  return s.finance.recurring.filter(r => r.active && (!r.start || r.start <= m) && !s.transactions.some(t => t.recurringId === r.id && monthOf(t.date) === m));
}
export function launchRecurring(s, r, m, amount) {
  return addTransaction(s, { ...r, amount: amount != null ? amount : r.amount, date: `${m}-${pad2(Math.min(r.day, daysInMonth(m)))}`, group: 'fixa', recurringId: r.id });
}

/* ---------- relatório ---------- */
// O dinheiro não some na virada do mês: `before` é o que veio dos meses anteriores e
// `balance` é esse valor mais as entradas e menos as saídas do mês.
export function finReport(s, m) {
  const tx = monthTx(s, m), of = k => tx.filter(t => t.kind === k);
  const inc = of('receita'), exp = of('despesa');
  const fixed = exp.filter(t => t.group === 'fixa'), variable = exp.filter(t => t.group !== 'fixa');
  const group = (arr, key) => { const o = new Map(); arr.forEach(t => o.set(key(t), (o.get(key(t)) || 0) + t.amount)); return [...o].sort((a, b) => b[1] - a[1]); };
  const past = s.transactions.filter(t => monthOf(t.date) < m), net = arr => cents(arr.reduce((v, t) => v + (t.kind === 'receita' ? t.amount : -t.amount), 0));
  const noSource = t => t.kind === 'despesa' && !getSource(s, t.sourceId);
  const bySource = s.finance.incomeSources.map(x => {
    const i = inc.filter(t => t.incomeType === x.id), o = exp.filter(t => t.sourceId === x.id);
    const before = net(past.filter(t => t.kind === 'receita' ? t.incomeType === x.id : t.sourceId === x.id));
    return { s: x, inc: i, out: o, before, incTotal: sum(i), outTotal: sum(o), left: cents(before + sum(i) - sum(o)) };
  }).filter(o => o.before || o.inc.length || o.out.length);
  const totalInc = sum(inc), totalExp = sum(exp), before = net(past);
  return {
    tx, inc, exp, fixed, variable, bySource, unsourced: exp.filter(noSource), unsourcedBefore: sum(past.filter(noSource)),
    totalInc, totalExp, before, balance: cents(before + totalInc - totalExp), totalFixed: sum(fixed), totalVar: sum(variable),
    prevExp: sum(monthTx(s, prevMonth(m)).filter(t => t.kind === 'despesa')),
    byVarCat: group(variable, t => t.category || 'Sem categoria'), byMethod: group(exp, t => FIN_METHODS[t.method] || 'Outro'),
  };
}
export function monthCSV(s, m) {
  const rows = [['data', 'tipo', 'descricao', 'valor', 'forma', 'cartao', 'categoria/fonte', 'saiu de', 'fixo/variavel', 'parcela']];
  monthTx(s, m).reverse().forEach(t => {
    const c = getCard(s, t.cardId), inc = t.kind === 'receita';
    rows.push([t.date, FIN_KINDS[t.kind], t.desc, String(t.amount).replace('.', ','), FIN_METHODS[t.method] || '', c ? c.name : '', inc ? sourceName(s, t.incomeType) : t.category, inc ? '' : sourceName(s, t.sourceId), t.kind === 'despesa' ? (t.group === 'fixa' ? 'fixo' : 'variável') : '', t.installments > 1 ? `${t.installment}/${t.installments}` : '']);
  });
  return '\ufeff' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
}
