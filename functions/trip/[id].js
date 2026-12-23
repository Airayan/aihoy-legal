// functions/trip/[id].js  →  aihoy.app/trip/<uuid>
//
// A túra NYERS id-vel érhető el, token nélkül: a túra hirdetés, és tudatos
// döntés, hogy nem csak a szervező oszthatja tovább. (2026-08-04)
//
// NYELV (2026-08-18): az oldal a LÁTOGATÓ böngészőnyelvén jelenik meg
// (Accept-Language → pickLang). A szervező saját szövege (cím, leírás,
// találkozási pont) marad úgy, ahogy beírták. Lásd _shared.js fejléc.

import {
  callRpc, esc, clip, fmtDateTime, renderPage, renderGone, storeButtons,
  pickLang, t, modeLabel, icon, plainLabel, isLandMode, fmtDate, mapUrl, leirasHtml, megosztScript, turaRajz,
} from '../_shared.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 321: a megosztás-sor stílusa — itt, nem a _shared.js-ben, hogy az utazási ablak oldala ne változzon
const OSZT_CSS = `
.oszt{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 18px}
.oszt button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(234,241,245,.28);
  background:rgba(234,241,245,.06);color:#EAF1F5;font:inherit;font-size:15px;font-weight:600;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .2s,border-color .2s}
.oszt button:hover{background:rgba(234,241,245,.12)}
.oszt button:focus-visible{outline:2px solid #3BAE9F;outline-offset:2px}
.oszt button .ic{width:18px;height:18px;color:#3BAE9F}
.oszt button.kesz{border-color:#3BAE9F;background:rgba(59,174,159,.18)}
.oszt [hidden]{display:none}
.oszt-szo{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}`;

export async function onRequestGet({ params, env, request }) {
  const lang = pickLang(request);
  const id = String(params.id || '');

  // Formai szűrés MÉG a DB előtt: értelmetlen kérésekkel ne terheljük.
  if (!UUID_RE.test(id)) return renderGone('trip', lang, request);

  let tr;
  try {
    tr = await callRpc(env, 'get_public_trip', { p_trip_id: id });
  } catch (e) {
    // Ne bukjon némán, de a felhasználó se lásson technikai részletet.
    console.error('[trip]', e.message);
    return renderGone('trip', lang, request);
  }

  // Üres válasz = nincs ilyen túra, VAGY lejárt (end_date + 12 óra).
  if (!tr) return renderGone('trip', lang, request);

  // 241: rugalmas időpontnál a teljes ablak + a túra hossza (nem csak a legkorábbi indulás)
  const flex = tr.rugalmas_napok && tr.end_date;
  const when = flex
    ? `${fmtDate(tr.start_date)} – ${fmtDate(tr.end_date)} · ${t(lang, 'tripFlexDays', { days: tr.rugalmas_napok })}`
    : fmtDateTime(tr.start_date);
  const place = tr.port_name || tr.destination || '';
  const mode = modeLabel(lang, tr.trip_mode);

  // Ha a cím maga a módozat (gyakori: "Vitorlás bérlés kapitánnyal"), az alcím
  // csak megismételné. Egyszer kiírni elég.
  const showMode = mode && mode.trim() !== String(tr.title || '').trim();

  // ── ELINDULT-E MÁR? ──────────────────────────────────────────────────────
  // A link end_date + 12 óráig él, de többnapos túránál keletkezik egy ablak,
  // amikor a hajó már kint van a vízen, a linket viszont még osztogatják.
  // Ott a "4 szabad hely" + foglalásra hívó gomb hazugság lenne.
  //
  // A képlet SZÁNDÉKOSAN azonos a trip_details_sheet.dart:1320 sorával:
  //     trip.startTime.toUtc().isBefore(DateTime.now().toUtc())
  // Az időzóna-pontatlanságot (a start_date a helyszín faliórája UTC-nek
  // álcázva) NEM javítjuk ki itt: ha a weboldal más eredményre jutna, mint az
  // app, az rosszabb lenne, mint maga a pontatlanság.
  // 241: rugalmas időpontnál a start_date csak a legkorábbi indulás — ott nem „elindult”
  const started = tr.start_date && !flex
    ? Date.parse(tr.start_date) < Date.now()
    : false;

  // ── Ár ───────────────────────────────────────────────────────────────────
  // A price a TELJES hajó ára, a price_per_person ebből számolt becslés teli
  // hajóra. Ezt őszintén ki kell írni, különben a "75 €/fő" garantált árnak
  // látszik, pedig nem az.
  // SÁVOS ÁRAZÁSNÁL (is_tiered) a nyers `price` csak a LEGELSŐ sáv ára —
  // „a hajó díja"-ként kiírva félrevezető lenne. Ilyenkor a kiemelt szám a
  // legolcsóbb ár/fő „-tól" jelöléssel, alatta a magyarázat, hogy a hajó
  // díja a létszámtól függ. (2026-08-18, 35_public_trip_price_tiers.sql)
  const sign = tr.currency === 'EUR' ? '€' : tr.currency || '';

  // ── SZÁRAZFÖLDI TÚRA (TerrAihoy!, 163 — 2026-11-16) ───────────────────────
  // Az ár egysége (trips.ar_egyseg) nincs a get_public_trip kimenetében, de a
  // 93-as migráció óta a price_per_person egyértelműen elárulja:
  //   · NULL                → járművenkénti ár (a szerver ilyenkor szándékosan NULL-t ad)
  //   · == az ár (kerekítve) → fejenkénti ár (a szerver magát az árat adja vissza)
  //   · más                 → az egész csoportra szól; a /fő érték becslés teljes létszámra
  // (Egyetlen egybeesés: csoportos ár, amit egyetlen fizető visel — ott a „/ fő” is igaz.)
  const land = isLandMode(tr.trip_mode);
  const egeszAr = Math.round(tr.price || 0);
  // 164: a 98-as migráció óta a szerver ki is adja az egységet (tr.ar_egyseg) — ha megvan, az dönt;
  // a fenti következtetés csak akkor fut, ha a régi kimenetet kapjuk (a két sorrend bármelyike jó).
  const EGYSEG = { jarmu: 'tripPerVehicle', fo: 'tripPerPersonUnit', osszes: 'tripPerGroup' };
  const landUnit = !land || !(tr.price > 0)
    ? ''
    : EGYSEG[tr.ar_egyseg]
      ? EGYSEG[tr.ar_egyseg]
      : tr.price_per_person == null
        ? 'tripPerVehicle'
        : Number(tr.price_per_person) === egeszAr
          ? 'tripPerPersonUnit'
          : 'tripPerGroup';

  let priceHtml = '';
  if (tr.is_tiered && tr.price_per_person) {
    priceHtml = `
      <div class="price">
        <div class="big">${esc(t(lang, 'tripFromPerPerson', { price: tr.price_per_person, sign }))}</div>
        <div class="note">${esc(t(lang, land ? 'tripTieredNoteLand' : 'tripTieredNote'))}</div>
      </div>`;
  } else if (landUnit) {
    // Szárazföldön nincs „/ hajó”: fő, jármű vagy csoport.
    priceHtml = `
      <div class="price">
        <div class="big">${esc(egeszAr)} ${esc(sign)} ${esc(t(lang, landUnit))}</div>
        ${
          landUnit === 'tripPerGroup'
            ? `<div class="note">${esc(t(lang, 'tripPerPersonNoteLand', { price: tr.price_per_person, sign }))}</div>`
            : ''
        }
      </div>`;
  } else if (!tr.is_tiered && tr.price != null && Number(tr.price) <= 0) {
    // 221: 0 €-s túra — csak útitársat keres, mindenki a saját költségeit fizeti
    priceHtml = `
      <div class="price">
        <div class="big">${esc(t(lang, 'tripOwnCost'))}</div>
        <div class="note">${esc(t(lang, 'tripOwnCostNote'))}</div>
      </div>`;
  } else if (tr.price > 0) {
    priceHtml = `
      <div class="price">
        <div class="big">${esc(Math.round(tr.price))} ${esc(sign)} ${esc(t(lang, 'tripPerBoat'))}</div>
        ${
          tr.price_per_person
            ? `<div class="note">${esc(t(lang, 'tripPerPersonNote', { price: tr.price_per_person, sign }))}</div>`
            : ''
        }
      </div>`;
  }

  // ── Tényszerű jelzések ───────────────────────────────────────────────────
  // Ezek TÁJÉKOZTATNAK, nem szűrnek. A weboldal soha nem mond nemet: aki nem
  // illik bele, azt majd az app szűri — itt csak lássa előre, mire számítson.
  const tags = [];
  // A módozat NEM kerül a címkék közé: már ott van alcímként, közvetlenül a
  // cím alatt. Kétszer kiírva zajjá válik a többi, valóban új információt
  // hordozó jelzés (nemdohányzó, gyerekbarát, nyelvek) mellett.
  if (tr.smoking_policy === 'no') tags.push(t(lang, 'tagNoSmoking'));
  if (Array.isArray(tr.child_age_groups) && tr.child_age_groups.length > 0) {
    tags.push(t(lang, 'tagChildFriendly'));
  }
  if (tr.license_required) tags.push(t(lang, 'tagLicense'));
  // A címke-szövegek vezető emojiját a megjelenítés veszi le (plainLabel);
  // a nyelvek címkéje vonalas ikont kap. (2026-09-17, új arculat)
  if (tr.gender_preference === 'women_only') tags.push(t(lang, 'tagWomenOnly'));
  if (Array.isArray(tr.languages) && tr.languages.length > 0) {
    tags.push({ ico: 'languages', text: tr.languages.join(', ') });
  }

  // A sor értéke sima szöveg (esc-en megy át), vagy { html } — csak az itt összerakott, már
  // escape-elt jelöléshez (241: térképlink).
  const rows = [];
  // 252 (128): közös foglalás — a feltöltő nem tartja a programot, ő is foglalja (a crew_finding mód mindig ilyen)
  if (tr.kozos_foglalas) {
    rows.push(['handshake', { html: `<strong style="color:#CDA6E8">${esc(t(lang, 'tripKozos'))}</strong>: ${esc(t(lang, 'tripKozosNote'))}` }]);
  }
  if (when) rows.push(['calendar', when]);
  // 241: indulás → cél, a cél neve térképlink. A cél a túra célpontja (destination), nem az indulás.
  const cel = String(tr.destination || '').trim();
  const ind = String(tr.indulas_nev || '').trim();
  const celLink = cel
    ? `<a class="map" href="${esc(mapUrl(cel))}" target="_blank" rel="noopener" title="${esc(t(lang, 'tripOnMap'))}">${esc(clip(cel, 80))}</a>`
    : '';
  if (cel && ind && ind.toLowerCase() !== cel.toLowerCase()) {
    rows.push(['route', { html: `${esc(clip(ind, 80))} → ${celLink}` }]);
  } else if (ind) {
    // 164 (98): közös indulás — ha a túra nem a kezdőpontból indul (pl. „Szeged, Mars tér”)
    rows.push(['route', `${t(lang, 'tripRouteDeparture')}: ${clip(ind, 80)}`]);
  }
  if (cel && !ind) rows.push(['pin', { html: celLink }]);
  // A port_name (találkozási pont) szabad szöveg, néha nagyon hosszú — rövidítjük, a teljes
  // szöveg úgyis ott van a leírásban. Ha ugyanaz, mint a cél vagy az indulás, nem ismételjük.
  const pont = String(tr.port_name || '').trim();
  if (pont && ![cel, ind].some((x) => x && x.toLowerCase() === pont.toLowerCase())) {
    rows.push(['compass', clip(pont, 90)]);
  } else if (!pont && !cel && place) {
    rows.push(['compass', clip(place, 90)]);
  }
  // 164 (98): végpont — ha a túra máshol ér véget
  if (tr.vegpont_nev) {
    rows.push(['flag', `${t(lang, 'tripEndPoint')}: ${clip(tr.vegpont_nev, 80)}`]);
  }
  if (started) {
    // Elindult túránál a szabad helyek száma félrevezető: az app amúgy sem
    // enged rá foglalni (blocked = isPast || isFull).
    rows.push(['flag', t(lang, 'tripStarted')]);
  } else if (typeof tr.free_seats === 'number') {
    // 241: már menők = létszám − szabad hely (elfogadott foglalások + külsősök + a szervező és a
    // vele utazók). Ha 0, nem írunk számot: marad a „N szabad hely a M főből”.
    const megy = typeof tr.capacity === 'number' ? Math.max(tr.capacity - tr.free_seats, 0) : 0;
    rows.push([
      'users',
      tr.free_seats > 0
        ? megy > 0
          ? t(lang, 'tripGoingFree', { going: megy, free: tr.free_seats })
          : t(lang, 'tripFreeSeats', { free: tr.free_seats, cap: tr.capacity ?? '?' })
        : t(lang, 'tripFull'),
    ]);
  }
  // 164 (98): jármű-keret és minimumlétszám („legfeljebb 4 jármű · indul 2 főtől”)
  const keret = [
    tr.jarmu_max ? t(lang, 'tripMaxVehicles', { count: tr.jarmu_max }) : '',
    tr.min_letszam ? t(lang, 'tripStartsFrom', { count: tr.min_letszam }) : '',
  ].filter(Boolean).join(' · ');
  if (keret) rows.push([tr.jarmu_max ? 'car' : 'users', keret]);
  // Cégnév a szervező FÖLÖTT: a cég az entitás, a személy a kapcsolattartó.
  // Magánszemélynél az RPC NULL-t ad (25_public_sharing_names.sql), így a sor
  // magától kimarad — nem kell külön ág.
  if (tr.company_name) rows.push(['building', clip(tr.company_name, 60)]);
  if (tr.organizer_name) {
    rows.push(['user', t(lang, tr.kozos_foglalas ? 'tripInitiator' : 'tripOrganizer', { name: tr.organizer_name })]);
  }

  // 321: megosztás — elindult túránál nincs (arra már nem lehet jelentkezni)
  const osztLink = `https://aihoy.app/trip/${id}`;
  const osztCim = [clip(tr.title, 90), when].filter(Boolean).join(' · ');
  const osztSor = started
    ? ''
    : `<div class="oszt">
          <button type="button" hidden data-csak="oszt" data-oszt="${esc(osztLink)}" data-cim="${esc(osztCim)}">${icon('share')}<span>${esc(t(lang, 'tripShare'))}</span></button>
          <button type="button" hidden data-csak="masol" data-oszt="${esc(osztLink)}">${icon('link')}<span data-felirat>${esc(t(lang, 'tripCopyLink'))}</span></button>
          <span id="oszt-szo" class="oszt-szo" role="status"></span>
        </div>`;

  const inner = `
    <style>${OSZT_CSS}</style>
    <div class="card">
      ${
        tr.image_url
          ? `<img class="hero" src="${esc(tr.image_url)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${turaRajz(tr.trip_mode, 1280)}'">`
          : `<img class="hero" src="${turaRajz(tr.trip_mode, 1280)}" alt="" onerror="this.remove()">`
      }
      <div class="body">
        <h1>${esc(tr.title)}</h1>
        ${showMode ? `<div class="sub">${esc(mode)}</div>` : ''}
        ${osztSor}
        <div class="rows">
          ${rows
            .map(
              ([ico, val]) =>
                `<div class="row"><span class="ico">${icon(ico)}</span><span class="val">${typeof val === 'object' && val ? val.html : esc(val)}</span></div>`
            )
            .join('')}
        </div>
        ${priceHtml}
        ${
          tr.utazas_leiras
            ? `<div class="desc"><strong>${esc(t(lang, 'tripRouteTravel'))}:</strong> ${esc(tr.utazas_leiras)}</div>`
            : ''
        }
        ${tr.description ? `<div class="desc fmt">${leirasHtml(tr.description)}</div>` : ''}
        ${
          tags.length
            ? `<div class="tags">${tags.map((x) => typeof x === 'string'
                ? `<span class="tag">${esc(plainLabel(x))}</span>`
                : `<span class="tag">${icon(x.ico)}${esc(x.text)}</span>`).join('')}</div>`
            : ''
        }
        ${
          started
            ? `${storeButtons(t(lang, 'tripCtaStarted'))}
        <div class="cta-note">${esc(t(lang, 'tripCtaStartedNote'))}</div>`
            : `${storeButtons(t(lang, 'tripCtaOpen'))}
        <div class="cta-note">${esc(t(lang, 'tripCtaOpenNote'))}</div>`
        }
      </div>
    </div>${osztSor ? megosztScript(t(lang, 'tripCopied')) : ''}`;

  // OG-leírás: a legfontosabb tények egy sorban, mert a Facebook ennyit mutat.
  //
  // A port_name SZÁNDÉKOSAN nincs benne. Az az űrlapon kötelező, szabad szöveges
  // TALÁLKOZÁSI PONT ("a büfé előtt a gesztenyefánál"), tehát működési részlet,
  // nem csábító információ — az előnézetben csak elvenné a helyet a lényeg elől.
  // Az oldalon természetesen ott marad az iránytű-ikonos sorban.
  // A túra neve amúgy is a legkiemeltebb elem: az az og:title.
  const ogDesc = [
    when,
    // A destination (város/térség) viszont mehet, ha ki van töltve: az valódi
    // helyinformáció, nem útbaigazítás.
    tr.destination ? clip(tr.destination, 40) : '',
    started
      ? t(lang, 'tripStartedShort')
      : typeof tr.free_seats === 'number' && tr.free_seats > 0
        ? t(lang, 'tripFreeSeatsShort', { free: tr.free_seats })
        : '',
    // Social-előnézet: sávos árazásnál is a „-tól" alak megy ki, hogy a
    // Facebook-kártya ugyanazt mondja, mint az oldal.
    // 163: szárazföldi egységárnál (fő / jármű) a pontos ár megy ki, nem a „kb. …/fő” becslés.
    !tr.is_tiered && (landUnit === 'tripPerPersonUnit' || landUnit === 'tripPerVehicle')
      ? `${egeszAr} ${sign} ${t(lang, landUnit)}`
      : tr.price_per_person
        ? t(lang, tr.is_tiered ? 'tripFromPerPersonShort' : 'tripPerPersonShort',
            { price: tr.price_per_person, sign })
        : '',
    // Cégnév UTOLSÓNAK: bizalmi jel, de a dátumnál és az árnál kevésbé
    // csábító. Ha az előnézet túl hosszúra nyúlik, EZT a sort vedd ki elsőként.
    tr.company_name ? clip(tr.company_name, 30) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return renderPage({
    lang,
    title: `${tr.title} | Aihoy!`,
    ogTitle: tr.title,
    ogDesc: ogDesc || t(lang, 'tripOgFallback'),
    ogImage: tr.image_url || turaRajz(tr.trip_mode, 'og'), // 322: fotó nélkül a típus rajza a megosztott linken is
    ogUrl: `https://aihoy.app/trip/${id}`,
    inner,
  });
}
