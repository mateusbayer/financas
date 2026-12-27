// Sincronização registro a registro. Cada lançamento, cartão, fixo, fonte e fatura paga é
// uma linha na nuvem, então mexer em coisas diferentes em dois aparelhos nunca perde nada.
// No mesmo registro, vale a última alteração enviada.
//
// bundle = { state, shadow, cursor }
//   shadow: o que sabemos que está na nuvem ({chave: texto} ou null se foi apagado lá)
import { normalize } from './core.js';

export function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}
export function flatten(s) {
  const m = new Map();
  s.transactions.forEach(x => m.set('tx:' + x.id, x));
  s.finance.cards.forEach(x => m.set('card:' + x.id, x));
  s.finance.recurring.forEach(x => m.set('rec:' + x.id, x));
  s.finance.incomeSources.forEach(x => m.set('src:' + x.id, x));
  Object.entries(s.finance.paidInvoices).forEach(([k, date]) => m.set('paid:' + k, { date }));
  return m;
}
export function unflatten(map) {
  const s = { transactions: [], finance: { cards: [], recurring: [], incomeSources: [], paidInvoices: {} } };
  const to = { tx: s.transactions, card: s.finance.cards, rec: s.finance.recurring, src: s.finance.incomeSources };
  for (const [key, data] of map) {
    const i = key.indexOf(':'), type = key.slice(0, i);
    if (type === 'paid') s.finance.paidInvoices[key.slice(i + 1)] = data.date;
    else if (to[type]) to[type].push(data);
  }
  return normalize(s);
}
export function dirtyRows(b) {
  const now = flatten(b.state), rows = [];
  for (const [key, data] of now) { const text = stable(data); if (b.shadow[key] !== text) rows.push({ key, data, deleted: false, text }); }
  for (const key of Object.keys(b.shadow)) if (b.shadow[key] !== null && !now.has(key)) rows.push({ key, data: {}, deleted: true, text: null });
  return rows;
}
// Aplica linhas vindas da nuvem. Devolve true se algo mudou na tela.
export function mergeRemote(b, rows) {
  const now = flatten(b.state);
  let changed = false;
  for (const r of rows) {
    if (!/^(tx|card|rec|src|paid):/.test(r.key)) continue; // tipo de uma versão mais nova do sistema
    const remote = r.deleted ? null : stable(r.data), known = r.key in b.shadow, before = b.shadow[r.key];
    if (known && before === remote) continue;
    const local = now.has(r.key) ? stable(now.get(r.key)) : null;
    const editedHere = known && local !== before; // alteração local ainda não enviada: ela vence
    b.shadow[r.key] = remote;
    if (editedHere || local === remote) continue;
    if (r.deleted) now.delete(r.key); else now.set(r.key, r.data);
    changed = true;
  }
  if (changed) b.state = unflatten(now);
  return changed;
}
// Junta outro estado (backup ou dados de antes do login) sem duplicar ids.
export function mergeState(base, extra, extraWins) {
  const a = flatten(base), x = flatten(extra);
  return unflatten(extraWins ? new Map([...a, ...x]) : new Map([...x, ...a]));
}

const OVERLAP = 2 * 60 * 1000; // relê os últimos 2 min para não pular gravações simultâneas
export function createSync({ api, get, onRemote, save, onStatus }) {
  let running = null, again = false;
  async function pull(b) {
    const since = b.cursor ? new Date(Date.parse(b.cursor) - OVERLAP).toISOString() : '';
    for (let offset = 0; ;) {
      const rows = await api.list(since, offset);
      if (!rows.length) break;
      offset += rows.length;
      const changed = mergeRemote(b, rows);
      const last = rows[rows.length - 1].updated_at;
      if (!b.cursor || Date.parse(last) > Date.parse(b.cursor)) b.cursor = last;
      if (changed) onRemote();
    }
  }
  async function push(b) {
    const rows = dirtyRows(b);
    for (let i = 0; i < rows.length; i += 400) {
      const part = rows.slice(i, i + 400);
      await api.upsert(part.map(({ key, data, deleted }) => ({ key, data, deleted })));
      part.forEach(r => { b.shadow[r.key] = r.text; });
      save();
    }
  }
  async function run() {
    onStatus('saving');
    try {
      do { again = false; const b = get(); await pull(b); save(); await push(b); } while (again || dirtyRows(get()).length);
      onStatus('synced');
    } catch (e) {
      onStatus(e.code === 'expired' ? 'expired' : e.code === 'network' ? 'offline' : 'error', e);
    }
  }
  return () => {
    if (running) { again = true; return running; }
    running = run().finally(() => { running = null; });
    return running;
  };
}
