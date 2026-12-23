// 243: a főoldal „képeslapja” — a legközelebbi, még szabad hellyel rendelkező túra (vízi vagy szárazföldi).
// GET /api/kovetkezo-tura?d=water|land → { id, title, destination, indulas_nev, start_date, end_date,
//   rugalmas_napok, capacity, free_seats, image_url } vagy { tura: null }.
// Ugyanazt a web_turak-ot hívja, mint a /turak oldal (ugyanazok a kapuk: csak még el nem indult, felnőtt,
// nem felfüggesztett szervező; koordináta és belső adat nem megy ki). 5 percig gyorsítótárazható.
import { turaRajz } from '../_shared.js';

const MEZOK = ['id', 'title', 'destination', 'indulas_nev', 'start_date', 'end_date', 'rugalmas_napok',
  'capacity', 'free_seats', 'image_url', 'domain'];

async function turak(env, domain) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/web_turak`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ p_domain: domain, p_szabad: true, p_limit: 1, p_sorrend: 'datum' }),
  });
  if (!res.ok) return null;
  const j = await res.json();
  return j && Array.isArray(j.turak) && j.turak.length ? j.turak[0] : null;
}

export async function onRequestGet({ request, env }) {
  const d = new URL(request.url).searchParams.get('d') === 'land' ? 'land' : 'water';
  let tr = null;
  try {
    tr = (await turak(env, d)) || (await turak(env, d === 'land' ? 'water' : 'land'));
  } catch (_) {
    tr = null;
  }
  // 322: fotó nélküli túránál a típus rajza (a képeslap különben a logót mutatná)
  if (tr && !tr.image_url) tr.image_url = turaRajz(tr.trip_mode, 800, tr.domain === 'land');
  const ki = tr ? Object.fromEntries(MEZOK.filter((k) => tr[k] !== undefined).map((k) => [k, tr[k]])) : { tura: null };
  return new Response(JSON.stringify(ki), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
