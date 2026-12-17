// functions/naptar/uj.js  →  aihoy.app/naptar/uj?c=<cím>&k=<kezdet>&v=<vége>&h=<hely>   (279. kör, 2026-12-17)
//
// NAPTÁRFÁJL (.ics) A CÍMBEN KAPOTT ADATOKBÓL — adatbázis nélkül.
// Az iPhone-os app ezt nyitja meg, amikor a felhasználó a SAJÁT, frissen létrehozott túráját vagy
// utazási ablakát teszi a naptárába (ezeknek nincs nyilvános oldala, amiből a szerver dolgozhatna).
// A címben csak az esemény megy: cím, időpont, hely. Név, azonosító, token NEM.
//
//   c = cím (legfeljebb 80 karakter)                         — kötelező
//   k = kezdet:  ÉÉÉÉHHNN  (egész napos)  vagy  ÉÉÉÉHHNNTÓÓPP  (órával) — kötelező
//   v = vége:    ugyanolyan alakban, mint a k; egész naposnál az UTOLSÓ nap (még beleszámít)
//   h = hely (legfeljebb 80 karakter)
//
// IDŐ: „lebegő” (időzóna nélkül) — a naptár azt az órát mutatja, ami az appban látszik.
// Bármi hibás → 400, rövid szöveggel. Semmit nem tárol, nem naplóz tartalmat.

const NAP_RE = /^(\d{4})(\d{2})(\d{2})$/;
const IDO_RE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})$/;

const p2 = (n) => String(n).padStart(2, '0');

function olvas(s) {
  let m = String(s ?? '').match(IDO_RE);
  let egesz = false;
  if (!m) {
    m = String(s ?? '').match(NAP_RE);
    egesz = true;
  }
  if (!m) return null;
  const r = { ev: +m[1], ho: +m[2], nap: +m[3], ora: +(m[4] ?? 0), perc: +(m[5] ?? 0), egesz };
  // valódi dátum-e (pl. 02-31 nem)
  const d = new Date(Date.UTC(r.ev, r.ho - 1, r.nap, r.ora, r.perc));
  if (r.ev < 2020 || r.ev > 2100 || d.getUTCFullYear() !== r.ev || d.getUTCMonth() + 1 !== r.ho ||
      d.getUTCDate() !== r.nap || r.ora > 23 || r.perc > 59) return null;
  return r;
}
const percben = (r) => Date.UTC(r.ev, r.ho - 1, r.nap, r.ora, r.perc) / 60000;
function plusz(r, perc) {
  const d = new Date(Date.UTC(r.ev, r.ho - 1, r.nap, r.ora, r.perc) + perc * 60000);
  return { ev: d.getUTCFullYear(), ho: d.getUTCMonth() + 1, nap: d.getUTCDate(), ora: d.getUTCHours(), perc: d.getUTCMinutes() };
}
const napSzam = (r) => `${r.ev}${p2(r.ho)}${p2(r.nap)}`;
const lebegoIdo = (r) => `${napSzam(r)}T${p2(r.ora)}${p2(r.perc)}00`;

/** Vezérlőkarakterek ki, szóközök összevonva, hossz-korlát (karakterhatáron). */
function tiszta(s, max) {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return [...t].slice(0, max).join('');
}
function ics(s) {
  return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function hajtogat(sor) {
  const enc = new TextEncoder();
  const darabok = [];
  let akt = '';
  let hossz = 0;
  for (const ch of sor) {
    const b = enc.encode(ch).length;
    const max = darabok.length === 0 ? 75 : 74;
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
const rossz = (mi) => new Response(`Hibás naptár-link (${mi}).`, {
  status: 400,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store' },
});

export async function onRequestGet({ request }) {
  const q = new URL(request.url).searchParams;
  const cim = tiszta(q.get('c'), 80);
  const hely = tiszta(q.get('h'), 80);
  const kezd = olvas(q.get('k'));
  if (!cim) return rossz('c');
  if (!kezd) return rossz('k');
  let veg = q.get('v') ? olvas(q.get('v')) : null;
  if (q.get('v') && (!veg || veg.egesz !== kezd.egesz)) return rossz('v');
  if (veg && percben(veg) < percben(kezd)) return rossz('v');
  // legfeljebb 366 nap
  if (veg && percben(veg) - percben(kezd) > 366 * 24 * 60) return rossz('v');

  const sorok = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Aihoy!//aihoy.app//HU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:uj-${crypto.randomUUID()}@aihoy.app`,
    `DTSTAMP:${most()}`,
  ];
  if (kezd.egesz) {
    sorok.push(`DTSTART;VALUE=DATE:${napSzam(kezd)}`);
    sorok.push(`DTEND;VALUE=DATE:${napSzam(plusz(veg ?? kezd, 24 * 60))}`); // a DTEND kizáró
  } else {
    const vege = veg && percben(veg) > percben(kezd) ? veg : plusz(kezd, 120);
    sorok.push(`DTSTART:${lebegoIdo(kezd)}`);
    sorok.push(`DTEND:${lebegoIdo(vege)}`);
  }
  sorok.push(`SUMMARY:${ics(cim)}`);
  if (hely) sorok.push(`LOCATION:${ics(hely)}`);
  sorok.push('DESCRIPTION:Aihoy! · https://aihoy.app');
  sorok.push('URL:https://aihoy.app');
  sorok.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(cim)}`,
    kezd.egesz ? 'TRIGGER:-PT15H' : 'TRIGGER:-P1D', 'END:VALARM');
  sorok.push('END:VEVENT', 'END:VCALENDAR');

  return new Response(sorok.map(hajtogat).join('\r\n') + '\r\n', {
    status: 200,
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="aihoy.ics"',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
