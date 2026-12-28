// functions/w/[token].js  →  aihoy.app/w/<token>
//
// Az utazási ablak CSAK tokennel érhető el. A tokent kizárólag a létrehozó
// tudja legenerálni (create_window_share_token), és bármikor visszavonhatja.
//
// FIGYELEM, hogy ne legyen félreértés: ez azt garantálja, hogy a linket csak a
// létrehozó tudja LÉTREHOZNI. A továbbküldését nem akadályozza meg semmi —
// épp ezért nem megy ki profilkép, koordináta, hangulat és korpreferencia.
//
// KIVÉTEL (2026-08-18, 30_travel_window_photo.sql): a létrehozó opcionálisan
// feltölthet egy KÜLÖN, csak erre az ablakra szánt képet (photo_url) — az
// NEM a profilkép, tudatos, ablakonkénti döntés, és MEGJELENIK a linken, ha
// van. Ha nincs feltöltve, a viselkedés változatlan (nincs kép).
//
// TÖBB KÉP (2026-11-29, 105_ablak_kepek.sql): az RPC `photo_urls`-t is ad
// (legfeljebb 5, a létrehozó SAJÁT ablak-képtárából — a szerver ellenőrzi);
// az első a borító (= photo_url, ez megy og:image-nek). 1 képnél a régi nagy
// kép, 2–5 képnél oldalra húzható galéria — JavaScript NÉLKÜL (CSS
// scroll-snap), a következő kép kicsit belóg, hogy látsszon: van még.
// A régi RPC-re (photo_urls nélkül) is működik: akkor a photo_url az egyetlen kép.
//
// NYELV (2026-08-18): az oldal a LÁTOGATÓ böngészőnyelvén jelenik meg
// (Accept-Language → pickLang), nem a létrehozóén. A felhasználó saját
// szövege (úti cél, leírás) természetesen marad úgy, ahogy beírták.
// Részletes indoklás: _shared.js fejléc.

import {
  callRpc, esc, clip, fmtDate, renderPage, renderGone, PLAY_URL, storeButtons,
  pickLang, t, activityLabel, icon, plainLabel, fmtHonap, renderAppban } from '../_shared.js';

const TOKEN_RE = /^[0-9a-f]{8,64}$/i;

// A képek CSAK a projekt nyilvános ablak-képtárából jöhetnek (a szerver is
// ezt kényszeríti ki — itt egy második, olcsó zár, hogy a src-be soha ne
// kerüljön más).
const PHOTO_PREFIX =
  'https://seufpmzohygxjycpplli.supabase.co/storage/v1/object/public/window_photos/';
const MAX_PHOTOS = 5;

// 199 (2026-12-03): ÁRUHÁZ-LINK ESZKÖZ SZERINT + „koppints újra” megjegyzés.
// iPhone-on eddig is a Play-re vitt a gomb. Amíg az app nincs kint az App Store-ban, iPhone-on a
// főoldal iOS-várólistájára visz; ha kint van, ide jön az App Store-link (és minden iPhone-os
// látogató oda megy):
const APP_STORE_URL = 'https://apps.apple.com/app/id6840762280'; // 2026-12-10: kint van
// Telepítés után a link NEM viszi tovább magát az appba (nincs „deferred deep link”) — ezért
// megkérjük a látogatót, hogy telepítés után koppintson újra a linkre: az app (199-es kör óta)
// egyből ezt az ablakot nyitja meg.
const UJRA = {
  hu: 'Telepítés után koppints újra erre a linkre: az app egyből ezt az ablakot nyitja meg.',
  en: 'After installing, tap this link again: the app opens this window right away.',
  de: 'Tippe nach der Installation noch einmal auf diesen Link: die App öffnet direkt dieses Fenster.',
  it: "Dopo l'installazione tocca di nuovo questo link: l'app apre subito questa finestra.",
  el: 'Μετά την εγκατάσταση πάτησε ξανά αυτόν τον σύνδεσμο: η εφαρμογή ανοίγει κατευθείαν αυτό το παράθυρο.',
  hr: 'Nakon instalacije ponovno dodirni ovaj link: aplikacija odmah otvara ovaj prozor.',
  pl: 'Po instalacji dotknij ponownie tego linku: aplikacja od razu otworzy to okno.',
};
const IOS_VAR = {
  hu: 'iPhone-od van? Iratkozz fel: szólok, amint kész',
  en: "On iPhone? Sign up: I'll let you know when it's ready",
  de: 'iPhone? Trag dich ein: ich sage Bescheid, sobald es so weit ist',
  it: 'Hai un iPhone? Iscriviti: ti avviso appena è pronta',
  el: 'Έχεις iPhone; Γράψου: θα σε ειδοποιήσω μόλις είναι έτοιμο',
  hr: 'Imaš iPhone? Prijavi se: javit ću ti čim bude spremno',
  pl: 'Masz iPhone’a? Zapisz się: dam znać, gdy będzie gotowe',
};
const szoveg = (tabla, lang) => tabla[lang] || tabla.en;

function iPhone(request) {
  const ua = request.headers.get('user-agent') || '';
  return /iPhone|iPad|iPod/i.test(ua);
}

/** A gomb: { href, felirat, ujra } — Android / gép: Play; iPhone: App Store vagy a várólista. */
function aruhazGomb(request, lang) {
  if (iPhone(request)) {
    if (APP_STORE_URL) {
      return { href: APP_STORE_URL, felirat: t(lang, 'windowCta'), ujra: true };
    }
    const fo = lang === 'hu' ? 'https://aihoy.app/hu/' : 'https://aihoy.app/';
    return { href: `${fo}#ios-box-1`, felirat: szoveg(IOS_VAR, lang), ujra: false };
  }
  return { href: PLAY_URL, felirat: t(lang, 'windowCta'), ujra: true };
}

// Fényképező ikon a darabszám-jelvényhez (a _shared.js ikonjaival azonos stílus).
const CAMERA_ICON =
  '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/>' +
  '<circle cx="12" cy="13" r="3"/></svg>';

// A galéria saját stílusa — itt, nem a _shared.js-ben, hogy a változás
// egyetlen fájl maradjon. (A <style> a <body>-ban is érvényes.)
const GALLERY_CSS = `<style>
  .gal-wrap{position:relative;background:#0E1C30}
  .gal{
    display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
    scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;
    scrollbar-width:thin;scrollbar-color:rgba(234,241,245,.25) transparent;
  }
  .gal img{
    flex:0 0 88%;width:88%;aspect-ratio:4/3;object-fit:cover;display:block;
    scroll-snap-align:start;background:#0E1C30;
  }
  .gal img:last-child{scroll-snap-align:end}
  .gal-n{
    position:absolute;top:10px;right:10px;pointer-events:none;
    display:flex;align-items:center;gap:6px;
    background:rgba(6,14,26,.72);color:#fff;border-radius:999px;
    padding:4px 10px;font-size:12.5px;font-weight:600;
  }
  .gal-n .ic{width:14px;height:14px}
</style>`;

/** A megjelenítendő képek: photo_urls (sorrendben), különben a photo_url. */
function windowPhotos(w) {
  const list = Array.isArray(w.photo_urls) && w.photo_urls.length > 0
    ? w.photo_urls
    : (w.photo_url ? [w.photo_url] : []);
  const out = [];
  for (const u of list) {
    const s = String(u || '').trim();
    if (s.startsWith(PHOTO_PREFIX) && !out.includes(s)) out.push(s);
    if (out.length >= MAX_PHOTOS) break;
  }
  return out;
}

/** 0 kép → semmi · 1 → a régi nagy kép · 2–5 → húzható galéria + darabszám. */
function photoBlock(photos) {
  if (photos.length === 0) return '';
  if (photos.length === 1) {
    return `<img class="hero" src="${esc(photos[0])}" alt="" loading="lazy">`;
  }
  const imgs = photos
    .map((u, i) =>
      `<img src="${esc(u)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`)
    .join('');
  return `${GALLERY_CSS}
      <div class="gal-wrap">
        <div class="gal">${imgs}</div>
        <span class="gal-n">${CAMERA_ICON}${photos.length}</span>
      </div>`;
}

export async function onRequestGet({ params, env, request }) {
  const lang = pickLang(request);
  const token = String(params.token || '');

  if (!TOKEN_RE.test(token)) return renderGone('window', lang, request);

  let w;
  try {
    w = await callRpc(env, 'get_public_window', { p_token: token });
  } catch (e) {
    console.error('[window]', e.message);
    return renderGone('window', lang, request);
  }

  // Üres = nincs ilyen token, visszavonták, kikapcsolták, vagy lejárt.
  // Szándékosan nem különböztetjük meg — kívülről mindegy.
  if (!w) return renderGone('window', lang, request);

  // 330 (145): érzékeny ablak — a gazdája által választott fokozat. 1: csak az app; 2: úti cél + hónap (név, kép, leírás a
  // szervertől sem jön); 3: a rendes oldal a kijelölt képekkel. Az oldal egyiknél sem írja ki, hogy ez érzékeny ablak.
  if (w.web_szint === 1) return renderAppban(lang);

  const from = fmtDate(w.date_from);
  const to = fmtDate(w.date_to);
  const range = w.web_szint === 2
    ? fmtHonap(lang, w.web_honap, w.web_honap_ig)
    : from && to ? (from === to ? from : `${from} – ${to}`) : from || to;

  // Elsődlegesen a felhasználónév (display_name), ha a user beállított ilyet.
  // A first_name fallback KELL: a 25-ös migráció előtti RPC csak azt adta
  // vissza, és a userek kétharmadának nincs felhasználóneve (2026-08: 16/46) —
  // az ő esetükben a display_name maga is a keresztnevet hozza a szerverről.
  const displayName = w.display_name || w.first_name || '';
  const who = displayName
    ? t(lang, 'windowWho', { name: displayName })
    : t(lang, 'windowWhoFallback');

  const rows = [];
  if (w.destination) rows.push(['pin', clip(w.destination, 90)]);
  if (range) rows.push(['calendar', range]);
  if (Array.isArray(w.languages) && w.languages.length > 0) {
    rows.push(['languages', w.languages.join(', ')]);
  }

  const acts = Array.isArray(w.activities)
    ? w.activities.map((a) => plainLabel(activityLabel(lang, a)))
    : [];

  const photos = windowPhotos(w);
  const gomb = aruhazGomb(request, lang); // 199

  const inner = `
    <div class="card">
      ${photoBlock(photos)}
      <div class="body">
        <h1>${esc(who)}</h1>
        <div class="sub">${esc(t(lang, 'windowSub'))}</div>
        <div class="rows">
          ${rows
            .map(
              ([ico, val]) =>
                `<div class="row"><span class="ico">${icon(ico)}</span><span class="val">${esc(val)}</span></div>`
            )
            .join('')}
        </div>
        ${w.description ? `<div class="desc">${esc(w.description)}</div>` : ''}
        ${
          acts.length
            ? `<div class="tags">${acts.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>`
            : ''
        }
        ${storeButtons(t(lang, 'windowCta'))}
        <div class="cta-note">${esc(t(lang, 'windowCtaNote'))}</div>
        ${gomb.ujra ? `<div class="cta-note">${esc(szoveg(UJRA, lang))}</div>` : ''}
      </div>
    </div>`;

  const ogDesc = [w.destination ? clip(w.destination, 45) : '', range]
    .filter(Boolean)
    .join(' · ');

  return renderPage({
    lang,
    title: `${who} | Aihoy!`,
    ogTitle: w.destination ? `${who}: ${clip(w.destination, 45)}` : who,
    ogDesc: ogDesc || t(lang, 'windowOgFallback'),
    // Ha a létrehozó feltöltött egy ablak-képet (photo_url), AZ megy ki
    // social-előnézetnek is — ha nincs, marad az arculati kép (a shell()
    // esik vissza rá a _shared.js-ben).
    // 105: a borító (photos[0] = photo_url) — több kép esetén is csak ez.
    ogImage: photos[0] || null,
    ogUrl: `https://aihoy.app/w/${token}`,
    ut: `/w/${token}`, // 341: nyelvválasztó a fejlécben
    // A megosztott ablak ne kerüljön keresőbe: a link címzetteknek szól.
    noindex: true,
    inner,
  });
}
