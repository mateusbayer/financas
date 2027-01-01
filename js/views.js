// Telas. Cada função recebe o estado e devolve HTML; os cliques são tratados em app.js.
import { ic } from './icons.js';
import * as F from './core.js';
const { money, moneyIn, pct, FIN_KINDS, FIN_METHODS, getCard, getSource, sourceName } = F;

export const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const NAV = [
  { id: 'resumo', label: 'Resumo', title: 'Resumo do mês', icon: 'report' },
  { id: 'lancamentos', label: 'Lançamentos', title: 'Lançamentos', icon: 'cal' },
  { id: 'cartoes', label: 'Cartões', title: 'Cartões', icon: 'card' },
  { id: 'recorrentes', label: 'Fixos', title: 'Fixos e recorrentes', icon: 'habit' },
];
const swatch = (c, n = 10) => `<span class="swatch" style="background:${c};width:${n}px;height:${n}px;border-radius:3px"></span>`;
const bar = (p, c = 'var(--accent)', style = 'height:5px;margin-top:4px') => `<div class="bar" style="${style}"><i style="width:${Math.max(0, Math.min(100, p))}%;background:${c}"></i></div>`;
const panel = (title, right, body, cls = '') => `<div class="panel"><div class="panel-h"><div class="panel-t">${title}</div>${right || ''}</div><div class="panel-b ${cls}">${body}</div></div>`;
const gap = html => `<div style="margin-bottom:20px">${html}</div>`;
const opts = (o, sel) => o.map(([v, l]) => `<option value="${h(v)}"${v === sel ? ' selected' : ''}>${h(l)}</option>`).join('');
const seg = (items, on, action, cls = '') => `<div class="seg ${cls}">${items.map(([v, l]) => `<button type="button" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}" data-action="${action}" data-v="${v}">${l}</button>`).join('')}</div>`;
const pageHead = (title, sub, actions) => `<div class="page-head"><div><h1 class="page-title">${title}</h1>${sub ? `<div class="page-sub">${sub}</div>` : ''}</div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</div>`;
const field = (label, input, cls = '') => `<label class="field ${cls}"><span>${label}</span>${input}</label>`;

export const SAVE = { local: 'Somente neste aparelho', saving: 'Sincronizando…', synced: '✓ Sincronizado na nuvem', offline: 'Sem conexão: envio quando voltar', error: 'Falha ao sincronizar', full: 'Sem espaço para salvar neste navegador', expired: 'Sessão terminada' };

export function shell(ui, dark) {
  const item = n => `<button class="nav-item${ui.view === n.id ? ' active' : ''}" data-action="nav" data-v="${n.id}" title="${n.title}">${ic(n.icon)}<span>${n.label}</span></button>`;
  return `<div id="app"><aside class="side"><div class="brand"><div class="logo">F</div><div class="brand-name">Finanças</div></div>
    <nav class="nav-group">${NAV.map(item).join('')}</nav>
    <div class="side-foot">${item({ id: 'config', label: 'Ajustes', title: 'Configurações', icon: 'settings' })}
    <button class="nav-item" data-action="theme" data-v="${dark ? 'light' : 'dark'}" title="Tema">${ic(dark ? 'sun' : 'moon')}<span>${dark ? 'Modo claro' : 'Modo escuro'}</span></button>
    <div id="save-ind" class="save-ind" role="status"></div></div></aside><main><div class="page" id="main"></div></main></div>`;
}
export const fab = view => `<button class="fab${view === 'resumo' || view === 'lancamentos' ? ' side-form' : ''}" data-action="fin-open">${ic('plus', 18)}Lançar</button>`;

function lists(s, m) {
  const left = new Map(m ? F.finReport(s, m).bySource.map(o => [o.s.id, o.left]) : []);
  return `<datalist id="fin-sources">${s.finance.incomeSources.map(x => `<option value="${h(x.name)}"${left.has(x.id) ? ` label="sobram ${h(money(left.get(x.id)))} em ${F.monthShort(m)}"` : ''}>`).join('')}</datalist>` +
    `<datalist id="fin-cats">${F.categories(s).map(c => `<option value="${h(c)}">`).join('')}</datalist>`;
}

/* ---------- lançamento ---------- */
export function finForm(s, tx, m) {
  const k = tx ? tx.kind : 'despesa', me = (tx && tx.method) || 'pix';
  const cards = s.finance.cards.filter(c => !c.archived || (tx && tx.cardId === c.id));
  const cats = tx && k === 'despesa' ? tx.category : '';
  return `<form data-action="fin-add" class="finform" data-kind="${k}" data-method="${me}"${tx ? ` data-edit="${tx.id}"` : ''}>
    <input type="hidden" name="kind" value="${k}"><input type="hidden" name="method" value="${me}">
    <div style="margin-bottom:12px">${seg(Object.entries(FIN_KINDS), k, 'fin-kind', 'finkind')}</div><div class="fin-grid">` +
    field('Descrição', `<input class="in" name="desc" required maxlength="300" placeholder="Ex: Mercado, Uber, Salário…" value="${h(tx ? tx.desc : '')}" autocomplete="off">`, 'fg-desc') +
    field('Valor (R$)', `<input class="in mono" name="amount" inputmode="decimal" required placeholder="0,00" value="${tx ? moneyIn(tx.amount) : ''}" autocomplete="off">`) +
    field('Data', `<input class="in" type="date" name="date" required value="${tx ? tx.date : F.todayISO()}">`) +
    `<div class="field only-despesa fg-full"><span>Forma de pagamento</span><div>${seg(Object.entries(FIN_METHODS), me, 'fin-method', 'finmethod')}</div></div>` +
    field('Cartão', `<select class="in" name="cardId">${cards.length ? opts(cards.map(c => [c.id, `${c.name} · disponível ${money(c.limit - F.cardUsed(s, c.id))}`]), tx ? tx.cardId : '') : '<option value="">Cadastre um cartão na aba Cartões</option>'}</select>`, 'only-despesa only-credito') +
    (tx ? (tx.installments > 1 ? `<div class="field only-despesa only-credito"><span>Parcela</span><div class="small muted" style="padding-top:7px">${tx.installment} de ${tx.installments} · total ${money(tx.totalAmount)}</div></div>` : '')
      : field('Parcelas', `<select class="in" name="installments">${opts([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24].map(n => [n, n === 1 ? 'À vista' : n + 'x']), 1)}</select>`, 'only-despesa only-credito')) +
    field('Tipo de gasto', `<select class="in" name="group">${opts([['variavel', 'Variável'], ['fixa', 'Fixo']], tx ? tx.group : 'variavel')}</select>`, 'only-despesa') +
    field('Categoria', `<input class="in" name="category" list="fin-cats" placeholder="Ex: Alimentação" value="${h(cats)}">`, 'only-despesa') +
    field('Fonte da entrada', `<input class="in" name="incomeSource" list="fin-sources" placeholder="Ex: Salário, Vendas do digital" value="${h(tx && k === 'receita' ? sourceName(s, tx.incomeType) : '')}" autocomplete="off">`, 'only-receita') +
    field('Saiu do dinheiro de', `<input class="in" name="paidFrom" list="fin-sources" placeholder="Opcional · ex: Salário" value="${h(tx && k !== 'receita' ? sourceName(s, tx.sourceId) : '')}" autocomplete="off">`, 'only-despesa fg-from') +
    `</div>${lists(s, tx ? F.monthOf(tx.date) : m)}<div class="row wrap" style="margin-top:4px">` +
    (tx ? `<button type="button" class="btn danger" data-action="fin-del" data-id="${tx.id}">${ic('trash', 14)}Excluir</button>${tx.parentId ? `<button type="button" class="btn ghost danger" data-action="fin-del-all" data-id="${tx.id}">Excluir todas as parcelas</button>` : ''}` : '') +
    `<span class="spacer"></span><button class="btn primary" type="submit">${tx ? 'Salvar' : 'Lançar'}</button></div></form>`;
}
export function finDrawer(s, id, m) {
  const t = s.transactions.find(x => x.id === id) || null;
  return `<div class="drawer-ov" data-action="close-drawer"></div><div class="drawer" role="dialog" aria-modal="true" aria-label="Lançamento"><div class="drawer-h"><h2>${t ? 'Editar lançamento' : 'Novo lançamento'}</h2><button class="icon-btn" data-action="close-drawer" aria-label="Fechar">${ic('x')}</button></div><div class="drawer-b">${finForm(s, t, m)}</div></div>`;
}
function txRow(s, t) {
  const c = getCard(s, t.cardId), inc = t.kind === 'receita', exp = t.kind === 'despesa', src = !inc && getSource(s, t.sourceId);
  const chips = (inc ? `<span class="tag ok">${h(sourceName(s, t.incomeType) || 'entrada')}</span>` : t.category ? `<span class="tag">${h(t.category)}</span>` : '') +
    (exp ? `<span class="chip">${FIN_METHODS[t.method]}${c ? ' · ' + h(c.name) : ''}</span>${t.group === 'fixa' ? '<span class="tag">fixo</span>' : ''}` : '') +
    (src ? `<span class="chip" title="Saiu do dinheiro de">↳ ${h(src.name)}</span>` : '') + (t.installments > 1 ? `<span class="tag">${t.installment}/${t.installments}</span>` : '');
  return `<div class="task txrow" data-action="fin-edit" data-id="${t.id}" role="button" tabindex="0" title="Clique para editar"><span class="txdate mono">${t.date.slice(8)}/${t.date.slice(5, 7)}</span><span class="task-txt">${h(t.desc)}</span><span class="task-meta">${chips}<span class="amt ${inc ? 'amt-in' : ''}">${inc ? '+ ' : '− '}${money(t.amount)}</span></span></div>`;
}
const txList = (s, arr, empty) => arr.length ? arr.map(t => txRow(s, t)).join('') : `<div class="small faint" style="padding:8px 0">${empty}</div>`;
const bars = (entries, total, color) => entries.length ? entries.map(([k, v]) => `<div style="padding:5px 0"><div class="row small"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${h(k)}</span><span class="amt">${money(v)}</span><span class="faint mono" style="width:38px;text-align:right">${pct(v, total)}%</span></div>${bar(pct(v, total), color)}</div>`).join('') : '<div class="small faint" style="padding:6px 0">Nada neste mês.</div>';

/* ---------- páginas ---------- */
export function page(s, ui, cfg) {
  if (ui.view === 'config') return config(cfg);
  if (ui.view === 'cartoes') return pageHead('Cartões', 'Limites, faturas e crédito disponível') + cartoes(s);
  if (ui.view === 'recorrentes') return pageHead('Fixos e recorrentes', 'Contas e receitas que se repetem todo mês') + recorrentes(s);
  const m = ui.month;
  const nav = `<div class="row month-nav"><button class="icon-btn" data-action="month" data-v="-1" title="Mês anterior" aria-label="Mês anterior">${ic('left')}</button>${ui.view === 'resumo' ? '' : `<b>${F.monthLabel(m)}</b>`}<button class="icon-btn" data-action="month" data-v="1" title="Próximo mês" aria-label="Próximo mês">${ic('right')}</button>${m !== F.curMonth() ? '<button class="btn sm" data-action="month-today">Voltar para hoje</button>' : ''}</div>`;
  return pageHead(ui.view === 'resumo' ? F.monthLabel(m) : 'Lançamentos', '', nav) +
    `<div class="with-form"><div>${ui.view === 'resumo' ? resumo(s, m) : lancamentos(s, m, ui.filter)}</div><aside class="form-col">${panel('Novo lançamento', '', finForm(s, null, m))}</aside></div>`;
}
// O dinheiro disponível no mês em três faixas sobrepostas: fixas, variáveis e o que ainda resta.
function faixa(r, m) {
  const over = r.balance < 0, base = r.totalExp + Math.max(r.balance, 0), delta = r.prevExp && r.totalExp ? Math.round((r.totalExp - r.prevExp) / r.prevExp * 100) : null;
  const seg = (cls, label, v) => v > 0 ? `<div class="${cls}" style="flex:${Math.max(v / base, .01)} 1 0"><span>${label}</span><b>${money(v)}</b></div>` : '';
  const note = over ? `Você gastou ${money(-r.balance)} a mais do que tinha.`
    : !base ? 'Lance uma entrada ou um gasto para ver para onde vai o seu dinheiro.'
    : !r.totalExp ? 'Nenhum gasto neste mês até agora.' : `${pct(r.totalExp, base)}% do dinheiro disponível já foi gasto.`;
  return `<section class="panel flow"><div class="flow-top"><div class="flow-main"><span class="muted">Seu dinheiro</span><span class="amt"${over ? ' style="color:var(--bad)"' : ''}>${money(r.balance)}</span></div>` +
    `<div class="flow-side">${r.before ? `<div class="flow-num"><span class="small muted">Saldo anterior</span><span class="amt">${money(r.before)}</span></div>` : ''}<div class="flow-num"><span class="small muted">Renda</span><span class="amt">${money(r.totalInc)}</span></div><div class="flow-num"><span class="small muted">Despesas</span><span class="amt">${money(r.totalExp)}</span></div></div></div>` +
    (base ? `<div class="strip">${seg('s-fix', 'Fixas', r.totalFixed)}${seg('s-var', 'Variáveis', r.totalVar)}${seg('s-left', 'Seu dinheiro', r.balance)}</div>` : '') +
    `<p class="flow-note">${note}${delta !== null ? ` Despesas ${delta === 0 ? 'iguais às' : `${Math.abs(delta)}% ${delta > 0 ? 'acima' : 'abaixo'} das`} de ${F.monthName(F.prevMonth(m))}.` : ''}</p></section>`;
}
function resumo(s, m) {
  const r = F.finReport(s, m);
  const pend = m <= F.curMonth() ? F.pendingRecurring(s, m) : [], cards = F.activeCards(s);
  const what = p => p.kind === 'receita' ? h(sourceName(s, p.incomeType) || 'entrada') : 'despesa fixa · ' + FIN_METHODS[p.method];
  const half = (a, b) => `<div class="grid-half" style="margin-bottom:20px">${a}${b}</div>`;
  const amt = (v, cls = '') => `<span class="amt ${cls}">${money(v)}</span>`;
  return faixa(r, m) +
    (pend.length ? gap(panel(`Previstos do mês <span class="faint">${pend.length}</span>`, '<button class="btn sm" data-action="rec-launch-all">Lançar todos</button>',
      pend.map(p => `<div class="task recrow"><span class="txdate mono">dia ${F.pad2(p.day)}</span><span class="task-txt">${h(p.desc)} <span class="faint small">· ${what(p)}</span></span><span class="task-meta"><input class="in sm mono" inputmode="decimal" value="${moneyIn(p.amount)}" style="width:96px" aria-label="Valor de ${h(p.desc)} neste mês" title="Ajuste o valor deste mês se mudou"><button class="btn sm primary" data-action="rec-launch" data-id="${p.id}">Lançar</button></span></div>`).join(''), 'tight')) : '') +
    fontes(s, r) +
    gap(panel('Receitas', amt(r.totalInc, 'amt-in'), r.inc.length ? r.bySource.filter(o => o.inc.length).map(o => `<div class="row sec-label">${swatch(o.s.color, 8)}<span style="flex:1">${h(o.s.name)}</span>${amt(o.incTotal)}</div>${txList(s, o.inc)}`).join('') : '<div class="small faint" style="padding:8px 0">Nenhuma entrada lançada neste mês.</div>')) +
    half(panel('Despesas fixas', amt(r.totalFixed), txList(s, r.fixed, 'Nenhuma despesa fixa. Cadastre as contas do mês em "Fixos".')),
      panel('Despesas variáveis', amt(r.totalVar), `<div class="sec-label">Por categoria</div>${bars(r.byVarCat, r.totalVar)}<div class="sec-label">Lançamentos</div>${txList(s, r.variable, 'Nenhuma despesa variável.')}`)) +
    half(panel('Despesas por forma de pagamento', '', bars(r.byMethod, r.totalExp, 'var(--post)')),
      panel('Cartões no mês', '<button class="btn sm ghost" data-action="nav" data-v="cartoes">Ver cartões</button>', cards.length ? cards.map(c => {
        const used = F.cardUsed(s, c.id), p = pct(used, c.limit), cur = F.invoiceMonth(c, F.todayISO());
        return `<div style="padding:6px 0"><div class="row small">${swatch(c.color)}<span style="flex:1">${h(c.name)} <span class="faint">· gasto no mês ${money(F.sum(r.exp.filter(t => t.cardId === c.id)))}</span></span>${amt(c.limit - used)}</div>${bar(p, p >= 80 ? 'var(--bad)' : 'var(--accent)')}<div class="small faint" style="margin-top:2px">${p}% do limite usado · fatura atual (${F.monthShort(cur)}) ${money(F.cardInvoice(s, c.id, cur))}</div></div>`;
      }).join('') : '<div class="small faint">Nenhum cartão cadastrado.</div>')) +
    `<div class="row"><span class="spacer"></span><button class="btn sm" data-action="fin-export">${ic('report', 14)}Exportar mês (.csv)</button></div>`;
}
function fontes(s, r) {
  if (!r.bySource.length && !r.unsourced.length && !r.unsourcedBefore) return '';
  return gap(panel('De onde veio, para onde foi', '<span class="small faint">entradas de cada fonte e o que já saiu delas</span>',
    (r.bySource.length ? `<div class="srcgrid">${r.bySource.map(o => {
      const over = o.left < 0, had = o.before + o.incTotal, p = had > 0 ? pct(o.outTotal, had) : 100;
      return `<div class="src"><div class="row">${swatch(o.s.color)}<b style="flex:1">${h(o.s.name)}</b><span class="amt" style="color:var(--${over ? 'bad' : 'text'})">${money(o.left)}</span></div><div class="small muted" style="margin:3px 0 6px">${o.before ? `tinha ${money(o.before)} · ` : ''}entrou ${money(o.incTotal)} · saiu ${money(o.outTotal)} · ${over ? '<span style="color:var(--bad)">passou do que tinha</span>' : 'resta o valor acima'}</div>${bar(p, over ? 'var(--bad)' : o.s.color, '')}` +
        (o.out.length ? `<details class="more" style="margin-top:6px"><summary>${o.out.length} gasto${o.out.length > 1 ? 's' : ''} com esse dinheiro</summary>${txList(s, o.out)}</details>` : '') + '</div>';
    }).join('')}</div>` : '') +
    (r.unsourced.length ? `<div class="row small" style="margin-top:12px"><span style="flex:1" class="muted">Gastos sem fonte informada: ${r.unsourced.length} · <span class="faint">clique num lançamento e preencha "Saiu do dinheiro de"</span></span><span class="amt">${money(F.sum(r.unsourced))}</span></div>` : '') +
    (r.unsourcedBefore ? `<div class="row small" style="margin-top:6px"><span style="flex:1" class="muted">Sem fonte informada, de meses anteriores</span><span class="amt">${money(r.unsourcedBefore)}</span></div>` : '')));
}
function lancamentos(s, m, f) {
  const r = F.finReport(s, m), rows = r.tx.filter(t => !f || t.kind === f);
  return `<div class="panel"><div class="panel-h" style="flex-wrap:wrap">${seg([['', 'Todos'], ['despesa', 'Despesas'], ['receita', 'Receitas']], f, 'fin-filter')}<span class="small faint">${rows.length} lançamento${rows.length === 1 ? '' : 's'}</span></div><div class="panel-b tight">${rows.length ? rows.map(t => txRow(s, t)).join('') : `<div class="empty">Nenhum lançamento em ${F.monthLabel(m)}.</div>`}</div>` +
    (rows.length && !f ? `<div class="panel-f row small"><span style="flex:1" class="muted">Entradas ${money(r.totalInc)} · saídas ${money(r.totalExp)}</span><span class="muted">Seu dinheiro</span><span class="amt" style="color:var(--${r.balance < 0 ? 'bad' : 'ok'})">${money(r.balance)}</span></div>` : '') + '</div>';
}
function cartoes(s) {
  const cards = F.activeCards(s);
  return (cards.length ? `<div class="cards" style="margin-bottom:20px">${cards.map(c => {
    const used = F.cardUsed(s, c.id), p = pct(used, c.limit), hot = p >= 80, cur = F.invoiceMonth(c, F.todayISO());
    // além dos meses próximos, mostra toda fatura antiga em aberto, que ainda prende limite
    const months = new Set([-1, 0, 1, 2, 3].map(n => F.shiftMonth(cur, n)));
    F.cardTx(s, c.id).forEach(t => { const mm = F.txInvoice(c, t); if (mm < cur && !F.invoicePaid(s, c.id, mm)) months.add(mm); });
    const rows = [...months].sort().map(mm => ({ mm, v: F.cardInvoice(s, c.id, mm), paid: F.invoicePaid(s, c.id, mm) })).filter(o => o.v > 0 || o.mm === cur);
    const edit = (label, k, val, extra) => field(label, `<input class="in sm" value="${h(val)}" data-change="card-edit" data-id="${c.id}" data-k="${k}" ${extra || ''}>`);
    const days = 'type="number" min="1" max="31"';
    return `<div class="panel ccard"><div class="ccard-top" style="background-color:${c.color}"><div><div class="ccard-name">${h(c.name)}</div><div class="ccard-sub">fecha dia ${c.closingDay || '—'} · vence dia ${c.dueDay || '—'}</div></div><div style="text-align:right"><div class="ccard-sub">disponível</div><div class="ccard-avail">${money(c.limit - used)}</div></div></div><div class="panel-b"><div class="row small"><span style="flex:1">Usado ${money(used)} de ${money(c.limit)}</span><span class="mono" style="color:var(--${hot ? 'bad' : 'text-3'})">${p}%</span></div>${bar(p, hot ? 'var(--bad)' : 'var(--accent)', 'margin:6px 0 12px')}<div class="sec-label">Faturas</div>` +
      rows.map(o => { const st = o.paid ? 'paga' : o.mm < cur ? 'fechada' : o.mm === cur ? 'aberta' : 'próxima'; return `<div class="step"><span class="t">${F.cap(F.monthName(o.mm))}${o.mm.slice(0, 4) !== cur.slice(0, 4) ? ' ' + o.mm.slice(0, 4) : ''} <span class="tag ${o.paid ? 'ok' : st === 'fechada' ? 'warn' : ''}">${st}</span></span><span class="amt">${money(o.v)}</span>${o.v > 0 || o.paid ? `<button class="btn sm ${o.paid ? 'ghost' : ''}" data-action="card-paid" data-id="${c.id}" data-m="${o.mm}">${o.paid ? 'Desfazer' : 'Marcar paga'}</button>` : ''}</div>`; }).join('') +
      `<div class="hint" style="margin:8px 0 0">O limite volta quando você marca a fatura como paga. Compras parceladas ocupam o limite até a última parcela ser paga.</div><details class="more" style="margin-top:8px"><summary>${ic('settings', 13)}Editar cartão</summary><div class="form-grid">` +
      edit('Nome', 'name', c.name) + edit('Limite (R$)', 'limit', moneyIn(c.limit), 'inputmode="decimal"') + edit('Dia de fechamento', 'closingDay', c.closingDay, days) + edit('Dia de vencimento', 'dueDay', c.dueDay, days) +
      `<div class="field full"><span>Cor</span><div class="row wrap" style="gap:6px">${F.CARD_COLORS.map(col => `<button type="button" class="cpick${col === c.color ? ' on' : ''}" style="background:${col}" data-action="card-color" data-id="${c.id}" data-v="${col}" aria-label="Cor ${col}"></button>`).join('')}</div></div></div><button class="btn sm danger" data-action="card-del" data-id="${c.id}">${ic('trash', 13)}Excluir cartão</button></details></div></div>`;
  }).join('')}</div>` : '<div class="empty" style="padding:24px">Nenhum cartão ainda. Cadastre abaixo para acompanhar limite e faturas.</div>') +
    panel('Novo cartão', '', '<form data-action="card-add"><div class="form-grid">' + field('Nome do cartão', '<input class="in" name="name" required maxlength="80" placeholder="Ex: Nubank, Inter, C6">') + field('Limite de crédito (R$)', '<input class="in mono" name="limit" inputmode="decimal" required placeholder="0,00">') +
      field('Dia de fechamento da fatura', '<input class="in" type="number" min="1" max="31" name="closingDay" placeholder="Ex: 3">') + field('Dia de vencimento', '<input class="in" type="number" min="1" max="31" name="dueDay" placeholder="Ex: 10">') + '</div><div class="hint">Compras feitas depois do dia de fechamento entram na fatura do mês seguinte.</div><button class="btn primary" type="submit">Cadastrar cartão</button></form>');
}
function recorrentes(s) {
  const rs = s.finance.recurring, src = s.finance.incomeSources;
  const label = r => (r.kind === 'receita' ? 'Entrada · ' + h(sourceName(s, r.incomeType)) : 'Despesa fixa') + ` · dia ${r.day}` + (r.method ? ` · ${FIN_METHODS[r.method]}${getCard(s, r.cardId) ? ' ' + h(getCard(s, r.cardId).name) : ''}` : '') + (r.category ? ' · ' + h(r.category) : '');
  const del = (a, id) => `<button class="icon-btn sm" data-action="${a}" data-id="${id}" style="opacity:1" title="Excluir" aria-label="Excluir">${ic('trash', 13)}</button>`;
  const ed = (r, k, val, w, extra) => `<input class="in sm" value="${h(val)}" data-change="rec-edit" data-id="${r.id}" data-k="${k}" style="width:${w}px" ${extra}>`;
  return gap(panel(`Fontes de entrada <span class="faint">${src.length}</span>`, '<span class="small faint">de onde vem seu dinheiro</span>',
    src.map(x => `<div class="step">${swatch(x.color, 12)}<input class="in sm" value="${h(x.name)}" data-change="src-edit" data-id="${x.id}" style="flex:1" aria-label="Nome da fonte">${F.sourceInUse(s, x.id) ? '<span class="small faint">em uso</span>' : src.length > 1 ? del('src-del', x.id) : ''}</div>`).join('') +
    '<form data-action="src-add" class="row" style="margin-top:10px"><input class="in sm" name="name" required maxlength="80" placeholder="Nova fonte · ex: Vendas do digital, Freela, Afiliados" style="flex:1"><button class="btn sm" type="submit">Adicionar</button></form><div class="hint" style="margin:8px 0 0">Você também cria uma fonte nova só de digitar o nome ao lançar uma entrada.</div>')) +
    gap(panel(`Fixos e recorrentes <span class="faint">${rs.length}</span>`, '<span class="small faint">aparecem todo mês em "Previstos" para você confirmar</span>',
      rs.length ? rs.map(r => `<div class="habit" style="flex-wrap:wrap"><div class="habit-name" style="min-width:160px"><div class="n">${h(r.desc)}</div><div class="s">${label(r)}</div></div>` + ed(r, 'source', sourceName(s, r.kind === 'receita' ? r.incomeType : r.sourceId), 140, `list="fin-sources" placeholder="${r.kind === 'receita' ? 'Fonte' : 'Sai de…'}" title="${r.kind === 'receita' ? 'Fonte desta entrada' : 'Saiu do dinheiro de'}"`) + ed(r, 'amount', moneyIn(r.amount), 100, 'inputmode="decimal" title="Valor"') + ed(r, 'day', r.day, 60, 'type="number" min="1" max="31" title="Dia do mês"') + del('rec-del', r.id) + '</div>').join('') : '<div class="empty">Cadastre aluguel, internet, assinaturas, salário e outras entradas. Eles aparecem como previstos todo mês.</div>')) +
    panel('Novo fixo', '', '<form data-action="rec-add"><div class="form-grid">' + field('Tipo', `<select class="in" name="type">${opts([['despesa', 'Despesa fixa'], ['receita', 'Entrada (receita)']], 'despesa')}</select>`) + field('Descrição', '<input class="in" name="desc" required maxlength="300" placeholder="Ex: Aluguel, Internet, Spotify">') +
      field('Valor (R$)', '<input class="in mono" name="amount" inputmode="decimal" required placeholder="0,00">') + field('Dia do mês', '<input class="in" type="number" min="1" max="31" name="day" value="5">') +
      field('Forma de pagamento (despesa)', `<select class="in" name="method">${opts(Object.entries(FIN_METHODS), 'pix')}</select>`) + field('Cartão (se crédito)', `<select class="in" name="cardId">${opts([['', '—']].concat(F.activeCards(s).map(c => [c.id, c.name])), '')}</select>`) +
      field('Fonte · entrada: de onde vem · despesa: sai de', '<input class="in" name="source" list="fin-sources" placeholder="Ex: Salário, Vendas do digital">') + field('Categoria (despesa)', '<input class="in" name="category" list="fin-cats" placeholder="Ex: Moradia">') + `</div>${lists(s)}<button class="btn primary" type="submit">Adicionar fixo</button></form>`);
}
function config({ email, dark, cloud, app }) {
  return pageHead('Configurações') + '<div class="grid-half"><div class="stack">' +
    panel('Aparência', '', seg([['light', 'Claro'], ['dark', 'Escuro']], dark ? 'dark' : 'light', 'theme')) +
    (app === 'installed' ? '' : panel('Aplicativo', '', `<p class="small muted" style="margin-top:0">Instale o Finanças para abrir em tela cheia, com ícone próprio e mesmo sem internet.</p>` + (app === 'ready' ? `<button class="btn primary" data-action="install">Instalar aplicativo</button>` :
      `<p class="small muted" style="margin-bottom:0"><b>Android:</b> no Chrome, menu de três pontos e "Adicionar à tela inicial".<br><b>iPhone:</b> no Safari, Compartilhar e "Adicionar à Tela de Início".<br><b>Computador:</b> no Chrome ou Edge, ícone de instalar na barra de endereço.</p>`))) +
    panel('Conta', '', cloud ? `<p class="small muted" style="margin-top:0">Conectado como <b>${h(email)}</b>. Os dados sincronizam entre os aparelhos em que você entrar.</p><div class="row wrap"><button class="btn" data-action="sync-now">Sincronizar agora</button><button class="btn" data-action="sign-out">Sair</button></div>` : '<p class="small muted" style="margin:0">A nuvem ainda não foi configurada, então os dados ficam só neste navegador. Veja "Ligar a sincronização" no README.</p>') +
    '</div><div class="stack">' + panel('Seus dados', '', `<p class="small muted" style="margin-top:0">Para trazer suas finanças do Pauta: abra o Pauta, vá em Configurações, clique em "Exportar backup" e importe o arquivo aqui. Só a parte de finanças é lida, e importar duas vezes não duplica nada.</p><div class="row wrap"><label class="btn" style="cursor:pointer">Importar backup<input type="file" accept="application/json,.json" data-change="import" hidden></label><button class="btn" data-action="export">Exportar backup (.json)</button></div><div class="divider"></div><button class="btn danger" data-action="reset">Apagar todos os dados…</button>`) + '</div></div>';
}

/* ---------- login ---------- */
export function login(mode, msg) {
  const T = { in: ['Entrar', 'Entrar'], up: ['Criar conta', 'Criar conta'], forgot: ['Recuperar senha', 'Enviar link'], newpw: ['Nova senha', 'Salvar senha'] }[mode];
  const link = (m, l) => `<button type="button" class="linkbtn" data-action="auth-mode" data-v="${m}">${l}</button>`;
  return `<div class="login"><div class="panel login-box"><div class="brand"><div class="logo">F</div><h1 class="brand-name" style="margin:0">Finanças · ${T[0]}</h1></div>${msg ? `<p class="msg ${msg.ok ? 'ok' : 'bad'}" role="alert">${h(msg.text)}</p>` : ''}<form data-action="auth" data-mode="${mode}">` +
    (mode !== 'newpw' ? field('E-mail', '<input class="in" type="email" name="email" required autocomplete="username">') : '') +
    (mode !== 'forgot' ? field(mode === 'in' ? 'Senha' : 'Senha (mínimo 8 caracteres)', `<input class="in" type="password" name="password" required ${mode === 'in' ? '' : 'minlength="8"'} autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}">`) : '') +
    `<button class="btn primary" type="submit" style="width:100%;justify-content:center">${T[1]}</button></form><div class="login-links">${mode === 'in' ? link('up', 'Criar conta') + link('forgot', 'Esqueci a senha') : link('in', 'Voltar para o login')}</div></div></div>`;
}
