// Servidor de teste: entrega o site e imita o login e a tabela do Supabase, tudo em memória.
// node tests/server.mjs          -> com nuvem falsa   |   node tests/server.mjs local -> sem nuvem
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export function createServer({ local = false } = {}) {
  const users = new Map(), access = new Map(), refresh = new Map(), rows = new Map();
  let clock = Date.now();
  const api = { rows, expireAccess: () => access.clear(), expireAll: () => { access.clear(); refresh.clear(); }, down: false };
  const grant = u => { const a = randomUUID(), r = randomUUID(); access.set(a, u); refresh.set(r, u); return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: u.id, email: u.email } }; };
  api.server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), q = url.searchParams, p = url.pathname;
    const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
    if (p.startsWith('/auth/') || p.startsWith('/rest/')) {
      if (api.down) return req.destroy();
      let raw = ''; for await (const c of req) raw += c;
      const body = raw ? JSON.parse(raw) : {}, user = access.get((req.headers.authorization || '').slice(7));
      if (!req.headers.apikey) return send(401, { message: 'No API key' });
      if (p === '/auth/v1/signup') { if (users.has(body.email)) return send(422, { error_code: 'user_already_exists', msg: 'x' }); const u = { id: randomUUID(), ...body }; users.set(u.email, u); return send(200, grant(u)); }
      if (p === '/auth/v1/token' && q.get('grant_type') === 'password') { const u = users.get(body.email); return u && u.password === body.password ? send(200, grant(u)) : send(400, { error_code: 'invalid_credentials', msg: 'x' }); }
      if (p === '/auth/v1/token') { const u = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); return u ? send(200, grant(u)) : send(400, { error_code: 'refresh_token_not_found', msg: 'x' }); }
      if (!user) return send(401, { message: 'JWT expired' });
      if (p === '/auth/v1/logout') return send(204);
      if (p === '/rest/v1/records' && req.method === 'GET') {
        const since = (q.get('updated_at') || 'gte.').slice(4), off = Number(q.get('offset'));
        return send(200, [...rows.values()].filter(r => r.user_id === user.id && r.updated_at >= since).sort((a, b) => a.updated_at < b.updated_at ? -1 : 1).slice(off, off + 7).map(({ user_id, ...r }) => r)); // página de 7 para exercitar a paginação
      }
      if (p === '/rest/v1/records') { for (const r of body) { clock = Math.max(clock + 1, Date.now()); rows.set(user.id + r.key, { ...r, user_id: user.id, updated_at: new Date(clock).toISOString() }); } return send(201); }
      return send(404, {});
    }
    if (p === '/config.js' && !local) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.FINANCAS_CONFIG={supabaseUrl:location.origin,supabaseKey:'teste'}"); }
    const file = path.join(root, p === '/' ? 'index.html' : decodeURIComponent(p));
    if (!file.startsWith(root + path.sep)) return send(403, {});
    try { const data = await readFile(file); res.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(data); } catch { send(404, {}); }
  });
  return api;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const local = process.argv[2] === 'local', port = Number(process.env.PORT) || (local ? 4181 : 4180);
  createServer({ local }).server.listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));
}
