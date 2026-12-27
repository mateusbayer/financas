// Conversa com o Supabase (login e tabela "records") usando só fetch.
const fail = (code, message) => Object.assign(new Error(message), { code });

export function createCloud({ url, key, storage, fetch: f = (...a) => fetch(...a) }) {
  url = url.replace(/\/+$/, '');
  const SESSION = 'financas-sessao-v1';
  let refreshing = null;
  const read = () => { try { return JSON.parse(storage.getItem(SESSION)); } catch { return null; } };
  const write = s => s ? storage.setItem(SESSION, JSON.stringify(s)) : storage.removeItem(SESSION);

  async function call(path, { method = 'GET', body, token, headers } = {}) {
    let r;
    try {
      r = await f(url + path, { method, body: body && JSON.stringify(body), headers: { apikey: key, ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }), ...headers } });
    } catch { throw fail('network', 'Sem conexão com a nuvem.'); }
    const text = await r.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* resposta sem JSON */ }
    if (r.ok) return data;
    const e = fail((data && (data.error_code || data.code)) || 'http', (data && (data.msg || data.message || data.error_description)) || 'Erro ' + r.status);
    e.status = r.status;
    if (r.status >= 500 || r.status === 429) e.code = r.status === 429 ? 'rate' : 'server';
    throw e;
  }
  function keep(d) {
    const s = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (d.expires_in || 3600) * 1000, user: { id: d.user.id, email: d.user.email } };
    write(s);
    return s;
  }
  async function refresh(old) {
    const s = read(); // outra aba pode já ter renovado
    if (!s) throw fail('expired', 'Entre de novo.');
    if (s.access_token !== old) return s;
    try { return keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })); }
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { write(null); throw fail('expired', 'Sua sessão terminou. Entre de novo.'); } throw e; }
  }
  function renew(old) {
    const go = () => refresh(old);
    refreshing = refreshing || (globalThis.navigator?.locks ? navigator.locks.request('financas-sessao', go) : go()).finally(() => { refreshing = null; });
    return refreshing;
  }
  async function authed(path, opts) {
    let s = read();
    if (!s) throw fail('expired', 'Entre de novo.');
    if (s.expires_at - Date.now() < 60000) s = await renew(s.access_token);
    try { return await call(path, { ...opts, token: s.access_token }); }
    catch (e) { if (e.status !== 401) throw e; s = await renew(s.access_token); return call(path, { ...opts, token: s.access_token }); }
  }
  const back = r => r ? '?redirect_to=' + encodeURIComponent(r) : '';
  return {
    session: read,
    async signIn(email, password) { return keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); },
    // devolve null quando o Supabase pede confirmação por e-mail
    async signUp(email, password, redirect) { const d = await call('/auth/v1/signup' + back(redirect), { method: 'POST', body: { email, password } }); return d && d.access_token ? keep(d) : null; },
    recover: (email, redirect) => call('/auth/v1/recover' + back(redirect), { method: 'POST', body: { email } }),
    setPassword: (token, password) => call('/auth/v1/user', { method: 'PUT', token, body: { password } }),
    async signOut() { const s = read(); write(null); if (s) await call('/auth/v1/logout?scope=local', { method: 'POST', token: s.access_token }).catch(() => {}); },
    list: (since, offset) => authed(`/rest/v1/records?select=key,data,deleted,updated_at&order=updated_at,key&limit=1000&offset=${offset}${since ? '&updated_at=gte.' + encodeURIComponent(since) : ''}`),
    upsert: rows => authed('/rest/v1/records?on_conflict=user_id,key', { method: 'POST', body: rows, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }),
  };
}
