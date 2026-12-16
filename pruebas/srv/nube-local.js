// Servidor de prueba: las llamadas de Ronda a Supabase se atienden con la base Postgres local (mismas funciones SQL).
const { execFileSync } = require('child_process'); const fs = require('fs');
let n = 0; const log = [];
function lit(v) { if (v === null || v === undefined) return 'null'; if (typeof v === 'number' || typeof v === 'boolean') return String(v); if (typeof v === 'object') return `$rq$${JSON.stringify(v)}$rq$::jsonb`; return `$rq$${v}$rq$`; }
function rpc(fn, args) {
  if (!/^ronda_[a-z0-9_]+$/.test(fn)) return { status: 404, body: '{"message":"no existe"}' };
  const call = `public.${fn}(${Object.entries(args || {}).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')})`;
  const sql = (fn === 'ronda_bajar' || fn === 'ronda_bajar2') ? `select coalesce(jsonb_agg(to_jsonb(x) order by x.seq), '[]'::jsonb) from ${call} x;` : `select coalesce(to_jsonb(${call}), 'null'::jsonb);`;
  const f = `/tmp/rq-${process.pid}-${++n}.sql`; fs.writeFileSync(f, sql); fs.chmodSync(f, 0o644);
  try {
    const out = execFileSync('su', ['postgres', '-c', `psql -d ronda -At -v ON_ERROR_STOP=1 -f ${f}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    log.push([fn, 200]); return { status: 200, body: out || 'null' };
  } catch (e) {
    const m = String(e.stderr || e.message); const msg = (m.match(/ERROR:\s+(.*)/) || [, m])[1];
    const st = /does not exist/.test(m) && /function/.test(m) ? 404 : 400; log.push([fn, st, msg]);
    return { status: st, body: JSON.stringify({ message: msg }) };
  } finally { try { fs.unlinkSync(f); } catch (e) {} }
}
async function conectar(ctx) {
  await ctx.route(/supabase\.co\/rest\/v1\/rpc\//, async (route) => {
    const fn = route.request().url().split('/rpc/')[1].split('?')[0]; let args = {};
    try { args = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    const r = rpc(fn, args);
    if (fn === 'ronda_alarmas' && r.status === 200) { try { const o = JSON.parse(r.body); o.ahora = (await route.request().frame().evaluate(() => Date.now())) - (module.exports.adelantoMs || 0); r.body = JSON.stringify(o); } catch (e) {} }
    await route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.body });
  });
  await ctx.route(/supabase\.co\/functions\//, (r) => r.abort());
}
module.exports = { conectar, rpc, log, adelantoMs: 0 };
