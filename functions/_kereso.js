// functions/_kereso.js — a webes túrakereső közös része (217. kör, 2026-12-06)
// ─────────────────────────────────────────────────────────────────────────────
// Útvonalak: /turak (magyar) · /trips (angol) — a nyelvet az ÚTVONAL dönti el (mint a
// főoldalnál: EN a gyökérben, HU a /hu/ alatt), nem a böngésző.
//
// Adat: két belépés nélkül hívható Supabase-függvény (121_web_kereso.sql):
//   · web_turak(...)             — meghirdetett túrák szűrőkkel (a get_public_trip kapuival)
//   · web_ablak_osszesites(...)  — „hova terveznek mások”: CSAK úti cél + hónap + darabszám
// A védett jellemzők (nem, irányultság, kor, hangulat, gyerekek) a weben SEHOL nem
// szűrhetők és nem jelennek meg — összesítve sem. (Arany döntése, 12-06.)
//
// Az oldal JavaScript nélkül működik: sima GET-űrlap, szerveroldali kirajzolás.
// Minden felhasználói szöveg az esc()-en megy át.
// ─────────────────────────────────────────────────────────────────────────────

import { esc, clip, icon, activityLabel, modeLabel, plainLabel, mapUrl, PLAY_URL, megosztScript, turaRajz, t, fmtHonap, nokCimke, pickLang, szivGomb, SZIV_CSS, SZIV_JS } from './_shared.js';

// iPhone: az App Store-link (2026-12-10 óta kint van az iOS-app).
export const APP_STORE_URL = 'https://apps.apple.com/app/id6840762280';

const NYELVEK = ['HU', 'EN', 'DE', 'IT', 'EL', 'HR', 'PL'];
const VIZ_TIPUSOK = ['skippered', 'bareboat', 'crew_finding', 'charter_host'];
const FOLD_TIPUSOK = ['offroad4x4', 'motorbike', 'cycling', 'hiking', 'winter_sports'];
const LAP = 24;

const SZ = {
  hu: {
    path: '/turak', masikPath: '/trips', masikNyelv: 'English', htmlLang: 'hu',
    title: 'Túrák és utazási tervek | Aihoy!',
    desc: 'Meghirdetett hajós, terepjárós, motoros, kerékpáros, gyalogos és téli túrák, és hogy hova terveznek mások. Keresés helyszín, időpont, ár és nyelv szerint.',
    h1: 'Túrák és tervek',
    lead: 'Meghirdetett programok vízen és szárazföldön, és hogy hova készülnek mások. Csatlakozni, foglalni és üzenni az appban tudsz.',
    mind: 'Mind', viz: 'Vízen', fold: 'Szárazföldön',
    keres: 'Hova mennél? (hely, túra neve)', tol: 'Ettől', ig: 'Eddig',
    tobb: 'Több szűrő', tipus: 'Típus', barmi: 'Bármilyen', arMax: 'Legfeljebb (€/fő)',
    nyelv: 'Nyelv', barmelyik: 'Bármelyik', gyerek: 'Gyerekbarát', nemdoh: 'Nemdohányzó',
    nokDb: (n) => (n ? `${n} csak nőknek szóló túra és utazási terv van az appban.` : 'Csak nőknek szóló túrákat és utazási terveket is találsz az appban.'), // 330 (145)
    nok: 'Csak nőknek', szabad: 'Van szabad hely', rend: 'Rendezés', rendDatum: 'Időpont szerint',
    rendAr: 'Ár szerint', gomb: 'Keresés', torol: 'Szűrők törlése',
    talalat: (n) => `${n} túra`, nincs: 'Ehhez a kereséshez most nincs meghirdetett túra.',
    nincsTipp: 'Add meg az utazási terved az appban: ha valaki hasonlót tervez vagy hirdet, az app összehoz vele.',
    hiba: 'Most nem érjük el a listát. Próbáld újra pár perc múlva.',
    elozo: '← Előző', kovetkezo: 'Következő →',
    szabadHely: (n) => `${n} szabad hely`, betelt: 'Betelt', elindult: 'Már elindult',
    megy: (g, f) => `${g} fő már megy · ${f} szabad hely`, terkep: 'Megnyitás térképen',
    rugalmas: (n) => `${n} napos, rugalmas időpont`, szervezo: 'Szervező',
    perHajo: '/ hajó', perFo: '/ fő', perJarmu: '/ jármű', perCsoport: 'a csoportnak',
    sajatKoltseg: 'Saját költségen · útitársat keres',
    tol_: (x) => `${x}-tól / fő`, kb: (x) => `kb. ${x} / fő teli létszámnál`,
    tervekH: 'Hova terveznek mások',
    tervekLead: 'Az app utazási tervei, összesítve: hely, hónap és darabszám. Nevet, profilt és pontos dátumot nem mutatunk.',
    terv: (n) => `${n} terv`, tervekNincs: 'Ehhez a kereséshez most nincs összesíthető terv.',
    tervTipp: 'Ha ugyanoda készülsz, az appban az utazási terved alapján összeköthetünk azokkal, akikkel illetek egymáshoz. Csak ha mindketten igent mondtok.',
    ctaH: 'Csatlakoznál?', ctaP: 'A foglalás, az üzenetek és a párosítás az appban van. A regisztráció ingyenes, nincs reklám és nincs végtelen hírfolyam.',
    android: 'Android · Google Play', iphone: 'iPhone · App Store', iphoneVaro: 'iPhone: szólunk, ha kész',
    biztonsag: 'Biztonság és adatkezelés', adatv: 'Adatvédelem', feltetelek: 'Felhasználási feltételek',
    gyermek: 'Gyermekvédelem', fooldal: 'Főoldal',
    menu: [['Túrák', '/turak', 1], ['Utazóknak', '/hu/pitch_user'], ['Szervezőknek', '/hu/pitch_business-2'], ['Biztonság', '/biztonsag'], ['Letöltés', '/hu/#letoltes']],
    honapok: ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'],
    honapFmt: (ev, nev) => `${ev}. ${nev}`,
    vizJel: 'Vízen', foldJel: 'Szárazföldön',
    jelLic: 'Jogosítvány kell',
    oszt: 'Megosztás', masolva: 'Link másolva', // 321
    // 252 (128): közös foglalás
    elo: (d) => `Előjelentkezés${d ? ` · döntés: ${d.ho}. ${d.nap}.` : ''}`, eloZart: 'Előjelentkezés lezárult', // 348
    eloMagy: 'A szervező választ a jelentkezők közül. A jelentkezés még nem foglal helyet.',
    kozos: 'Közös foglalás', kezdemenyezo: 'Kezdeményező',
    kozosMagy: 'Nem ő tartja a programot, ő is foglalja. Együtt foglaljátok le, és megosztjátok a költséget.',
  },
  en: {
    path: '/trips', masikPath: '/turak', masikNyelv: 'Magyar', htmlLang: 'en',
    title: 'Trips and travel plans | Aihoy!',
    desc: 'Sailing, 4×4, motorbike, cycling, hiking and winter trips, and where others are planning to go. Search by place, date, price and language.',
    h1: 'Trips and plans',
    lead: 'Trips on the water and on land, and where others are heading. You join, book and message in the app.',
    mind: 'All', viz: 'On the water', fold: 'On land',
    keres: 'Where to? (place, trip name)', tol: 'From', ig: 'Until',
    tobb: 'More filters', tipus: 'Type', barmi: 'Any', arMax: 'Max (€/person)',
    nyelv: 'Language', barmelyik: 'Any', gyerek: 'Child-friendly', nemdoh: 'Non-smoking',
    nokDb: (n) => (n ? `${n} women-only trips and travel plans are in the app.` : "You'll also find women-only trips and travel plans in the app."), // 330 (145)
    nok: 'Women only', szabad: 'Seats available', rend: 'Sort', rendDatum: 'By date',
    rendAr: 'By price', gomb: 'Search', torol: 'Clear filters',
    talalat: (n) => (n === 1 ? '1 trip' : `${n} trips`), nincs: 'No trips match this search right now.',
    nincsTipp: 'Add your travel plan in the app: if someone plans or posts something similar, the app puts you in touch.',
    hiba: "We can't reach the list right now. Please try again in a few minutes.",
    elozo: '← Previous', kovetkezo: 'Next →',
    szabadHely: (n) => (n === 1 ? '1 seat left' : `${n} seats left`), betelt: 'Full', elindult: 'Already started',
    megy: (g, f) => `${g} already going · ${f === 1 ? '1 seat left' : `${f} seats left`}`, terkep: 'Open on the map',
    rugalmas: (n) => (n === 1 ? '1 day, flexible dates' : `${n} days, flexible dates`), szervezo: 'Host',
    perHajo: '/ boat', perFo: '/ person', perJarmu: '/ vehicle', perCsoport: 'for the group',
    sajatKoltseg: 'Pay your own way · looking for companions',
    tol_: (x) => `from ${x} / person`, kb: (x) => `approx. ${x} / person when full`,
    tervekH: 'Where others are planning to go',
    tervekLead: 'Travel plans from the app, summarised: place, month and count. No names, profiles or exact dates.',
    terv: (n) => (n === 1 ? '1 plan' : `${n} plans`), tervekNincs: 'Nothing to summarise for this search yet.',
    tervTipp: "Heading the same way? In the app, your travel plan can connect you with people you'd get on with. Only if you both say yes.",
    ctaH: 'Want to join?', ctaP: 'Booking, messages and matching happen in the app. Signing up is free, with no ads and no endless feed.',
    android: 'Android · Google Play', iphone: 'iPhone · App Store', iphoneVaro: 'iPhone: notify me',
    biztonsag: 'Safety and data', adatv: 'Privacy', feltetelek: 'Terms of use',
    gyermek: 'Child safety', fooldal: 'Home',
    menu: [['Trips', '/trips', 1], ['For travellers', '/pitch_user'], ['For organisers', '/pitch_business-2'], ['Safety', '/safety'], ['Download', '/#letoltes']],
    honapok: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    honapFmt: (ev, nev) => `${nev} ${ev}`,
    vizJel: 'On the water', foldJel: 'On land',
    jelLic: 'Licence required',
    oszt: 'Share', masolva: 'Link copied', // 321
    // 252 (128): shared booking
    elo: (d) => `Pre-registration${d ? ` · decision: ${d.nap}/${d.ho}` : ''}`, eloZart: 'Pre-registration closed', // 348
    eloMagy: 'The organizer chooses from the applicants. Applying does not reserve a place yet.',
    kozos: 'Shared booking', kezdemenyezo: 'Initiator',
    kozosMagy: "They don't run this activity, they're booking it too. You book it together and share the cost.",
  },
};

// ── Bemenet: csak a várt alakú értékek mennek tovább ─────────────────────────
function datum(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null;
}

function bemenet(url) {
  const q = url.searchParams;
  const mod = ['viz', 'fold'].includes(q.get('mod')) ? q.get('mod') : '';
  const tipusOk = [...VIZ_TIPUSOK, ...FOLD_TIPUSOK];
  const ar = parseInt(q.get('ar') || '', 10);
  const oldal = parseInt(q.get('oldal') || '1', 10);
  return {
    q: (q.get('q') || '').slice(0, 60).trim(),
    mod,
    tipus: tipusOk.includes(q.get('tipus')) ? q.get('tipus') : '',
    tol: datum(q.get('tol')),
    ig: datum(q.get('ig')),
    ar: Number.isFinite(ar) && ar > 0 && ar <= 100000 ? ar : null,
    nyelv: NYELVEK.includes((q.get('nyelv') || '').toUpperCase()) ? q.get('nyelv').toUpperCase() : '',
    gyerek: q.get('gyerek') === '1',
    nemdoh: q.get('nemdoh') === '1',
    nok: q.get('nok') === '1',
    szabad: q.get('szabad') === '1',
    rend: q.get('rend') === 'ar' ? 'ar' : 'datum',
    oldal: Number.isFinite(oldal) && oldal >= 1 && oldal <= 25 ? oldal : 1,
  };
}

function vanSzuro(b) {
  return !!(b.q || b.mod || b.tipus || b.tol || b.ig || b.ar || b.nyelv || b.gyerek || b.nemdoh || b.nok || b.szabad || b.rend !== 'datum' || b.oldal > 1);
}

function link(path, b, valtozas) {
  const x = { ...b, ...valtozas };
  const p = new URLSearchParams();
  if (x.q) p.set('q', x.q);
  if (x.mod) p.set('mod', x.mod);
  if (x.tipus) p.set('tipus', x.tipus);
  if (x.tol) p.set('tol', x.tol);
  if (x.ig) p.set('ig', x.ig);
  if (x.ar) p.set('ar', String(x.ar));
  if (x.nyelv) p.set('nyelv', x.nyelv);
  if (x.gyerek) p.set('gyerek', '1');
  if (x.nemdoh) p.set('nemdoh', '1');
  if (x.nok) p.set('nok', '1');
  if (x.szabad) p.set('szabad', '1');
  if (x.rend === 'ar') p.set('rend', 'ar');
  if (x.oldal > 1) p.set('oldal', String(x.oldal));
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

// ── Supabase-hívás (jsonb-t visszaadó függvényhez) ───────────────────────────
async function rpcJson(env, fn, body) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error('Hiányzó SUPABASE_URL vagy SUPABASE_ANON_KEY környezeti változó.');
  }
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RPC ${fn} hiba: ${res.status} ${await res.text()}`);
  return res.json();
}

// ── Formázók ─────────────────────────────────────────────────────────────────
// A dátumot NYERSEN olvassuk (mint a /trip/<id> oldal): a szervező faliideje.
function nap(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? { ev: m[1], ho: m[2], nap: m[3] } : null;
}

function idoszak(s, e) {
  const a = nap(s);
  if (!a) return '';
  const b = nap(e);
  const elso = `${a.ev}. ${a.ho}. ${a.nap}.`;
  if (!b || (b.ev === a.ev && b.ho === a.ho && b.nap === a.nap)) return elso;
  if (b.ev === a.ev) return `${elso} – ${b.ho}. ${b.nap}.`;
  return `${elso} – ${b.ev}. ${b.ho}. ${b.nap}.`;
}

function honapNev(sz, yyyymm) {
  const m = String(yyyymm || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  return sz.honapFmt(m[1], sz.honapok[parseInt(m[2], 10) - 1] || m[2]);
}

function penz(x, cur) {
  const n = Math.round(Number(x) || 0).toLocaleString('hu-HU').replace(/ /g, ' ');
  return cur === 'EUR' || !cur ? `${n} €` : `${n} ${cur}`;
}

function arSor(sz, tr) {
  const cur = tr.currency || 'EUR';
  // 221: 0 €-s túra — nincs részvételi díj, mindenki a saját költségeit fizeti
  if (!tr.is_tiered && tr.price != null && Number(tr.price) <= 0) return sz.sajatKoltseg;
  if (!(tr.price > 0) && !(tr.price_per_person > 0)) return '';
  if (tr.is_tiered && tr.price_per_person) return sz.tol_(penz(tr.price_per_person, cur));
  if (tr.domain === 'land') {
    if (tr.ar_egyseg === 'jarmu') return `${penz(tr.price, cur)} ${sz.perJarmu}`;
    if (tr.ar_egyseg === 'fo') return `${penz(tr.price, cur)} ${sz.perFo}`;
    if (tr.ar_egyseg === 'osszes') return `${penz(tr.price, cur)} ${sz.perCsoport}`;
    return tr.price_per_person ? `${penz(tr.price_per_person, cur)} ${sz.perFo}` : `${penz(tr.price, cur)}`;
  }
  return `${penz(tr.price, cur)} ${sz.perHajo}`;
}

function arMegj(sz, tr) {
  const cur = tr.currency || 'EUR';
  if (tr.is_tiered || !tr.price_per_person) return '';
  if (tr.domain === 'land' && tr.ar_egyseg !== 'osszes') return '';
  return sz.kb(penz(tr.price_per_person, cur));
}

// 330 (145): „csak nőknek” túra 2-es fokozata — típus, tájegység, hónap, festett kép; a többi az appban
function nokJel(sz, lang, tr) { // 334: ha férfi vezeti, azt is kiírja
  if (!tr.nok_ferfi) return sz.nok;
  const s = plainLabel(nokCimke(lang, true, tr.trip_mode));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── 341: a kártya képei lapozhatók (a lista a 151-es web_tura_kepek_lista-ból; ha az nincs, marad az egy borító) ─────
const KEP_ELOTAG = 'https://seufpmzohygxjycpplli.supabase.co/storage/v1/object/public/';
/** 347: kicsinyített változat a Cloudflare-ről (volt: Supabase, havi 100 kép). Ha nem jön meg, a `data-ere` az eredetit tölti. */
const kicsi = (u, w) => (u.startsWith(KEP_ELOTAG) && !u.includes('?')
  ? `/cdn-cgi/image/width=${w},fit=scale-down,quality=70,format=auto/${u}` : u);
const nyil = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** A kép a kártya linkje alatt is a túrára visz; ujjal húzható, egérrel nyilakkal lapozható. */
function kepSor(lang, tr, land, cel) {
  const alap = turaRajz(tr.trip_mode, 800, land);
  const kepek = tr.kepek.filter((u) => typeof u === 'string' && u.startsWith(KEP_ELOTAG));
  return `<div class="tk-lap">${kepek.map((u, i) => `<a href="${esc(cel)}" tabindex="-1" aria-hidden="true" draggable="false"><img src="${esc(kicsi(u, 800))}" data-ere="${esc(u)}" alt="" draggable="false"${i ? ' loading="lazy"' : ''} onerror="if(this.dataset.ere){this.src=this.dataset.ere;delete this.dataset.ere}else{this.onerror=null;this.src='${alap}'}"></a>`).join('')}</div>
      <span class="tk-db" aria-hidden="true">1 / ${kepek.length}</span>
      <button type="button" class="tk-ny el" hidden aria-label="${esc(t(lang, 'photoPrev'))}">${nyil('M15 5l-7 7 7 7')}</button><button type="button" class="tk-ny kov" hidden aria-label="${esc(t(lang, 'photoNext'))}">${nyil('M9 5l7 7-7 7')}</button>`;
}

const LAP_SCRIPT = `<script>(function(){var lassu=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,eger=window.matchMedia&&matchMedia('(hover: hover)').matches;
[].forEach.call(document.querySelectorAll('.tk-lap'),function(s){var d=s.parentNode,n=d.querySelector('.tk-db'),e=d.querySelector('.el'),k=d.querySelector('.kov'),db=s.children.length;
function hol(){return Math.max(0,Math.min(db-1,Math.round(s.scrollLeft/(s.clientWidth||1))));}
function ir(){var v=hol();n.textContent=(v+1)+' / '+db;e.disabled=v===0;k.disabled=v===db-1;}
function lep(m){s.scrollTo({left:Math.max(0,Math.min(db-1,hol()+m))*s.clientWidth,behavior:lassu?'auto':'smooth'});}
s.addEventListener('scroll',function(){requestAnimationFrame(ir);},{passive:true});
if(eger){e.hidden=k.hidden=false;e.addEventListener('click',function(){lep(-1);});k.addEventListener('click',function(){lep(1);});}ir();});})();</script>`;

/** 341: a túra linkje a lista nyelvén nyíljon, ha a böngésző másikat kérne (angol lista + magyar telefon → `?ny=en`).
 *  Az angol listát olvasó német látogató viszont a túrát továbbra is németül kapja. */
const turaLink = (tr) => `/trip/${tr.id}${tr.nyKer ? `?ny=${tr.nyKer}` : ''}`;

function lenyegKartya(sz, lang, tr, land) {
  const tipus = modeLabel(lang, tr.trip_mode);
  return `
  <div class="tk ${land ? 'tk-land' : ''}">
    <div class="tk-kep">
      <div class="tk-nokep">${icon(land ? 'route' : 'anchor')}</div>
      <img src="${turaRajz(tr.trip_mode, 800, land)}" alt="" loading="lazy" onerror="this.remove()">
      <span class="tk-mod">${esc(land ? sz.foldJel : sz.vizJel)}</span>
    </div>
    <div class="tk-test">
      <h3><a class="tk-nyit" href="${esc(turaLink(tr))}">${esc([tipus, nokJel(sz, lang, tr)].filter(Boolean).join(' · '))}</a></h3>
      <div class="tk-sor">${icon('calendar')}<span>${esc(fmtHonap(lang, tr.web_honap))}</span></div>
      ${tr.web_terulet ? `<div class="tk-sor">${icon('pin')}<span>${esc(clip(tr.web_terulet, 60))}</span></div>` : ''}
      <div class="tk-jelek"><span>${esc(t(lang, 'appbanTobbi'))}</span></div>
    </div>
  </div>`;
}

// ── Kártya ───────────────────────────────────────────────────────────────────
function kartya(sz, lang, tr) {
  const land = tr.domain === 'land';
  if (tr.web_szint === 2) return lenyegKartya(sz, lang, tr, land); // 330 (145)
  // rugalmas időpontnál a start_date csak a legkorábbi indulás — ott nem „elindult”
  const elindult = !tr.rugalmas_napok && tr.start_date ? Date.parse(tr.start_date) < Date.now() : false;
  const tipus = modeLabel(lang, tr.trip_mode);
  // 241: indulás → cél külön; a cél neve térképlink (a cél a túra helye, nem az indulás)
  const cel = String(tr.destination || '').trim();
  // a kártyán az indulásból csak a település (a „Szeged, Mars tér” / „Szeged, Magyarország” első része)
  const ind = String(tr.indulas_nev || '').split(',')[0].trim();
  const celLink = cel
    ? `<a class="tk-terkep" href="${esc(mapUrl(cel))}" target="_blank" rel="noopener" title="${esc(sz.terkep)}">${esc(clip(cel, 50))}</a>`
    : '';
  const helyHtml = cel && ind && ind.toLowerCase() !== cel.toLowerCase()
    ? `${esc(clip(ind, 40))} → ${celLink}`
    : cel ? celLink : esc(clip(ind, 60));
  const ar = arSor(sz, tr);
  const megj = arMegj(sz, tr);
  const jelek = [];
  if (tr.gyerekbarat) jelek.push(sz.gyerek);
  if (tr.nemdohanyzo) jelek.push(sz.nemdoh);
  if (tr.csak_nok) jelek.push(nokJel(sz, lang, tr));
  if (tr.license_required) jelek.push(sz.jelLic);
  if (Array.isArray(tr.languages) && tr.languages.length) jelek.push(tr.languages.join(' · '));
  // 241: már menők = létszám − szabad hely (a szerver ugyanígy számol: elfogadott foglalások +
  // külsősök + a szervező és a vele utazók). 0-nál nem írunk számot, csak a szabad helyet.
  const megy = typeof tr.capacity === 'number' && typeof tr.free_seats === 'number'
    ? Math.max(tr.capacity - tr.free_seats, 0) : 0;
  const hely_ = elindult
    ? sz.elindult
    : typeof tr.free_seats === 'number'
      ? (tr.free_seats > 0 ? (megy > 0 ? sz.megy(megy, tr.free_seats) : sz.szabadHely(tr.free_seats)) : sz.betelt)
      : '';
  const ki0 = [tr.company_name, tr.organizer_name].filter(Boolean).map((x) => clip(x, 40)).join(' · ');
  // 252 (128): közös foglalásnál a feltöltő „Kezdeményező”, nem szervező
  const ki = tr.kozos_foglalas && ki0 ? `${sz.kezdemenyezo}: ${ki0}` : ki0;
  const kozosJel = tr.kozos_foglalas
    ? `<span class="tk-kozos" title="${esc(sz.kozosMagy)}">${icon('handshake')}${esc(sz.kozos)}</span>`
    : '';
  // 348 (154): a szervező választ a jelentkezők közül
  const eloJel = tr.elo && !elindult
    ? `<span class="tk-elo" title="${esc(sz.eloMagy)}">${icon('valaszt')}${esc(tr.elo.nyitva ? sz.elo(nap(tr.elo.hatarido)) : sz.eloZart)}</span>`
    : '';
  return `
  <div class="tk ${land ? 'tk-land' : ''}">
    <div class="tk-kep">
      <div class="tk-nokep">${icon(land ? 'route' : 'anchor')}</div>
      ${Array.isArray(tr.kepek) && tr.kepek.length > 1
        ? kepSor(lang, tr, land, turaLink(tr))
        : tr.image_url
        ? `<img src="${esc(tr.image_url)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${turaRajz(tr.trip_mode, 800, land)}'">`
        : `<img src="${turaRajz(tr.trip_mode, 800, land)}" alt="" loading="lazy" onerror="this.remove()">`}
      <span class="tk-mod">${esc(land ? sz.foldJel : sz.vizJel)}${tipus ? ` · ${esc(tipus)}` : ''}</span>
      <button type="button" class="tk-oszt" hidden data-oszt="https://aihoy.app/trip/${esc(tr.id)}${tr.ny ? `?ny=${tr.ny}` : ''}" data-cim="${esc([clip(tr.title, 90), idoszak(tr.start_date, tr.end_date)].filter(Boolean).join(' · '))}" title="${esc(sz.oszt)}" aria-label="${esc(`${sz.oszt}: ${clip(tr.title, 80)}`)}">${icon('share')}<span class="tk-buborek" aria-hidden="true">${esc(sz.masolva)}</span></button>
      ${elindult ? '' : szivGomb(lang, tr.id, tr.sziv, { oszt: 'tk-sziv' })}
    </div>
    <div class="tk-test">
      <h3><a class="tk-nyit" href="${esc(turaLink(tr))}">${esc(clip(tr.title, 80))}</a></h3>
      <div class="tk-sor">${icon('calendar')}<span>${esc(idoszak(tr.start_date, tr.end_date))}${tr.rugalmas_napok ? ` · ${esc(sz.rugalmas(tr.rugalmas_napok))}` : ''}</span></div>
      ${helyHtml ? `<div class="tk-sor">${icon(cel && ind ? 'route' : 'pin')}<span>${helyHtml}</span></div>` : ''}
      ${hely_ ? `<div class="tk-sor">${icon('users')}<span>${esc(hely_)}</span></div>` : ''}
      ${ki ? `<div class="tk-sor">${icon(tr.company_name ? 'building' : 'user')}<span>${esc(ki)}</span></div>` : ''}
      ${ar ? `<div class="tk-ar">${esc(ar)}${megj ? `<small>${esc(megj)}</small>` : ''}</div>` : ''}
      ${jelek.length || kozosJel || eloJel ? `<div class="tk-jelek">${eloJel}${kozosJel}${jelek.map((j) => `<span>${esc(j)}</span>`).join('')}</div>` : ''}
    </div>
  </div>`;
}

// ── Oldal ────────────────────────────────────────────────────────────────────
export async function kereso({ request, env }, lang) {
  const sz = SZ[lang];
  const url = new URL(request.url);
  const b = bemenet(url);
  const iosHref = APP_STORE_URL;

  let turak = null;
  let tervek = null;
  let hiba = false;
  try {
    const params = {
      p_szoveg: b.q || null,
      p_domain: b.mod === 'viz' ? 'water' : b.mod === 'fold' ? 'land' : null,
      p_tipus: b.tipus || null,
      p_tol: b.tol,
      p_ig: b.ig,
      p_ar_max: b.ar,
      p_nyelv: b.nyelv || null,
      p_gyerekbarat: b.gyerek || null,
      p_nemdohanyzo: b.nemdoh || null,
      p_csak_nok: b.nok || null,
      p_szabad: b.szabad || null,
      p_sorrend: b.rend,
      p_limit: LAP,
      p_offset: (b.oldal - 1) * LAP,
    };
    [turak, tervek] = await Promise.all([
      rpcJson(env, 'web_turak', params),
      rpcJson(env, 'web_ablak_osszesites', { p_szoveg: b.q || null, p_tol: b.tol, p_ig: b.ig }),
    ]);
  } catch (e) {
    console.error('[kereso]', e.message);
    hiba = true;
  }

  const lista = Array.isArray(turak?.turak) ? turak.turak : [];
  // 332 (146): a túrák címe az oldal nyelvén, ahol van tárolt fordítás; ha nem jön, az eredeti cím marad
  // 341: a lapozható képek ugyanígy, külön jönnek; ha nem jönnek, a borító marad
  if (lista.length) {
    const p_ids = lista.map((x) => x.id).filter(Boolean);
    const [cimek, kepek, elo, sziv] = await Promise.all([
      rpcJson(env, 'web_tura_cimek', { p_ids, p_nyelv: lang }).catch((e) => { console.error('[kereso] címek:', e.message); return null; }),
      rpcJson(env, 'web_tura_kepek_lista', { p_ids }).catch((e) => { console.error('[kereso] képek:', e.message); return null; }),
      rpcJson(env, 'web_elo', { p_ids }).catch((e) => { console.error('[kereso] előjelentkezés:', e.message); return null; }), // 348
      rpcJson(env, 'web_szivek', { p_ids }).catch((e) => { console.error('[kereso] szív:', e.message); return null; }), // 355
    ]);
    const bongeszo = pickLang(request);
    const nyKer = (lang === 'hu' ? bongeszo !== 'hu' : bongeszo === 'hu') ? lang : '';
    for (const x of lista) {
      if (cimek && cimek[x.id]) { x.title = cimek[x.id]; x.ny = lang; }
      if (kepek && Array.isArray(kepek[x.id])) x.kepek = kepek[x.id];
      if (elo && elo[x.id]) x.elo = elo[x.id];
      if (sziv && sziv[x.id]) x.sziv = sziv[x.id];
      x.nyKer = nyKer;
    }
  }
  const osszes = Number(turak?.osszes) || 0;
  const csoportok = Array.isArray(tervek?.csoportok) ? tervek.csoportok : [];

  const modFul = (kulcs, cimke) =>
    `<a class="ful ${b.mod === kulcs ? 'on' : ''}" href="${esc(link(sz.path, b, { mod: kulcs, tipus: '', oldal: 1 }))}">${esc(cimke)}</a>`;
  // 274: a fejléc Vízen / Szárazföldön kapcsolója itt szűr is (ugyanaz, mint a fülek)
  const modGomb = (kulcs, cimke, ikon) =>
    `<button type="button" data-set="${kulcs}" data-href="${esc(link(sz.path, b, { mod: kulcs, tipus: '', oldal: 1 }))}" aria-pressed="${b.mod === kulcs ? 'true' : 'false'}" aria-label="${esc(cimke)}">${ikon}<span>${esc(cimke)}</span></button>`;
  const modKapcs = `<div class="modkapcs" role="group" aria-label="${lang === 'hu' ? 'Mód' : 'Mode'}">${modGomb('viz', sz.viz, '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/></svg>')}${modGomb('fold', sz.fold, '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>')}</div>`;

  const tipusok = b.mod === 'viz' ? VIZ_TIPUSOK : b.mod === 'fold' ? FOLD_TIPUSOK : [...VIZ_TIPUSOK, ...FOLD_TIPUSOK];
  const opt = (v, cimke, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(cimke)}</option>`;
  const chk = (nev, cimke, on) =>
    `<label class="chk"><input type="checkbox" name="${nev}" value="1"${on ? ' checked' : ''}><span>${esc(cimke)}</span></label>`;
  const tobbNyitva = !!(b.tipus || b.ar || b.nyelv || b.gyerek || b.nemdoh || b.nok || b.szabad || b.rend !== 'datum');

  const urlap = `
  <form class="urlap" method="get" action="${sz.path}">
    ${b.mod ? `<input type="hidden" name="mod" value="${esc(b.mod)}">` : ''}
    <div class="sor1">
      <label class="mezo nagy"><span class="sr">${esc(sz.keres)}</span>${icon('pin')}
        <input type="search" name="q" value="${esc(b.q)}" placeholder="${esc(sz.keres)}" maxlength="60" autocomplete="off"></label>
      <label class="mezo"><span class="cimke">${esc(sz.tol)}</span><input type="date" name="tol" value="${esc(b.tol || '')}"></label>
      <label class="mezo"><span class="cimke">${esc(sz.ig)}</span><input type="date" name="ig" value="${esc(b.ig || '')}"></label>
      <button class="gomb" type="submit">${esc(sz.gomb)}</button>
    </div>
    <details class="tobb"${tobbNyitva ? ' open' : ''}>
      <summary>${esc(sz.tobb)}</summary>
      <div class="sor2">
        <label class="mezo"><span class="cimke">${esc(sz.tipus)}</span><select name="tipus">${opt('', sz.barmi, !b.tipus)}${tipusok.map((x) => opt(x, modeLabel(lang, x), b.tipus === x)).join('')}</select></label>
        <label class="mezo"><span class="cimke">${esc(sz.arMax)}</span><input type="number" name="ar" min="1" max="100000" step="1" inputmode="numeric" value="${esc(b.ar || '')}"></label>
        <label class="mezo"><span class="cimke">${esc(sz.nyelv)}</span><select name="nyelv">${opt('', sz.barmelyik, !b.nyelv)}${NYELVEK.map((x) => opt(x, x, b.nyelv === x)).join('')}</select></label>
        <label class="mezo"><span class="cimke">${esc(sz.rend)}</span><select name="rend">${opt('datum', sz.rendDatum, b.rend === 'datum')}${opt('ar', sz.rendAr, b.rend === 'ar')}</select></label>
      </div>
      <div class="sor3">
        ${chk('szabad', sz.szabad, b.szabad)}${chk('gyerek', sz.gyerek, b.gyerek)}${chk('nemdoh', sz.nemdoh, b.nemdoh)}${chk('nok', sz.nok, b.nok)}
      </div>
    </details>
    ${vanSzuro(b) ? `<a class="torol" href="${sz.path}">${esc(sz.torol)}</a>` : ''}
  </form>`;

  const lapozo = osszes > LAP
    ? `<nav class="lapozo">
        ${b.oldal > 1 ? `<a href="${esc(link(sz.path, b, { oldal: b.oldal - 1 }))}">${esc(sz.elozo)}</a>` : '<span></span>'}
        <span>${b.oldal} / ${Math.ceil(osszes / LAP)}</span>
        ${b.oldal * LAP < osszes ? `<a href="${esc(link(sz.path, b, { oldal: b.oldal + 1 }))}">${esc(sz.kovetkezo)}</a>` : '<span></span>'}
      </nav>`
    : '';

  const talalatok = hiba
    ? `<div class="ures">${icon('anchor')}<p>${esc(sz.hiba)}</p></div>`
    : lista.length
      ? `<div class="db">${esc(sz.talalat(osszes))}</div><div class="racs">${lista.map((tr) => kartya(sz, lang, tr)).join('')}</div>${lapozo}`
      : `<div class="ures">${icon('compass')}<p><strong>${esc(sz.nincs)}</strong></p><p>${esc(sz.nincsTipp)}</p></div>`;

  // 330 (145): hány csak nőknek szóló bejegyzés él. 3 alatt szám nélkül; ha egy sincs, nem írunk semmit.
  const nokDb = turak && turak.nok_db != null ? Number(turak.nok_db) : null;
  const nokSor = !hiba && nokDb !== null ? `<p class="nok-sor">${icon('users')}<span>${esc(sz.nokDb(nokDb))}</span></p>` : '';

  const tervHtml = hiba
    ? ''
    : `<section class="tervek">
        <h2>${esc(sz.tervekH)}</h2>
        <p class="halk">${esc(sz.tervekLead)}</p>
        ${csoportok.length
          ? `<ul class="terv-lista">${csoportok.map((g) => `
              <li><div class="terv-fej"><strong>${esc(clip(g.cel, 50))}</strong><span>${esc(honapNev(sz, g.honap))}</span><em>${esc(sz.terv(g.db))}</em></div>
              ${Array.isArray(g.tevekenysegek) && g.tevekenysegek.length
                ? `<div class="terv-tev">${g.tevekenysegek.map((a) => `<span>${esc(plainLabel(activityLabel(lang, a)))}</span>`).join('')}</div>`
                : ''}</li>`).join('')}</ul>`
          : `<p class="halk">${esc(sz.tervekNincs)}</p>`}
        <p class="tipp">${esc(sz.tervTipp)}</p>
      </section>`;

  const html = `<!DOCTYPE html>
<html lang="${sz.htmlLang}" data-mod="${b.mod === 'fold' ? 'fold' : 'viz'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(sz.title)}</title>
<meta name="description" content="${esc(sz.desc)}">
${vanSzuro(b) ? '<meta name="robots" content="noindex,follow">' : ''}
<link rel="canonical" href="https://aihoy.app${sz.path}">
<link rel="alternate" hreflang="hu" href="https://aihoy.app/turak">
<link rel="alternate" hreflang="en" href="https://aihoy.app/trips">
<link rel="alternate" hreflang="x-default" href="https://aihoy.app/trips">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Aihoy!">
<meta property="og:title" content="${esc(sz.title)}">
<meta property="og:description" content="${esc(sz.desc)}">
<meta property="og:image" content="https://aihoy.app/${lang === 'hu' ? 'og-hu-2.jpg' : 'og-en-2.jpg'}">
<meta property="og:url" content="https://aihoy.app${sz.path}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#0A1628">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Outfit:wght@400;500;600&display=swap" rel="stylesheet">
<script>(function(){try{var d=document.documentElement;var mh=+new Intl.DateTimeFormat('en',{timeZone:'Europe/Budapest',month:'numeric'}).format(new Date()),ev=(location.search.match(/evszak=(tavasz|nyar|osz|tel)/)||[])[1]||(mh>=3&&mh<=5?'tavasz':mh>=6&&mh<=8?'nyar':mh>=9&&mh<=11?'osz':'tel');d.setAttribute('data-evszak',ev);if(!d.hasAttribute('data-mod'))d.setAttribute('data-mod',localStorage.getItem('aihoy_mod')==='fold'?'fold':'viz');}catch(e){}})();</script>
<style>${CSS}</style>
</head>
<body>
<header class="fejlec">
  <a class="brand" href="${lang === 'hu' ? '/hu/' : '/'}"><span class="brand-logo" aria-hidden="true"></span><span>Aihoy!</span></a>
  <span class="logo-nagy" aria-hidden="true"></span>
  <nav class="fomenu">${sz.menu.map(([n, u, akt]) => `<a href="${u}"${akt ? ' class="akt" aria-current="page"' : ''}>${esc(n)}</a>`).join('')}</nav>
  <div class="fej-jobb">${modKapcs}<a class="nyelv" href="${sz.masikPath}${b.mod ? '?mod=' + b.mod : ''}" hreflang="${lang === 'hu' ? 'en' : 'hu'}">${lang === 'hu' ? 'EN' : 'HU'}</a></div>
</header>
<script>/* 274: mód-kapcsoló: a választás megmarad; a túrakereső linkje a módhoz igazodik */(function(){var d=document.documentElement,gs=[].slice.call(document.querySelectorAll('.modkapcs button'));if(!gs.length)return;function linkek(m){[].forEach.call(document.querySelectorAll('a[href]'),function(a){var u=a.getAttribute('href').split('?');if((u[0]==='/turak'||u[0]==='/trips')&&(u.length===1||u[1]==='mod=viz'||u[1]==='mod=fold'))a.setAttribute('href',u[0]+(m==='fold'?'?mod=fold':''));});}function jel(m){gs.forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-set')===m?'true':'false');});}var ugrik=gs[0].hasAttribute('data-href');if(!ugrik){var m0=d.getAttribute('data-mod')==='fold'?'fold':'viz';jel(m0);linkek(m0);}gs.forEach(function(b){b.addEventListener('click',function(){var m=b.getAttribute('data-set');try{localStorage.setItem('aihoy_mod',m);}catch(e){}if(ugrik){location.href=b.getAttribute('data-href');return;}d.setAttribute('data-mod',m);jel(m);linkek(m);try{if(window.gtag)gtag('event','mode_switch',{mode:m});}catch(e){}});});})();</script>
${b.mod ? `<script>try{localStorage.setItem('aihoy_mod','${b.mod === 'fold' ? 'fold' : 'viz'}')}catch(e){}</script>` : ''}
<main class="fo">
  <h1>${esc(sz.h1)}</h1>
  <p class="lead">${esc(sz.lead)}</p>
  <div class="fulek">${modFul('', sz.mind)}${modFul('viz', sz.viz)}${modFul('fold', sz.fold)}</div>
  ${urlap}
  ${talalatok}
  ${nokSor}
  ${tervHtml}
  <section class="cta-dob">
    <h2>${esc(sz.ctaH)}</h2>
    <p>${esc(sz.ctaP)}</p>
    <div class="cta-gombok">
      <a class="gomb" href="${PLAY_URL}&utm_source=web&utm_medium=kereso&utm_campaign=turak">${esc(sz.android)}</a>
      <a class="gomb masod" href="${esc(iosHref)}">${esc(sz.iphone)}</a>
    </div>
  </section>
</main>
<footer class="lab">
  <a href="${lang === 'hu' ? '/hu/' : '/'}">aihoy.app</a> ·
  <a href="${lang === 'hu' ? '/elveink' : '/principles'}">${lang === 'hu' ? 'Elveink' : 'Our principles'}</a> ·
  <a href="${lang === 'hu' ? '/hu/privacy' : '/privacy'}">${esc(sz.adatv)}</a> ·
  <a href="${lang === 'hu' ? '/hu/terms' : '/terms'}">${esc(sz.feltetelek)}</a> ·
  <a href="${lang === 'hu' ? '/hu/child-safety' : '/child-safety'}">${esc(sz.gyermek)}</a> ·
  <a href="${lang === 'hu' ? '/biztonsag' : '/safety'}">${esc(sz.biztonsag)}</a>
</footer>
<script>(function(){var h=document.querySelector('.fejlec'),g=h&&h.querySelector('.brand-logo');if(!g)return;var erinto=window.matchMedia&&matchMedia('(hover: none)').matches;g.addEventListener('click',function(e){if(erinto&&!h.classList.contains('nyitva')){e.preventDefault();e.stopPropagation();h.classList.add('nyitva');}});document.addEventListener('click',function(e){if(!g.contains(e.target))h.classList.remove('nyitva');});document.addEventListener('keydown',function(e){if(e.key==='Escape')h.classList.remove('nyitva');});window.addEventListener('scroll',function(){h.classList.remove('nyitva');},{passive:true});})();</script>
${lista.length ? `<span id="oszt-szo" class="sr" role="status"></span>${megosztScript(sz.masolva)}${SZIV_JS}` : ''}${lista.some((x) => Array.isArray(x.kepek)) ? LAP_SCRIPT : ''}
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // rövid cache: a szabad helyek változnak, de a Supabase-t se terheljük minden kattintásra
      'cache-control': 'public, max-age=120',
      'vary': 'Accept-Language', // 341: a túralinkek nyelve a böngészőtől is függ
    },
  });
}

const CSS = `
/* 274: egységes fejléc: minden oldalon ugyanaz a menü, a magasság, az aktív jelölés és a mód-kapcsoló */
html{--logo:url(/img/logo-fo-256.webp);--logo512:url(/img/logo-fo-512.webp);--nagylogo:url(/img/evszak-nyar-512.webp);--fej-bg:#0A1628;--fej-acc:#3BAE9F;--fej-acc-e:#147A71;--fej-h:#C9D5DE}
html[data-evszak="tavasz"]{--nagylogo:url(/img/evszak-tavasz-512.webp)}
html[data-evszak="nyar"]{--nagylogo:url(/img/evszak-nyar-512.webp)}
html[data-evszak="osz"]{--nagylogo:url(/img/evszak-osz-512.webp)}
html[data-evszak="tel"]{--nagylogo:url(/img/evszak-tel-512.webp)}
html[data-mod="fold"]{--logo:var(--nagylogo);--logo512:var(--nagylogo);--fej-bg:#12160D;--fej-acc:#B0C96C;--fej-acc-e:#5E7A2E;--fej-h:#D2D8C4}
.fejlec{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:18px;padding:10px 22px;margin:0;box-sizing:border-box;font-family:'Outfit',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;font-weight:400;line-height:1.4;letter-spacing:0;background:color-mix(in srgb,var(--fej-bg) 86%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,.07);transition:background-color .35s}
.fejlec .brand{display:flex;align-items:center;gap:13px;flex:none;font-family:'Archivo',system-ui,sans-serif;font-weight:800;font-size:23px;letter-spacing:-.02em;line-height:1.2;text-decoration:none;color:#fff;margin:0}
.fejlec .brand-logo{width:68px;height:68px;flex:none;border-radius:17px;background:var(--logo) center/cover;transform:rotate(-4deg);border:2px solid rgba(255,255,255,.9);box-shadow:0 8px 22px rgba(0,0,0,.45);margin:-5px 0 -25px;transition:transform .25s;cursor:zoom-in}
.fejlec .brand:hover .brand-logo{transform:rotate(0) scale(1.04)}
.fejlec .brand>span:last-child{position:relative;padding:3px 0 7px}
.fomenu{display:flex;align-items:center;gap:20px;margin:0 0 0 8px;padding:0;font-size:15px}
.fomenu a{position:relative;display:inline-block;padding:6px 0 8px;font-weight:400;text-decoration:none;color:var(--fej-h);white-space:nowrap;transition:color .2s}
.fomenu a:hover,.fomenu a.akt{color:#fff}
.fomenu a::after,.fejlec .brand>span:last-child::after{content:'';position:absolute;left:0;right:0;bottom:1px;height:2px;border-radius:2px;background:var(--fej-acc);opacity:0;transform:scaleX(.5);transition:opacity .2s,transform .2s}
.fomenu a:hover::after{opacity:.4;transform:none}
.fomenu a.akt::after,.fejlec .brand.akt>span:last-child::after{opacity:1;transform:none}
.fej-jobb{margin-left:auto;display:flex;align-items:center;gap:10px;flex:none}
.modkapcs{display:flex;align-items:stretch;height:44px;box-sizing:border-box;padding:3px;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.14);border-radius:999px}
.modkapcs button{display:flex;align-items:center;gap:6px;margin:0;border:0;background:transparent;color:var(--fej-h);font:inherit;font-size:14px;font-weight:600;line-height:1;padding:0 13px;border-radius:999px;cursor:pointer;transition:background-color .25s,color .25s}
.modkapcs button:hover{color:#fff}
.modkapcs button[aria-pressed="true"]{background:var(--fej-acc-e);color:#fff}
.modkapcs .ic{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.fejlec .nyelv{display:inline-flex;align-items:center;height:34px;box-sizing:border-box;font-size:13.5px;font-weight:700;line-height:1;text-decoration:none;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:0 11px;color:var(--fej-h)}
.fejlec .nyelv:hover{color:#fff}
@media (max-width:1020px){.fejlec{flex-wrap:wrap;row-gap:2px}.fomenu{order:3;width:100%;margin:0;gap:20px;font-size:14.5px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.fomenu::-webkit-scrollbar{display:none}}
@media (max-width:700px){.fejlec{padding:9px 14px;gap:10px}.fejlec .brand-logo{width:54px;height:54px;border-radius:14px;margin:-4px 0 -10px}.modkapcs{height:40px}.modkapcs button{padding:0 11px}.modkapcs button span{display:none}}
.logo-nagy{position:absolute;left:14px;top:calc(100% + 14px);width:300px;height:300px;border-radius:32px;background:#0A1628 var(--logo512) center/cover;border:3px solid #fff;box-shadow:0 30px 80px rgba(0,0,0,.6);opacity:0;visibility:hidden;transform:scale(.22) rotate(-4deg);transform-origin:40px -50px;transition:opacity .2s,transform .3s cubic-bezier(.2,.8,.2,1),visibility .3s;pointer-events:none;z-index:40}
@media (hover:hover){.fejlec:has(.brand-logo:hover) .logo-nagy{opacity:1;visibility:visible;transform:none}}
.fejlec.nyitva .logo-nagy{opacity:1;visibility:visible;transform:none;pointer-events:auto}
@media (max-width:700px){.logo-nagy{left:10px;width:min(280px,78vw);height:min(280px,78vw)}}
:root{--bg:#0A1628;--k:#13233A;--k2:#0E1C30;--acc:#3BAE9F;--acc-e:#147A71;--acc-h:#106B63;--tx:#EAF1F5;--h:#C9D5DE;--hh:#9BAFC0}
html[data-mod="fold"]{--bg:#12160D;--k:#1E2416;--k2:#181D11;--acc:#B0C96C;--acc-e:#5E7A2E;--acc-h:#4F6826;--tx:#F0F2E8;--h:#D2D8C4;--hh:#A3AC93}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--tx);font-family:'Outfit',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
  -webkit-font-smoothing:antialiased;line-height:1.55;min-height:100vh;position:relative;isolation:isolate}
body::before{content:'';position:absolute;left:0;right:0;top:0;height:340px;z-index:-1;
  background:linear-gradient(180deg,rgba(6,14,26,.55) 0%,rgba(6,14,26,.75) 55%,var(--bg) 100%),url('/img/hero-1280.webp') center 40%/cover no-repeat}
a{color:inherit}
html[data-mod="fold"] body::before{background:radial-gradient(ellipse at 85% 0%,rgba(176,201,108,.22),transparent 60%),linear-gradient(180deg,#1A2112 0%,#12160D 100%)}
.fo{max-width:1100px;margin:0 auto;padding:10px 20px 40px}
h1{font-family:'Archivo',system-ui,sans-serif;font-size:clamp(30px,5vw,44px);line-height:1.1;color:#fff;letter-spacing:-.01em}
.lead{color:var(--h);font-size:16.5px;max-width:640px;margin:10px 0 22px}
h2{font-family:'Archivo',system-ui,sans-serif;font-size:24px;color:#fff;margin-bottom:6px}
.halk{color:var(--hh);font-size:14.5px}
.nok-sor{display:flex;align-items:center;gap:10px;margin:18px 0 0;padding:12px 16px;border:1px solid rgba(234,241,245,.16);border-radius:14px;color:var(--hh);font-size:14.5px}
.nok-sor .ic{width:18px;height:18px;flex:none;color:#E58FB6}
.fulek{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
.ful{padding:8px 16px;border-radius:999px;border:1px solid rgba(234,241,245,.22);text-decoration:none;font-size:14.5px;color:var(--h);background:color-mix(in srgb,var(--k2) 60%,transparent)}
.ful.on{background:var(--acc-e);border-color:var(--acc-e);color:#fff;font-weight:600}
.urlap{background:var(--k);border:1px solid rgba(234,241,245,.09);border-radius:18px;padding:14px;margin-bottom:22px;box-shadow:0 14px 40px rgba(0,0,0,.3)}
.sor1{display:grid;grid-template-columns:1fr 150px 150px auto;gap:10px;align-items:end}
.sor2{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:12px}
.sor3{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:12px}
.mezo{min-width:0;display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--hh);position:relative}
.mezo.nagy{flex-direction:row;align-items:center;gap:8px;background:var(--k2);border:1px solid rgba(234,241,245,.12);border-radius:12px;padding:0 12px;color:var(--acc)}
.mezo.nagy input{border:0;background:transparent;padding:12px 0}
.mezo input,.mezo select{width:100%;background:var(--k2);border:1px solid rgba(234,241,245,.12);border-radius:10px;color:var(--tx);
  font:inherit;font-size:15px;padding:10px 11px;color-scheme:dark}
.mezo input:focus,.mezo select:focus{outline:2px solid var(--acc);outline-offset:1px}
.cimke{padding-left:2px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.ic{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none}
.gomb{display:inline-flex;align-items:center;justify-content:center;padding:12px 22px;border-radius:999px;background:var(--acc-e);color:#fff;
  border:0;font:inherit;font-weight:600;font-size:15.5px;text-decoration:none;cursor:pointer;white-space:nowrap}
.gomb:hover{background:var(--acc-h)}
.gomb.masod{background:transparent;border:1px solid rgba(234,241,245,.3);color:var(--tx)}
.gomb.masod:hover{background:rgba(234,241,245,.08)}
.tobb{margin-top:10px}
.tobb summary{cursor:pointer;color:var(--acc);font-size:14.5px;font-weight:500;list-style:none}
.tobb summary::-webkit-details-marker{display:none}
.tobb summary::before{content:'+ '}
.tobb[open] summary::before{content:'– '}
.chk{display:flex;align-items:center;gap:8px;font-size:14.5px;color:var(--h);cursor:pointer}
.chk input{width:18px;height:18px;accent-color:var(--acc-e)}
.torol{display:inline-block;margin-top:10px;font-size:13.5px;color:var(--hh)}
.db{color:var(--hh);font-size:14px;margin-bottom:10px}
.racs{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:16px}
.tk{display:flex;flex-direction:column;background:var(--k);border:1px solid rgba(234,241,245,.09);border-radius:18px;overflow:hidden;
  text-decoration:none;transition:transform .15s,border-color .15s}
.tk:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--acc) 50%,transparent)}
.tk{position:relative}
.tk-nyit{color:inherit;text-decoration:none}
.tk-nyit::after{content:'';position:absolute;inset:0;z-index:1;border-radius:18px}
.tk-nyit:focus-visible{outline:none}.tk:focus-within{border-color:var(--acc)}
.tk-terkep{position:relative;z-index:2;color:inherit;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px}
.tk-terkep:hover{color:var(--acc)}
.tk-land:hover{border-color:rgba(176,201,108,.55)}
.tk-kep{position:relative;aspect-ratio:16/9;background:var(--k2)}
.tk-kep img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
/* 341: lapozható képek — a kártyát lefedő link (z-index 1) fölött, a jelek és gombok (3) alatt */
.tk-lap{position:absolute;inset:0;z-index:2;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.tk-lap::-webkit-scrollbar{display:none}
.tk-lap a{position:relative;flex:0 0 100%;scroll-snap-align:start;scroll-snap-stop:always;display:block;-webkit-tap-highlight-color:transparent}
.tk-db{position:absolute;right:10px;bottom:10px;z-index:3;padding:3px 10px;border-radius:999px;background:rgba(10,22,40,.8);color:#fff;font-size:12px;font-weight:600;line-height:1.4;font-variant-numeric:tabular-nums;pointer-events:none}
.tk-ny{position:absolute;top:50%;z-index:3;width:38px;height:38px;margin-top:-19px;padding:0;border:1px solid rgba(234,241,245,.28);border-radius:50%;background:rgba(10,22,40,.78);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:0;transition:opacity .2s}
.tk-ny svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.tk-ny.el{left:10px}.tk-ny.kov{right:10px}.tk-ny[hidden]{display:none}
.tk:hover .tk-ny:not(:disabled),.tk-ny:focus-visible{opacity:1}
.tk-nokep{width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--acc);
  background:radial-gradient(circle at 30% 30%,#173a4f,var(--k2))}
.tk-land .tk-nokep{color:#B0C96C;background:radial-gradient(circle at 30% 30%,#2c3a1e,#121a0e)}
.tk-nokep .ic{width:40px;height:40px}
.tk-mod{position:absolute;z-index:3;pointer-events:none;left:10px;top:10px;background:rgba(10,22,40,.8);border:1px solid rgba(234,241,245,.2);border-radius:999px;
  padding:3px 10px;font-size:12px;color:var(--tx);backdrop-filter:blur(4px)}
.tk-land .tk-mod{background:rgba(24,32,14,.85)}
/* 321: megosztás a kártyán — a teljes kártyát lefedő link (.tk-nyit::after, z-index 1) fölött */
.tk-oszt{position:absolute;right:8px;top:8px;z-index:3;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;padding:0;
  border:1px solid rgba(234,241,245,.28);background:rgba(10,22,40,.82);color:#fff;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .2s,border-color .2s}
.tk-oszt[hidden]{display:none}
.tk-oszt .ic{width:20px;height:20px}
.tk-oszt:hover,.tk-oszt.kesz{background:var(--acc-e);border-color:var(--acc-e)}
.tk-oszt:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.tk-land .tk-oszt{background:rgba(24,32,14,.86)}
.tk-land .tk-oszt:hover,.tk-land .tk-oszt.kesz{background:#56691F;border-color:#56691F}
.tk-buborek{position:absolute;right:0;top:calc(100% + 6px);padding:6px 11px;border-radius:9px;background:#EAF1F5;color:#0A1628;font-size:13px;font-weight:600;
  line-height:1.2;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s}
.tk-oszt.kesz .tk-buborek{opacity:1}
/* 355: szív a kép bal alsó sarkában */
.tk-sziv{position:absolute;left:8px;bottom:8px;z-index:3;min-width:44px;height:44px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:7px;padding:0 11px;
  border:1px solid rgba(234,241,245,.28);background:rgba(10,22,40,.82);color:#fff;font:inherit;font-size:14px;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .2s,border-color .2s}
.tk-sziv .ic{width:20px;height:20px}
.tk-sziv:hover,.tk-sziv[aria-pressed="true"]{border-color:rgba(255,122,142,.75)}
.tk-sziv:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.tk-land .tk-sziv{background:rgba(24,32,14,.86)}${SZIV_CSS}
.tk-mod{max-width:calc(100% - 72px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tk-test{padding:14px 16px 16px;display:flex;flex-direction:column;gap:6px;flex:1}
.tk-test h3{font-family:'Archivo',system-ui,sans-serif;font-size:19px;line-height:1.25;color:#fff;margin-bottom:4px}
.tk-sor{display:flex;gap:9px;align-items:flex-start;font-size:14px;color:var(--h)}
.tk-sor .ic{color:var(--acc);width:16px;height:16px;margin-top:3px}
.tk-land .tk-sor .ic{color:#B0C96C}
.tk-ar{margin-top:auto;padding-top:8px;font-family:'Archivo',system-ui,sans-serif;font-size:20px;color:var(--acc);font-weight:700}
.tk-land .tk-ar{color:#B0C96C}
.tk-ar small{display:block;font-family:'Outfit',sans-serif;font-size:12.5px;color:var(--hh);font-weight:400}
.tk-jelek{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.tk-jelek span{border:1px solid rgba(234,241,245,.18);border-radius:999px;padding:2px 9px;font-size:12px;color:var(--h)}
.tk-jelek .tk-kozos{border-color:rgba(155,89,182,.75);background:rgba(155,89,182,.18);color:#DCC0F0;font-weight:600;display:inline-flex;align-items:center;gap:5px}
.tk-jelek .tk-elo{border-color:rgba(59,174,159,.75);background:rgba(59,174,159,.18);color:#9FE3D8;font-weight:600;display:inline-flex;align-items:center;gap:5px}
.tk-jelek .tk-kozos .ic,.tk-jelek .tk-elo .ic{width:13px;height:13px}
.ures{background:var(--k);border:1px dashed rgba(234,241,245,.2);border-radius:18px;padding:32px 20px;text-align:center;color:var(--h)}
.ures .ic{width:34px;height:34px;color:var(--acc);margin-bottom:8px}
.ures p+p{margin-top:6px;color:var(--hh);font-size:14.5px}
.lapozo{display:flex;justify-content:space-between;align-items:center;margin-top:18px;color:var(--hh);font-size:14.5px}
.lapozo a{color:var(--acc);text-decoration:none}
.tervek{margin-top:42px}
.terv-lista{list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin:16px 0}
.terv-lista li{background:var(--k);border:1px solid rgba(234,241,245,.09);border-radius:14px;padding:12px 14px}
.terv-fej{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}
.terv-fej strong{color:#fff;font-size:16px}
.terv-fej span{color:var(--hh);font-size:14px}
.terv-fej em{font-style:normal;margin-left:auto;color:var(--acc);font-weight:600;font-size:14px}
.terv-tev{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.terv-tev span{font-size:12px;color:var(--h);border:1px solid rgba(234,241,245,.15);border-radius:999px;padding:2px 9px}
.tipp{color:var(--h);font-size:14.5px;border-left:3px solid var(--acc-e);padding-left:12px}
.cta-dob{margin-top:42px;background:linear-gradient(135deg,var(--k),var(--k2));border:1px solid color-mix(in srgb,var(--acc) 30%,transparent);border-radius:20px;padding:26px 22px;text-align:center}
.cta-dob p{color:var(--h);max-width:560px;margin:6px auto 18px}
.cta-gombok{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.lab{text-align:center;color:#6B8196;font-size:13px;padding:10px 20px 40px}
.lab a{color:var(--hh);text-decoration:none}
.lab a:hover{color:var(--tx)}
:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
@media (max-width:760px){
  .sor1{grid-template-columns:1fr 1fr}
  .sor1 .mezo.nagy{grid-column:1/-1}
  .sor1 .gomb{grid-column:1/-1}
  .sor2{grid-template-columns:1fr 1fr}
  .fej{padding:12px 16px;row-gap:8px}
  .fej nav{order:3;width:100%;gap:16px;font-size:14px;overflow-x:auto;scrollbar-width:none;padding-bottom:3px}
  .fej nav::-webkit-scrollbar{display:none}
}
`;
