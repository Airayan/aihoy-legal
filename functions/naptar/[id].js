// functions/naptar/[id].js  →  aihoy.app/naptar/<túra-uuid>   (275. kör, 2026-12-17)
//
// NAPTÁRFÁJL (.ics) EGY TÚRÁHOZ. Az app „Naptárba” gombja iPhone-on ezt nyitja meg a Safariban:
// a Safari felajánlja, hogy az eseményt az Apple Naptárba tegye. (Androidon az app a Google Naptár
// „új esemény” lapját nyitja, ehhez nem kell ez a fájl.) Belépés, engedély és csomag nélkül.
//
// Ugyanazt adja, mint a megosztott túraoldal (get_public_trip, a túra vége + 12 óráig él).
// Lejárt / nem létező túránál a megszokott „már nem elérhető” oldal jön.
//
// IDŐ: az app a túra helyszínének faliidejét tárolja UTC-nek álcázva (l. _shared.js fmtDateTime).
// Ezért „lebegő” időt írunk (Z és időzóna nélkül): a naptár pontosan azt az órát mutatja, ami az
// appban és a weboldalon is látszik, akárhol van épp a telefon.
// Rugalmas időpontú túra: egész napos esemény az ablak első napjától az utolsóig.
// Emlékeztető a fájlban: fix időpontnál 1 nappal előtte, egész naposnál előző nap 9:00-kor.

import { callRpc, pickLang, t, clip, renderGone, renderAppban } from '../_shared.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A leírás első sora (a többi a szervező saját szövege, ahogy beírta)
const RESZLETEK = {
  hu: 'Részletek és jelentkezés:',
  en: 'Details and sign-up:',
  de: 'Details und Anmeldung:',
  it: 'Dettagli e iscrizione:',
  el: 'Λεπτομέρειες και εγγραφή:',
  hr: 'Detalji i prijava:',
  pl: 'Szczegóły i zapisy:',
};

/** „2027-06-12T10:00:00+00:00” → { ev, ho, nap, ora, perc } a nyers számokból (nem toLocale). */
function reszek(iso) {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  return { ev: +m[1], ho: +m[2], nap: +m[3], ora: +(m[4] ?? 0), perc: +(m[5] ?? 0) };
}
const p2 = (n) => String(n).padStart(2, '0');
const napSzam = (r) => `${r.ev}${p2(r.ho)}${p2(r.nap)}`;
const lebegoIdo = (r) => `${napSzam(r)}T${p2(r.ora)}${p2(r.perc)}00`;
/** A faliidőhöz percet ad (UTC-számolással, hogy a nyári időszámítás ne csússzon bele). */
function plusz(r, perc) {
  const d = new Date(Date.UTC(r.ev, r.ho - 1, r.nap, r.ora, r.perc) + perc * 60000);
  return { ev: d.getUTCFullYear(), ho: d.getUTCMonth() + 1, nap: d.getUTCDate(), ora: d.getUTCHours(), perc: d.getUTCMinutes() };
}
const percben = (r) => Date.UTC(r.ev, r.ho - 1, r.nap, r.ora, r.perc) / 60000;

/** RFC 5545 szöveg: \ ; , és sortörés escape-elve. */
function ics(s) {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Sorhajtogatás 75 oktettnél (RFC 5545 3.1), UTF-8 karakterhatáron. */
function hajtogat(sor) {
  const enc = new TextEncoder();
  const darabok = [];
  let akt = '';
  let hossz = 0;
  for (const ch of sor) {
    const b = enc.encode(ch).length;
    const max = darabok.length === 0 ? 75 : 74; // a folytatósor szóköze is számít
    if (hossz + b > max) {
      darabok.push(akt);
      akt = ch;
      hossz = b;
    } else {
      akt += ch;
      hossz += b;
    }
  }
  darabok.push(akt);
  return darabok.join('\r\n ');
}

function most() {
  const d = new Date();
  return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T` +
    `${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
}

function naptarFajl(tr, id, lang) {
  const kezd = reszek(tr.start_date);
  if (!kezd) return null;
  const veg = reszek(tr.end_date);
  const link = `https://aihoy.app/trip/${id}`;
  const cim = String(tr.title ?? '').trim() || 'Aihoy!';
  const hely = [tr.port_name, tr.indulas_nev, tr.destination].map((x) => String(x ?? '').trim()).find((x) => x) ?? '';
  const rugalmas = !!(tr.rugalmas_napok && veg);

  const sorok = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Aihoy!//aihoy.app//HU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:trip-${id}@aihoy.app`,
    `DTSTAMP:${most()}`,
  ];
  if (rugalmas) {
    // egész napos: az utolsó nap is benne van (a DTEND kizáró)
    sorok.push(`DTSTART;VALUE=DATE:${napSzam(kezd)}`);
    sorok.push(`DTEND;VALUE=DATE:${napSzam(plusz({ ...veg, ora: 0, perc: 0 }, 24 * 60))}`);
  } else {
    const vege = veg && percben(veg) > percben(kezd) ? veg : plusz(kezd, 120);
    sorok.push(`DTSTART:${lebegoIdo(kezd)}`);
    sorok.push(`DTEND:${lebegoIdo(vege)}`);
  }
  sorok.push(`SUMMARY:${ics(cim)}`);
  if (hely) sorok.push(`LOCATION:${ics(hely)}`);
  const leiras = [
    rugalmas ? t(lang, 'tripFlexDays', { days: tr.rugalmas_napok }) : '',
    `${RESZLETEK[lang] ?? RESZLETEK.en} ${link}`,
    clip(tr.description, 400),
  ].filter(Boolean).join('\n\n');
  sorok.push(`DESCRIPTION:${ics(leiras)}`);
  sorok.push(`URL:${link}`);
  sorok.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(cim)}`,
    rugalmas ? 'TRIGGER:-PT15H' : 'TRIGGER:-P1D', 'END:VALARM');
  sorok.push('END:VEVENT', 'END:VCALENDAR');
  return sorok.map(hajtogat).join('\r\n') + '\r\n';
}

export async function onRequestGet({ params, env, request }) {
  const lang = pickLang(request);
  const id = String(params.id || '').replace(/\.ics$/i, '');
  if (!UUID_RE.test(id)) return renderGone('trip', lang, request);

  let tr;
  try {
    tr = await callRpc(env, 'get_public_trip', { p_trip_id: id });
  } catch (e) {
    console.error('[naptar]', e.message);
    return renderGone('trip', lang, request);
  }
  // 330 (145): „csak nőknek” túra 1–2. fokozaton — a pontos időpont nem megy ki a webre
  if (tr && (tr.web_szint === 1 || tr.web_szint === 2)) return renderAppban(lang);
  const fajl = tr ? naptarFajl(tr, id, lang) : null;
  if (!fajl) return renderGone('trip', lang, request);

  return new Response(fajl, {
    status: 200,
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `inline; filename="aihoy-${id.slice(0, 8)}.ics"`,
      'cache-control': 'public, max-age=300',
      'vary': 'Accept-Language',
      'x-robots-tag': 'noindex',
    },
  });
}
