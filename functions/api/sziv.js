// functions/api/sziv.js — 355 (159): szív („Tetszik”) a weben, belépés nélkül.
// POST /api/sziv  { id: túra, jel: a böngésző véletlen jele ehhez a túrához, be: true | false }  →  { db: szám | null }
// A szám csak 5-től jön (a szerver dönt), hogy ki nyomta, sehol nincs meg. A látogató hálózati címe csak a visszaélés elleni
// számlálóhoz megy tovább; az adatbázis nem tárolja, naponta cserélt kulccsal ujjlenyomatot képez belőle, és éjfél után törli.
import { rpcJson } from '../_shared.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valasz = (adat, status = 200) => new Response(JSON.stringify(adat), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

export async function onRequestPost({ request, env }) {
  // csak a saját oldalunkról: más weboldal ne nyomhasson szívet a látogató nevében
  const honnan = request.headers.get('origin');
  const hely = request.headers.get('sec-fetch-site');
  if ((hely && hely !== 'same-origin') || (honnan && honnan !== new URL(request.url).origin)) return valasz({ hiba: 'honnan' }, 403);

  let b = null;
  try {
    const szoveg = await request.text();
    b = szoveg.length <= 300 ? JSON.parse(szoveg) : null;
  } catch (_e) {
    b = null;
  }
  if (!b || !UUID_RE.test(b.id) || !UUID_RE.test(b.jel) || typeof b.be !== 'boolean') return valasz({ hiba: 'adat' }, 400);

  try {
    const r = await rpcJson(env, 'web_sziv', {
      p_trip: b.id, p_jel: b.jel, p_be: b.be, p_halo: request.headers.get('cf-connecting-ip'),
    });
    if (!r || r.hiba) return valasz({ hiba: (r && r.hiba) || 'nincs' }, 404); // közben lekerült a túra
    return valasz({ db: r.db ?? null });
  } catch (e) {
    console.error('[sziv]', e.message);
    return valasz({ hiba: 'szerver' }, 502);
  }
}
