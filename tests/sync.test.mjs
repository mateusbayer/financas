import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/core.js';
import { createCloud } from '../js/cloud.js';
import { createSync, dirtyRows, stable } from '../js/sync.js';
import { createServer } from './server.mjs';

async function setup(t) {
  const srv = createServer(); await new Promise(r => srv.server.listen(0, '127.0.0.1', r));
  t.after(() => { srv.server.closeAllConnections(); srv.server.close(); });
  const url = 'http://127.0.0.1:' + srv.server.address().port;
  const device = () => {
    const m = new Map(), storage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
    const d = { api: createCloud({ url, key: 'k', storage }), b: { state: F.defaultState(), shadow: {}, cursor: '' }, status: [] };
    d.sync = createSync({ api: d.api, get: () => d.b, save() {}, onRemote() {}, onStatus: s => d.status.push(s) });
    d.add = (desc, amount = 10) => F.addTransaction(d.b.state, { desc, amount, date: '2026-05-05' });
    d.descs = () => d.b.state.transactions.map(x => x.desc).sort();
    return d;
  };
  const pc = device(), cel = device();
  await pc.api.signUp('a@a.test', 'senha-teste'); await cel.api.signIn('a@a.test', 'senha-teste');
  return { srv, pc, cel, device };
}
const same = (a, b) => assert.equal(stable({ ...a.b.state, transactions: [...a.b.state.transactions].sort((x, y) => x.id < y.id ? -1 : 1) }), stable({ ...b.b.state, transactions: [...b.b.state.transactions].sort((x, y) => x.id < y.id ? -1 : 1) }));

test('lançamentos feitos nos dois aparelhos se juntam', async t => {
  const { pc, cel } = await setup(t);
  for (let i = 0; i < 20; i++) pc.add('pc' + i);
  cel.add('cel'); await pc.sync(); await cel.sync(); await pc.sync();
  assert.equal(pc.b.state.transactions.length, 21); same(pc, cel); assert.equal(dirtyRows(pc.b).length, 0);
});
test('edições em registros diferentes sobrevivem, e exclusão não volta', async t => {
  const { pc, cel, device } = await setup(t);
  pc.add('a'); pc.add('b'); pc.add('c'); await pc.sync(); await cel.sync();
  pc.b.state.transactions.find(x => x.desc === 'a').amount = 99;
  cel.b.state.transactions = cel.b.state.transactions.filter(x => x.desc !== 'b');
  cel.b.state.finance.incomeSources = cel.b.state.finance.incomeSources.filter(x => x.id !== 'extra');
  await cel.sync(); await pc.sync(); await cel.sync();
  assert.deepEqual(pc.descs(), ['a', 'c']); same(pc, cel); assert.equal(cel.b.state.transactions.find(x => x.desc === 'a').amount, 99);
  const novo = device(); await novo.api.signIn('a@a.test', 'senha-teste'); await novo.sync(); same(novo, pc);
});
test('sem internet guarda e envia depois', async t => {
  const { srv, pc, cel } = await setup(t);
  srv.down = true; pc.add('offline'); await pc.sync();
  assert.equal(pc.status.at(-1), 'offline'); assert.ok(dirtyRows(pc.b).length);
  srv.down = false; await pc.sync(); await cel.sync(); assert.deepEqual(cel.descs(), ['offline']);
});
test('renova a sessão sozinho e avisa quando ela acaba', async t => {
  const { srv, pc } = await setup(t);
  srv.expireAccess(); pc.add('x'); await pc.sync(); assert.equal(pc.status.at(-1), 'synced');
  srv.expireAll(); pc.add('y'); await pc.sync(); assert.equal(pc.status.at(-1), 'expired'); assert.deepEqual(pc.descs(), ['x', 'y']);
});
test('uma conta não vê os dados da outra', async t => {
  const { pc, device } = await setup(t); pc.add('segredo'); await pc.sync();
  const outro = device(); await outro.api.signUp('b@b.test', 'senha-teste'); await outro.sync(); assert.deepEqual(outro.descs(), []);
});
test('lançamento feito durante o envio também vai', async t => {
  const { pc, cel } = await setup(t); pc.add('1'); const p = pc.sync(); pc.add('2'); await p; await cel.sync(); assert.deepEqual(cel.descs(), ['1', '2']);
});
