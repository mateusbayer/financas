// Liga tudo: guarda no navegador, sincroniza, desenha a tela e trata os cliques.
import * as F from './core.js';
import * as V from './views.js';
import { createCloud } from './cloud.js';
import { createSync, dirtyRows, mergeState } from './sync.js';

const $ = s => document.querySelector(s);
const DATA = 'financas-dados-v1:', THEME = 'financas-tema-v1';
const cfg = window.FINANCAS_CONFIG || {};
const cloud = cfg.supabaseUrl && cfg.supabaseKey ? createCloud({ url: cfg.supabaseUrl, key: cfg.supabaseKey, storage: localStorage }) : null;
const SITE = location.origin + location.pathname;

const ui = { view: 'resumo', month: F.curMonth(), filter: '', drawer: null, auth: 'in', msg: null };
let bundle = null, owner = null, sync = null, status = 'local', timer = 0, stale = false, recoveryToken = null;

/* ---------- guardar ---------- */
const fresh = () => ({ state: F.defaultState(), shadow: {}, cursor: '' });
function load(who) {
  try { const b = JSON.parse(localStorage.getItem(DATA + who)); if (b && b.state) return { state: F.normalize(b.state), shadow: b.shadow || {}, cursor: b.cursor || '' }; }
  catch (e) { console.error('Dados locais ilegíveis:', e); }
  return null;
}
function save() {
  try { localStorage.setItem(DATA + owner, JSON.stringify(bundle)); return true; } catch { setStatus('full'); return false; }
}
function persist() {
  const ok = save();
  if (sync) { clearTimeout(timer); timer = setTimeout(sync, 600); if (ok) setStatus('saving'); }
}
function setStatus(s, e) {
  if (e) console.error('Sincronização:', e);
  status = s;
  if (s === 'expired') { ui.msg = { text: 'Sua sessão terminou. Entre de novo; o que você lançou continua salvo aqui.' }; return start(); }
  const el = $('#save-ind');
  if (el) { el.textContent = V.SAVE[s]; el.className = 'save-ind' + (['error', 'full', 'offline'].includes(s) ? ' err' : ''); }
}

/* ---------- início e conta ---------- */
function start() {
  clearTimeout(timer); sync = null; bundle = null; owner = null; ui.drawer = null;
  if (!cloud) { owner = 'local'; bundle = load(owner) || fresh(); status = 'local'; return render(); }
  const session = cloud.session();
  if (!session || recoveryToken) return render();
  owner = session.user.id;
  bundle = load(owner) || fresh();
  const before = load('local'); // o que foi lançado antes de existir login vai para a conta
  if (before) { bundle.state = mergeState(bundle.state, before.state, false); if (save()) localStorage.removeItem(DATA + 'local'); }
  const mine = owner;
  sync = createSync({ api: cloud, get: () => bundle, save: () => { if (owner === mine) save(); }, onRemote: () => { if (owner === mine) softRender(); }, onStatus: (s, e) => { if (owner === mine) setStatus(s, e); } });
  render();
  sync();
}
// Links de e-mail nunca abrem sessão sozinhos: assim um link de outra pessoa não consegue
// colocar os teus lançamentos na conta dela.
function readEmailLink() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!q.has('access_token') && !q.has('error')) return;
  history.replaceState(null, '', SITE);
  if (q.has('error')) ui.msg = { text: 'O link do e-mail venceu ou já foi usado. Peça outro.' };
  else if (q.get('type') === 'recovery') { recoveryToken = q.get('access_token'); ui.auth = 'newpw'; }
  else ui.msg = { ok: true, text: 'E-mail confirmado. Agora é só entrar.' };
}
const AUTH_ERR = { invalid_credentials: 'E-mail ou senha incorretos.', email_not_confirmed: 'Confirme o e-mail pelo link que enviamos antes de entrar.', user_already_exists: 'Já existe uma conta com este e-mail.', weak_password: 'Senha fraca. Use uma mais longa, com letras e números.', signup_disabled: 'A criação de contas está desligada.', rate: 'Muitas tentativas. Espere um pouco.', over_email_send_rate_limit: 'Muitos e-mails enviados. Espere um pouco.', same_password: 'Use uma senha diferente da atual.', network: 'Sem conexão com a nuvem.' };
async function auth(form) {
  const d = Object.fromEntries(new FormData(form)), mode = form.dataset.mode, btn = form.querySelector('[type=submit]');
  btn.disabled = true; ui.msg = null;
  try {
    if (mode === 'in') { await cloud.signIn(d.email, d.password); return start(); }
    if (mode === 'up') { if (await cloud.signUp(d.email, d.password, SITE)) return start(); ui.msg = { ok: true, text: 'Conta criada. Abra o link que chegou no seu e-mail e depois entre.' }; }
    if (mode === 'forgot') { await cloud.recover(d.email, SITE); ui.msg = { ok: true, text: 'Se o e-mail tiver conta, o link chega em instantes.' }; }
    if (mode === 'newpw') { await cloud.setPassword(recoveryToken, d.password); recoveryToken = null; await cloud.signOut(); ui.msg = { ok: true, text: 'Senha trocada. Entre com a nova.' }; }
    ui.auth = 'in';
  } catch (e) { ui.msg = { text: AUTH_ERR[e.code] || e.message }; }
  render();
  const mail = $('.login [name=email]'); if (mail && d.email) mail.value = d.email;
}
async function signOut(el) {
  clearTimeout(timer); await sync();
  if (!bundle) return; // a sessão caiu durante o envio
  if (dirtyRows(bundle).length && !confirmInline(el, 'Há dados não enviados. Sair e perder?')) return;
  const key = DATA + owner;
  owner = null; sync = null;
  localStorage.removeItem(key);
  await cloud.signOut();
  start();
}

/* ---------- aplicativo ---------- */
let installPrompt = null;
const appState = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'installed' : installPrompt ? 'ready' : 'manual';
const refreshConfig = () => { if (bundle && ui.view === 'config') softRender(); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; refreshConfig(); });
addEventListener('appinstalled', () => { installPrompt = null; refreshConfig(); });
navigator.serviceWorker?.register('sw.js').catch(() => { /* sem modo offline neste navegador */ });

/* ---------- tela ---------- */
const isDark = () => document.documentElement.dataset.theme === 'dark';
function setTheme(t, keep) { document.documentElement.dataset.theme = t; if (keep) try { localStorage.setItem(THEME, t); } catch { /* sem armazenamento */ } }
function render() {
  stale = false;
  if (!bundle) { $('#root').innerHTML = V.login(ui.auth, ui.msg); $('#drawer').innerHTML = $('#fab').innerHTML = ''; return; }
  $('#root').innerHTML = V.shell(ui, isDark());
  $('#main').innerHTML = V.page(bundle.state, ui, { dark: isDark(), cloud: !!cloud, app: appState(), email: cloud && cloud.session()?.user.email });
  if (ui.drawer && ui.drawer.id && !bundle.state.transactions.some(t => t.id === ui.drawer.id)) ui.drawer = null;
  $('#drawer').innerHTML = ui.drawer ? V.finDrawer(bundle.state, ui.drawer.id, ui.month) : '';
  $('#fab').innerHTML = ui.drawer ? '' : V.fab(ui.view);
  setStatus(status);
}
// Mudança vinda de outro aparelho não apaga o que está sendo digitado.
const busy = () => !!ui.drawer || !!document.activeElement?.matches('input,select,textarea') || [...document.querySelectorAll('#main input:not([type=hidden]):not([type=file])')].some(i => i.value !== i.defaultValue);
function softRender() { if (busy()) stale = true; else render(); }
document.addEventListener('focusout', () => setTimeout(() => { if (stale && bundle && !busy()) render(); }, 200));

function toast(title, sub, color = 'var(--ok)', icon = '✓') {
  const root = $('#toasts'), el = document.createElement('div');
  while (root.children.length >= 2) root.firstChild.remove();
  el.className = 'toast';
  el.innerHTML = `<div class="toast-ic" style="background:${color}">${V.h(icon)}</div><div><div class="toast-t">${V.h(title)}</div><div class="toast-s">${V.h(sub)}</div></div>`;
  root.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 3200);
}
const oops = (title, sub) => toast(title, sub, 'var(--bad)', '!');
function confirmInline(el, msg) {
  if (el.dataset.armed) return true;
  const old = el.innerHTML;
  el.dataset.armed = '1'; el.style.width = 'auto';
  el.innerHTML = `<span style="font-size:11px;color:var(--bad);white-space:nowrap">${msg}</span>`;
  setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.innerHTML = old; el.style.width = ''; } }, 3500);
  return false;
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type })), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const done = () => { persist(); render(); };

function submitTx(form) {
  const s = bundle.state, d = Object.fromEntries(new FormData(form)), amount = F.parseMoney(d.amount), inc = d.kind === 'receita';
  if (!(amount > 0)) return oops('Valor inválido', 'Use números como 45,90 ou 1.200,00');
  if (!d.desc.trim()) return oops('Falta a descrição', 'Escreva o que foi esse lançamento');
  if (!F.isDate(d.date)) return oops('Data inválida', 'Confira o dia do lançamento');
  if (d.kind === 'despesa' && d.method === 'credito' && !d.cardId) return oops('Escolha um cartão', 'Cadastre um cartão na aba Cartões');
  const data = { kind: d.kind, desc: d.desc, amount, date: d.date, method: d.method, cardId: d.cardId, installments: d.installments, group: d.group, category: d.category, incomeType: inc ? F.resolveSource(s, d.incomeSource) : '', sourceId: inc ? '' : F.resolveSource(s, d.paidFrom) };
  if (form.dataset.edit) {
    F.editTransaction(s, form.dataset.edit, data);
    ui.drawer = null; done();
    return toast('Lançamento salvo', `${d.desc.trim()} · ${F.money(amount)}`);
  }
  const n = F.addTransaction(s, data);
  ui.drawer = null; ui.month = F.monthOf(d.date); done();
  toast(inc ? 'Receita adicionada' : 'Gasto adicionado', `${d.desc.trim()} · ${F.money(amount)}${n > 1 ? ` em ${n}x` : ''}`, inc ? 'var(--ok)' : 'var(--accent)', 'R$');
}
async function importFile(file) {
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (!raw || typeof raw !== 'object' || (!Array.isArray(raw.transactions) && !raw.finance)) return oops('Nada de finanças aqui', 'Exporte um backup novo do Pauta e tente de novo');
    const inc = F.normalize(raw), lost = (raw.transactions || []).length - inc.transactions.length;
    bundle.state = mergeState(bundle.state, inc, true);
    done();
    toast('Backup importado', `${inc.transactions.length} lançamentos e ${inc.finance.cards.length} cartões` + (lost ? ` · ${lost} inválido(s) ignorado(s)` : ''));
  } catch (e) { console.error(e); oops('Arquivo inválido', 'Escolha um backup .json'); }
}

/* ---------- eventos ---------- */
const drop = (key, id) => { bundle.state.finance[key] = bundle.state.finance[key].filter(x => x.id !== id); };
const CLICK = {
  nav(el, d) { ui.view = d.v; ui.drawer = null; render(); scrollTo(0, 0); },
  async install() { const p = installPrompt; if (!p) return; installPrompt = null; await p.prompt(); render(); },
  theme(el, d) { setTheme(d.v, true); render(); },
  month(el, d) { ui.month = F.shiftMonth(ui.month, Number(d.v)); render(); },
  'month-today'() { ui.month = F.curMonth(); render(); },
  'fin-filter'(el, d) { ui.filter = d.v; render(); },
  'fin-open'() { ui.drawer = {}; render(); $('.drawer [name=desc]').focus(); },
  'fin-edit'(el, d) { ui.drawer = { id: d.id }; render(); },
  'close-drawer'() { ui.drawer = null; render(); },
  'fin-kind': pick, 'fin-method': pick,
  'fin-del'(el, d) { if (confirmInline(el, 'Excluir?')) { bundle.state.transactions = bundle.state.transactions.filter(t => t.id !== d.id); ui.drawer = null; done(); } },
  'fin-del-all'(el, d) { if (confirmInline(el, 'Excluir todas?')) { const p = bundle.state.transactions.find(t => t.id === d.id)?.parentId; if (p) bundle.state.transactions = bundle.state.transactions.filter(t => t.parentId !== p); ui.drawer = null; done(); } },
  'fin-export'() { download(`financas-${ui.month}.csv`, F.monthCSV(bundle.state, ui.month), 'text/csv;charset=utf-8'); },
  'card-paid'(el, d) { const p = bundle.state.finance.paidInvoices, k = F.invKey(d.id, d.m); if (p[k]) delete p[k]; else p[k] = F.todayISO(); done(); },
  'card-color'(el, d) { F.getCard(bundle.state, d.id).color = d.v; done(); },
  // cartão com compras é só arquivado, para o histórico continuar certo
  'card-del'(el, d) { if (confirmInline(el, 'Excluir cartão?')) { if (F.cardTx(bundle.state, d.id).length) F.getCard(bundle.state, d.id).archived = true; else drop('cards', d.id); done(); } },
  'src-del'(el, d) { if (confirmInline(el, 'Excluir?')) { drop('incomeSources', d.id); done(); } },
  'rec-del'(el, d) { if (confirmInline(el, 'Excluir?')) { drop('recurring', d.id); done(); } },
  'rec-launch'(el) { launch([el.closest('.recrow')]); },
  'rec-launch-all'() { launch([...document.querySelectorAll('.recrow')]); },
  export() { download(`financas-backup-${F.todayISO()}.json`, JSON.stringify(bundle.state, null, 2), 'application/json'); },
  reset(el) { if (confirmInline(el, 'Apagar tudo, em todos os aparelhos?')) { bundle.state = F.defaultState(); done(); toast('Dados apagados', 'O sistema está vazio'); } },
  'sync-now'() { clearTimeout(timer); sync(); },
  'sign-out': signOut,
  'auth-mode'(el, d) { ui.auth = d.v; ui.msg = null; recoveryToken = null; render(); },
};
function pick(el, d) {
  const f = el.closest('form'), k = d.action === 'fin-kind' ? 'kind' : 'method';
  f.elements[k].value = f.dataset[k] = d.v;
  el.parentElement.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); });
}
function launch(rows) {
  let n = 0;
  rows.forEach(row => {
    const r = bundle.state.finance.recurring.find(x => x.id === row.querySelector('button').dataset.id), v = F.parseMoney(row.querySelector('input').value);
    if (r && v > 0) n += F.launchRecurring(bundle.state, r, ui.month, v) ? 1 : 0;
  });
  if (n < rows.length) oops('Confira os valores', `${rows.length - n} previsto(s) sem valor válido`);
  if (n) { done(); toast(n === 1 ? 'Lançado' : `${n} lançamentos feitos`, `Previstos de ${F.monthLabel(ui.month)}`); }
}
const SUBMIT = {
  auth, 'fin-add': submitTx,
  'src-add'(f) { if (F.resolveSource(bundle.state, f.elements.name.value)) done(); },
  'card-add'(f) {
    const d = Object.fromEntries(new FormData(f)), limit = F.parseMoney(d.limit), cards = bundle.state.finance.cards;
    if (!d.name.trim() || !(limit >= 0)) return oops('Confira o limite', 'Use números como 5.000,00');
    cards.push({ id: F.uid(), name: d.name.trim(), limit, closingDay: Number(d.closingDay) || '', dueDay: Number(d.dueDay) || '', color: F.CARD_COLORS[cards.length % F.CARD_COLORS.length], archived: false, created: Date.now() });
    done();
  },
  'rec-add'(f) {
    const d = Object.fromEntries(new FormData(f)), amount = F.parseMoney(d.amount), s = bundle.state, inc = d.type === 'receita', exp = d.type === 'despesa', credit = exp && d.method === 'credito';
    if (!d.desc.trim() || !(amount > 0)) return oops('Confira o valor', 'Use números como 120,00');
    if (credit && !d.cardId) return oops('Escolha um cartão', 'Despesa no crédito precisa de um cartão');
    const src = F.resolveSource(s, d.source);
    s.finance.recurring.push({ id: F.uid(), kind: d.type, desc: d.desc.trim(), amount, day: Number(d.day) || 1, method: exp ? d.method : '', cardId: credit ? d.cardId : '', category: d.category.trim(), incomeType: inc ? src || 'salario' : '', sourceId: inc ? '' : src, start: F.curMonth(), active: true, created: Date.now() });
    s.finance = F.normalize(s).finance; // garante a fonte padrão
    done();
  },
};
const dayOr = (v, d) => { const n = Math.trunc(Number(v)); return n >= 1 && n <= 31 ? n : d; };
const CHANGE = {
  import(el) { importFile(el.files[0]); },
  'src-edit'(el, d) { const x = F.getSource(bundle.state, d.id); if (x && el.value.trim()) x.name = el.value.trim(); done(); },
  'card-edit'(el, d) {
    const c = F.getCard(bundle.state, d.id); if (!c) return;
    if (d.k === 'limit') { const v = F.parseMoney(el.value); if (v >= 0) c.limit = v; } else if (d.k === 'name') c.name = el.value.trim() || c.name; else c[d.k] = dayOr(el.value, '');
    done();
  },
  'rec-edit'(el, d) {
    const r = bundle.state.finance.recurring.find(x => x.id === d.id); if (!r) return;
    if (d.k === 'amount') { const v = F.parseMoney(el.value); if (v > 0) r.amount = v; }
    else if (d.k === 'day') r.day = dayOr(el.value, r.day);
    else { const id = F.resolveSource(bundle.state, el.value); if (r.kind === 'receita') r.incomeType = id || r.incomeType; else r.sourceId = id; }
    done();
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-action]'); if (el && el.tagName !== 'FORM') CLICK[el.dataset.action]?.(el, el.dataset); });
document.addEventListener('submit', e => { const fn = SUBMIT[e.target.dataset.action]; if (fn) { e.preventDefault(); fn(e.target); } });
document.addEventListener('change', e => { const el = e.target; CHANGE[el.dataset.change]?.(el, el.dataset); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.drawer) { ui.drawer = null; render(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.txrow')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && sync) sync(); });
addEventListener('online', () => sync && sync());
setInterval(() => { if (!document.hidden && sync) sync(); }, 60000);
// outra aba deste navegador salvou: usar a versão dela
addEventListener('storage', e => {
  if (!owner || e.key !== DATA + owner) return;
  if (e.newValue === null) return start();
  const b = load(owner); if (b) { bundle = b; softRender(); }
});

let theme = null; try { theme = localStorage.getItem(THEME); } catch { /* sem armazenamento */ }
setTheme(theme || 'light');
if (cloud) readEmailLink();
start();
