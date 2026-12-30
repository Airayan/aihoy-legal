// functions/trip/[id].js  →  aihoy.app/trip/<uuid>
//
// A túra NYERS id-vel érhető el, token nélkül: a túra hirdetés, és tudatos
// döntés, hogy nem csak a szervező oszthatja tovább. (2026-08-04)
//
// NYELV (2026-08-18): az oldal a LÁTOGATÓ böngészőnyelvén jelenik meg
// (Accept-Language → pickLang; `?ny=en` felülírja). A szervező saját szövege marad úgy, ahogy beírták.
// 332 (146): ha a túrán a látogató nyelve is be van jelölve, a cím, a leírás és az odaút a tárolt automatikus fordításban
// jelenik meg, „Eredeti szöveg” váltóval (`?eredeti=1`). A találkozási pont és a helynevek maradnak.
// 349 (155): a nem nyilvános túra (VIP-időszak, csak meghívóval) itt NEM nyílik meg — azt a meghívó link mutatja
// (functions/m/[kod].js), ugyanezzel a lappal: `turaOldal(…, meghivo)`.

import {
  callRpc, rpcJson, esc, clip, fmtDateTime, renderPage, renderGone, storeButtons,
  pickLang, kertNyelv, t, modeLabel, icon, plainLabel, isLandMode, fmtDate, mapUrl, leirasHtml, megosztScript, turaRajz, fmtHonap, renderAppban, nokCimke,
  szivGomb, SZIV_CSS, SZIV_JS,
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

// 332: „Automatikus fordítás · Eredeti szöveg” sor
const FORD_CSS = `
.ford{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:10px 0 0;font-size:14px;line-height:1.4;color:#A9BCC9}
.ford .ic{width:16px;height:16px;flex:none}
.ford a{display:inline-flex;align-items:center;min-height:44px;padding:0 6px;color:#5CCDBD;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.ford a:focus-visible{outline:2px solid #3BAE9F;outline-offset:2px;border-radius:6px}`;

// 324: LAPOZHATÓ KÉPEK. A képek a `web_tura_kepek`-ből jönnek (144); ha az nincs vagy hibázik, marad az egy borító.
// Ujjal húzható (scroll-snap, JavaScript nélkül is megy); a nyilak, a számláló és a nagy nézet a scripttel jönnek.
const KEP_ELOTAG = 'https://seufpmzohygxjycpplli.supabase.co/storage/v1/object/public/';
const KEP_MAX = 12;
/** 347: kicsinyített változat a Cloudflare-ről (volt: Supabase, havi 100 kép) — az appban: services/kicsi_kep.dart. */
const kicsi = (u, w) => (u.startsWith(KEP_ELOTAG) && !u.includes('?')
  ? `/cdn-cgi/image/width=${w},fit=scale-down,quality=70,format=auto/${u}` : u);

const LAP_CSS = `
.lap{position:relative;background:var(--t-k2)}
.lap-sor{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.lap-sor::-webkit-scrollbar{display:none}
.lap-sor:focus-visible{outline:2px solid #3BAE9F;outline-offset:-2px}
.lap-kep{position:relative;flex:0 0 100%;scroll-snap-align:start;scroll-snap-stop:always;display:block;aspect-ratio:16/9;color:#fff;text-decoration:none;cursor:zoom-in;-webkit-tap-highlight-color:transparent}
.lap-kep:focus-visible{outline:2px solid #3BAE9F;outline-offset:-3px}
.lap-kep img{width:100%;height:100%;object-fit:cover;display:block}
.lap-f{position:absolute;left:0;right:0;bottom:0;padding:30px 16px 12px;font-size:14.5px;line-height:1.35;text-align:center;overflow-wrap:anywhere;
  background:linear-gradient(transparent,rgba(6,14,26,.78));pointer-events:none}
.lap-n{position:absolute;top:12px;right:12px;padding:4px 11px;border-radius:999px;background:rgba(6,14,26,.72);color:#fff;font-size:13px;font-weight:600;line-height:1.4;font-variant-numeric:tabular-nums;pointer-events:none}
.lap-ny{position:absolute;top:50%;width:44px;height:44px;margin-top:-22px;padding:0;border:1px solid rgba(255,255,255,.22);border-radius:50%;background:rgba(6,14,26,.62);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color .2s,opacity .2s}
.lap-ny svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.lap-ny:hover{background:rgba(6,14,26,.88)}.lap-ny:focus-visible{outline:2px solid #3BAE9F;outline-offset:2px}
.lap-ny[hidden]{display:none}.lap-ny:disabled{opacity:.25;cursor:default}
.lap-ny.el{left:12px}.lap-ny.kov{right:12px}
@media (pointer:coarse){.lap>.lap-ny,.lap-nagy>.lap-ny:not(.lap-zar){display:none}}
.lap-nagy{width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#050B14;color:#fff;overflow:hidden}
.lap-nagy::backdrop{background:#050B14}
.lap-nagy .lap-sor{height:100%}
.lap-nagy .lap-kep{aspect-ratio:auto;height:100%;cursor:default}
.lap-nagy .lap-kep img{object-fit:contain}
.lap-nagy .lap-f{padding-bottom:calc(18px + env(safe-area-inset-bottom))}
.lap-nagy .lap-n{top:calc(16px + env(safe-area-inset-top));right:auto;left:16px}
.lap-zar{position:absolute;top:calc(10px + env(safe-area-inset-top));right:12px;margin:0}
body.lap-nyitva{overflow:hidden}
@media (prefers-reduced-motion:reduce){.lap-ny{transition:none}}`;

const NYIL = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** kepek: [{u, f}] (már szűrve) · alap: a típus festett képe, ha a fotó nem tölthető be */
function lapozo(kepek, alap, cim, lang) {
  const gomb = (o, kulcs, d) => `<button type="button" class="lap-ny ${o}" hidden aria-label="${esc(t(lang, kulcs))}">${NYIL(d)}</button>`;
  return `<div class="lap" id="lap" data-zar="${esc(t(lang, 'photoClose'))}">
      <div class="lap-sor"${kepek.length > 1 ? ' tabindex="0"' : ''} role="group" aria-label="${esc(cim)}">${kepek.map((k, i) => `
        <a class="lap-kep" href="${esc(k.u)}" data-nagy="${esc(kicsi(k.u, 1600))}" aria-label="${esc(k.f || t(lang, 'photoOpen'))}"><img src="${esc(kicsi(k.u, 1200))}" data-ere="${esc(k.u)}" alt="${esc(k.f || '')}"${i ? ' loading="lazy"' : ''} onerror="if(this.dataset.ere){this.src=this.dataset.ere;delete this.dataset.ere}else{this.onerror=null;this.src='${alap}'}">${k.f ? `<span class="lap-f">${esc(k.f)}</span>` : ''}</a>`).join('')}
      </div>${kepek.length > 1 ? `
      <span class="lap-n" aria-hidden="true">1 / ${kepek.length}</span>
      ${gomb('el', 'photoPrev', 'M15 5l-7 7 7 7')}${gomb('kov', 'photoNext', 'M9 5l7 7-7 7')}` : ''}
    </div>`;
}

const LAP_JS = `<script>(function(){var l=document.getElementById('lap');if(!l)return;var lassu=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function fel(d){var s=d.querySelector('.lap-sor'),n=d.querySelector('.lap-n'),e=d.querySelector('.el'),k=d.querySelector('.kov'),db=s.children.length,v=0;
function hol(){return Math.max(0,Math.min(db-1,Math.round(s.scrollLeft/(s.clientWidth||1))));}
function ir(){if(!s.clientWidth)return;v=hol();for(var j=v-1;j<v+2;j++){var im=s.children[j]&&s.children[j].querySelector('img');if(im&&im.dataset.k){im.src=im.dataset.k;delete im.dataset.k;}}if(n)n.textContent=(v+1)+' / '+db;if(e)e.disabled=v===0;if(k)k.disabled=v===db-1;}
function menj(i,azonnal){s.scrollTo({left:Math.max(0,Math.min(db-1,i))*s.clientWidth,behavior:azonnal||lassu?'auto':'smooth'});}
var cel=0,ido;function lep(m){clearTimeout(ido);cel=Math.max(0,Math.min(db-1,(d._megy?cel:hol())+m));d._megy=true;ido=setTimeout(function(){d._megy=false;},600);menj(cel);}
s.addEventListener('scroll',function(){requestAnimationFrame(ir);},{passive:true});
if(e){e.hidden=k.hidden=false;e.addEventListener('click',function(){lep(-1);});k.addEventListener('click',function(){lep(1);});}
d.addEventListener('keydown',function(x){if(x.key==='ArrowLeft'){x.preventDefault();lep(-1);}else if(x.key==='ArrowRight'){x.preventDefault();lep(1);}});
var utolso=s.clientWidth;window.addEventListener('resize',function(){if(s.clientWidth!==utolso){utolso=s.clientWidth;menj(v,true);}});ir();return{menj:menj,ir:ir,akt:function(){return v;}};}
var kis=fel(l),nagy,nf;if(!('HTMLDialogElement' in window)||!HTMLDialogElement.prototype.showModal)return;
function nyit(i){if(!nagy){nagy=document.createElement('dialog');nagy.className='lap-nagy';nagy.innerHTML=l.innerHTML;
[].forEach.call(nagy.querySelectorAll('.lap-kep'),function(a){var d=document.createElement('div'),im=a.querySelector('img');d.className='lap-kep';im.removeAttribute('loading');im.dataset.ere=a.getAttribute('href');im.removeAttribute('src');im.dataset.k=a.getAttribute('data-nagy');while(a.firstChild)d.appendChild(a.firstChild);a.replaceWith(d);});
var z=document.createElement('button');z.type='button';z.className='lap-ny lap-zar';z.setAttribute('aria-label',l.getAttribute('data-zar'));z.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';nagy.appendChild(z);
z.addEventListener('click',function(){nagy.close();});nagy.addEventListener('close',function(){document.body.classList.remove('lap-nyitva');kis.menj(nf.akt(),true);var a=l.querySelectorAll('.lap-kep')[nf.akt()];if(a)a.focus({preventScroll:true});});
nagy.addEventListener('click',function(x){if(x.target.classList.contains('lap-kep')||x.target===nagy)nagy.close();});document.body.appendChild(nagy);}
nagy.showModal();document.body.classList.add('lap-nyitva');if(!nf)nf=fel(nagy);nf.menj(i,true);nf.ir();z=nagy.querySelector('.lap-zar');z.focus({preventScroll:true});}
l.addEventListener('click',function(x){var a=x.target.closest&&x.target.closest('.lap-kep');if(!a||x.ctrlKey||x.metaKey||x.shiftKey||x.button)return;x.preventDefault();nyit([].indexOf.call(l.querySelectorAll('.lap-kep'),a));});})();</script>`;

/** 2-es fokozat: típus + „csak nőknek”, tájegység, hónap és a típus festett képe. Cím, név, nap és fotó a szervertől sem jön. */
function lenyegOldal(tr, id, lang) {
  const nok = plainLabel(nokCimke(lang, tr.gender_preference === 'women_guests', tr.trip_mode));
  const cim = [modeLabel(lang, tr.trip_mode), nok].filter(Boolean).join(' · ');
  const mikor = fmtHonap(lang, tr.web_honap);
  const hol = clip(tr.web_terulet, 80);
  const sor = (ico, x) => (x ? `<div class="row"><span class="ico">${icon(ico)}</span><span class="val">${esc(x)}</span></div>` : '');
  return renderPage({
    lang,
    noindex: true,
    title: `${cim} | Aihoy!`,
    ogTitle: cim,
    ogDesc: [hol, mikor].filter(Boolean).join(' · ') || t(lang, 'tripOgFallback'),
    ogImage: turaRajz(tr.trip_mode, 'og'),
    ogUrl: `https://aihoy.app/trip/${id}`,
    ut: `/trip/${id}`, // 341
    inner: `
    <div class="card">
      <img class="hero" src="${turaRajz(tr.trip_mode, 1280)}" alt="" onerror="this.remove()">
      <div class="body">
        <h1>${esc(cim)}</h1>
        <div class="rows" style="margin-top:14px">${sor('pin', hol)}${sor('calendar', mikor)}</div>
        ${storeButtons(t(lang, 'tripCtaOpen'))}
        <div class="cta-note">${esc(t(lang, 'appbanTobbi'))}</div>
      </div>
    </div>`,
  });
}

export async function onRequestGet({ params, env, request }) {
  const lang = pickLang(request);
  const id = String(params.id || '');

  // Formai szűrés MÉG a DB előtt: értelmetlen kérésekkel ne terheljük.
  if (!UUID_RE.test(id)) return renderGone('trip', lang, request);

  let tr;
  let kepSor;
  let ford;
  let sziv; // 355 (159): { [id]: szám } — csak 5-től
  let elojel; // 348 (154): előjelentkezés — { [id]: {max, fo, hatarido, feltetelek, nyitva} }
  try {
    // 324: a többi kép külön, a túrával egyszerre; ha nem jön (a 144 még nincs kint, vagy hiba), a borító marad
    // 332: a fordítás is külön jön; ha nincs (a 146 még nincs kint, nincs ilyen nyelv, hiba), az eredeti szöveg marad
    [tr, kepSor, ford, elojel, sziv] = await Promise.all([
      callRpc(env, 'get_public_trip', { p_trip_id: id }),
      callRpc(env, 'web_tura_kepek', { p_trip_id: id }).catch((e) => {
        console.error('[trip] képek:', e.message);
        return null;
      }),
      callRpc(env, 'web_tura_forditas', { p_trip_id: id, p_nyelv: lang }).catch((e) => {
        console.error('[trip] fordítás:', e.message);
        return null;
      }),
      rpcJson(env, 'web_elo', { p_ids: [id] }).catch((e) => {
        console.error('[trip] előjelentkezés:', e.message);
        return null;
      }),
      rpcJson(env, 'web_szivek', { p_ids: [id] }).catch((e) => {
        console.error('[trip] szív:', e.message);
        return null;
      }),
    ]);
  } catch (e) {
    // Ne bukjon némán, de a felhasználó se lásson technikai részletet.
    console.error('[trip]', e.message);
    return renderGone('trip', lang, request);
  }

  // Üres válasz = nincs ilyen túra, lejárt (end_date + 12 óra), VAGY nem nyilvános (155).
  if (!tr) return renderGone('trip', lang, request);
  return turaOldal({ tr, kepSor, ford, elojel, sziv, id, lang, request });
}

/**
 * A túra oldala. [meghivo]: { kod, sor, gomb } — a meghívó linkről nyitva: `sor` egy mondat a kártya tetején, `gomb` a
 * „Megnyitás az appban” blokk; a cím ilyenkor /m/<kód>, nem kereshető, és nincs rajta megosztás (azt a szervező intézi).
 */
export function turaOldal({ tr, kepSor, ford, elojel, sziv = null, id, lang, request, meghivo = null }) {
  const ut = meghivo ? `/m/${meghivo.kod}` : `/trip/${id}`;

  // 330 (145): „csak nőknek” túra — a szervező által választott fokozat (1: semmi, 2: a lényeg; a 3-as a rendes oldal,
  // de a szerver ott sem ad találkozási pontot, és csak a kijelölt fotókat)
  if (tr.web_szint === 1) return renderAppban(lang);
  if (tr.web_szint === 2) return lenyegOldal(tr, id, lang);

  // 332 (146): amit a látogató olvas (sz), és ami a link-előnézetbe megy (elo). Az előnézet az EREDETI szöveg, amíg a link
  // maga nem kér nyelvet: a Facebook robotja nem küld nyelvet, a magyar csoportban se angolul jelenjen meg a magyar túra.
  const eredeti = new URL(request.url).searchParams.has('eredeti');
  const vanFord = !!(ford && (ford.cim || ford.leiras));
  const mutat = vanFord && !eredeti;
  const sz = {
    cim: (mutat && ford.cim) || tr.title,
    leiras: (mutat && ford.leiras) || tr.description,
    utazas: (mutat && ford.utazas) || tr.utazas_leiras,
  };
  const elo = mutat && kertNyelv(request) ? sz.cim : tr.title;
  const kertQ = kertNyelv(request) ? `ny=${lang}` : '';
  const valto = (q) => `${ut}${q.filter(Boolean).length ? `?${q.filter(Boolean).join('&')}` : ''}`;
  const fordSor = vanFord
    ? `<div class="ford">${icon('languages')}<span>${esc(t(lang, mutat ? 'fordAuto' : 'fordEredeti'))}</span><a href="${esc(valto(mutat ? [kertQ, 'eredeti=1'] : [kertQ]))}" rel="nofollow">${esc(t(lang, mutat ? 'fordEredeti' : 'fordVissza'))}</a></div>`
    : '';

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
  const ferfiVezeti = tr.gender_preference === 'women_guests'; // 334: csak női vendégek, férfi vezeti
  if (ferfiVezeti || tr.gender_preference === 'women_only') tags.push(nokCimke(lang, ferfiVezeti, tr.trip_mode));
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
  // 348 (154): a szervező választ a jelentkezők közül — hányan jelentkeztek, mikor dől el, mik a feltételek
  const ej = elojel && elojel[id];
  if (ej && !started) {
    const felt = (Array.isArray(ej.feltetelek) ? ej.feltetelek : []).slice(0, 5);
    rows.push(['valaszt', { html: `<strong>${esc(t(lang, 'tripElo'))}</strong>: ${esc(t(lang, 'tripEloNote'))}<br>${ej.nyitva
      ? esc(t(lang, 'tripEloAllas', { fo: ej.fo, max: ej.max, nap: fmtDate(ej.hatarido) }))
      : esc(t(lang, 'tripEloZart'))}${felt.length
      ? `<br>${esc(t(lang, 'tripEloFelt'))}:<ul style="margin:4px 0 0;padding-left:18px">${felt.map((x) => `<li>${esc(clip(x, 120))}</li>`).join('')}</ul>`
      : ''}${ej.nyitva ? `<span style="opacity:.8">${esc(t(lang, 'tripEloHogyan'))}</span>` : ''}` }]);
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
  const osztLink = `https://aihoy.app/trip/${id}${mutat ? `?ny=${ford.nyelv}` : ''}`; // 332: aki fordítva olvassa, úgy is osztja meg
  const osztCim = [clip(sz.cim, 90), when].filter(Boolean).join(' · ');
  const osztSor = started || meghivo
    ? ''
    : `<div class="oszt">
          ${szivGomb(lang, id, sziv && sziv[id], { felirat: true })}
          <button type="button" hidden data-csak="oszt" data-oszt="${esc(osztLink)}" data-cim="${esc(osztCim)}">${icon('share')}<span>${esc(t(lang, 'tripShare'))}</span></button>
          <button type="button" hidden data-csak="masol" data-oszt="${esc(osztLink)}">${icon('link')}<span data-felirat>${esc(t(lang, 'tripCopyLink'))}</span></button>
          <span id="oszt-szo" class="oszt-szo" role="status"></span>
        </div>`;

  // 324: a képek (saját képtár, legfeljebb 12, ismétlés nélkül); ha nincs lista, a borító egyedül
  const kepek = (Array.isArray(kepSor?.kepek) ? kepSor.kepek : [])
    .filter((k, i, m) => k && typeof k.u === 'string' && k.u.startsWith(KEP_ELOTAG) && m.findIndex((x) => x && x.u === k.u) === i)
    .slice(0, KEP_MAX);
  if (!kepek.length && tr.image_url) kepek.push({ u: tr.image_url, f: null });

  const inner = `
    <style>${OSZT_CSS}${osztSor ? SZIV_CSS : ''}${vanFord ? FORD_CSS : ''}${kepek.length ? LAP_CSS : ''}</style>
    <div class="card">
      ${
        kepek.length
          ? lapozo(kepek, turaRajz(tr.trip_mode, 1280), clip(sz.cim, 90), lang)
          : `<img class="hero" src="${turaRajz(tr.trip_mode, 1280)}" alt="" onerror="this.remove()">`
      }
      <div class="body">
        <h1>${esc(sz.cim)}</h1>
        ${showMode ? `<div class="sub">${esc(mode)}</div>` : ''}
        ${fordSor}
        ${meghivo ? meghivo.sor : ''}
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
          sz.utazas
            ? `<div class="desc"><strong>${esc(t(lang, 'tripRouteTravel'))}:</strong> ${esc(sz.utazas)}</div>`
            : ''
        }
        ${sz.leiras ? `<div class="desc fmt">${leirasHtml(sz.leiras)}</div>` : ''}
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
            : meghivo
              ? meghivo.gomb
              : `${storeButtons(t(lang, 'tripCtaOpen'))}
        <div class="cta-note">${esc(t(lang, 'tripCtaOpenNote'))}</div>`
        }
      </div>
    </div>${osztSor ? megosztScript(t(lang, 'tripCopied')) + SZIV_JS : ''}${kepek.length ? LAP_JS : ''}`;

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
    title: `${sz.cim} | Aihoy!`,
    ogTitle: elo,
    ogDesc: ogDesc || t(lang, 'tripOgFallback'),
    ogImage: tr.image_url || turaRajz(tr.trip_mode, 'og'), // 322: fotó nélkül a típus rajza a megosztott linken is
    ogUrl: `https://aihoy.app${ut}${mutat && kertQ ? `?${kertQ}` : ''}`,
    noindex: !!meghivo,
    ut, // 341: nyelvválasztó a fejlécben
    inner,
  });
}
