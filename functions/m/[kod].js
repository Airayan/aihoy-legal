// functions/m/[kod].js  →  aihoy.app/m/<kód>
//
// 349 (155): MEGHÍVÓ. Egy kód két dolog lehet: egy nem nyilvános túra (VIP-időszak vagy csak meghívóval), vagy egy szervező
// VIP-listája. A szerver egy hívásban ad mindent (`web_meghivo`), és csak érvényes kódra. Az oldal nem kereshető.
// Android: a 243-as app a linket magától megnyitja; régebbi appnál és a közösségi appok beépített böngészőjében ez az oldal
// jön, a „Megnyitás az appban” gombbal (Androidon, ha az app túl régi vagy nincs, a Google Play nyílik).

import { rpcJson, esc, renderPage, storeButtons, pickLang, t, icon, PLAY_URL } from '../_shared.js';
import { turaOldal } from '../trip/[id].js';

const CSS = `
.megh{display:flex;align-items:flex-start;gap:10px;margin:14px 0 16px;padding:12px 14px;border-radius:12px;background:rgba(59,174,159,.14);border:1px solid rgba(59,174,159,.4);font-size:14.5px;line-height:1.45}
.megh .ic{width:18px;height:18px;flex:none;margin-top:2px;color:#5CCDBD}
.megh-ny{display:flex;align-items:center;justify-content:center;min-height:52px;margin:18px 0 10px;padding:0 18px;border-radius:999px;background:var(--t-acc-e);color:#fff;font-size:17px;font-weight:700;text-decoration:none}
.megh-ny:hover{filter:brightness(1.1)}.megh-ny:focus-visible{outline:2px solid #EAF1F5;outline-offset:3px}
.megh-kep{width:84px;height:84px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 16px;background:rgba(234,241,245,.08)}`;

/** Az app megnyitása a saját sémán — gépen nincs értelme, ott csak az áruházak látszanak. */
function nyitoCim(kod, request) {
  const ua = request.headers.get('user-agent') || '';
  if (/android/i.test(ua)) {
    return `intent://m/${kod}#Intent;scheme=com.aihoy.app;package=com.aihoy.app;S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`;
  }
  return /iphone|ipad|ipod/i.test(ua) ? `com.aihoy.app://m/${kod}` : '';
}

function gombok(kod, lang, request) {
  const cim = nyitoCim(kod, request);
  return `${cim ? `<a class="megh-ny" href="${esc(cim)}" rel="nofollow">${esc(t(lang, 'megNyit'))}</a>
        <div class="cta-note" style="margin:0 0 18px">${esc(t(lang, 'megLepes'))}</div>` : ''}
        ${storeButtons(t(lang, 'megNincsApp'))}
        ${cim ? '' : `<div class="cta-note">${esc(t(lang, 'megLepes'))}</div>`}`;
}

/** Egyszerű lap: ikon vagy kép, cím, egy mondat, gombok. */
function lap({ kod, lang, cim, szoveg, kep = '', gomb = '', status = 200 }) {
  return renderPage({
    lang,
    status,
    noindex: true,
    title: `${cim} | Aihoy!`,
    ogTitle: cim,
    ogDesc: szoveg,
    ogUrl: kod ? `https://aihoy.app/m/${kod}` : '',
    ut: kod ? `/m/${kod}` : '',
    inner: `
      <style>${CSS}</style>
      <div class="card">
        <div class="body gone">
          ${kep ? `<img class="megh-kep" src="${esc(kep)}" alt="" onerror="this.remove()">` : `<div class="em">${icon('anchor')}</div>`}
          <h1>${esc(cim)}</h1>
          <p>${esc(szoveg)}</p>
          ${gomb}
        </div>
      </div>`,
  });
}

export async function onRequestGet({ params, env, request }) {
  const lang = pickLang(request);
  const kod = String(params.kod || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const nincs = () => lap({ kod: '', lang, cim: t(lang, 'megNincsCim'), szoveg: t(lang, 'megNincsSzoveg'), gomb: storeButtons(''), status: 404 });
  if (!/^[A-HJ-NP-Z2-9]{12}$/.test(kod)) return nincs();

  let m;
  try {
    m = await rpcJson(env, 'web_meghivo', { p_kod: kod, p_nyelv: lang });
  } catch (e) {
    console.error('[meghívó]', e.message);
    return nincs();
  }
  if (!m || !m.tipus) return nincs();
  const gomb = gombok(kod, lang, request);

  if (m.tipus === 'vip') {
    const kep = typeof m.kep === 'string' && m.kep.startsWith('https://') ? m.kep : '';
    return lap({ kod, lang, kep, gomb, cim: t(lang, 'megVipCim', { nev: m.nev || 'Aihoy!' }), szoveg: t(lang, 'megVipSzoveg') });
  }

  const tr = m.tura;
  if (!tr) return nincs();
  // „csak nőknek” túra: a weben itt is csak annyi látszik, amennyit a szervező kitett (145)
  if (tr.web_szint === 1 || tr.web_szint === 2) return lap({ kod, lang, gomb, cim: t(lang, 'megCim'), szoveg: t(lang, 'megTura') });

  const nyitas = m.nyitas ? Date.parse(`${m.nyitas}T06:00:00Z`) : 0; // reggel 8 (Budapest)
  const mondat = m.ki === 'zart'
    ? t(lang, 'megZart')
    : m.ki === 'vip'
      ? (nyitas > Date.now() ? t(lang, 'megVip', { nap: new Intl.DateTimeFormat(lang, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(m.nyitas)) }) : t(lang, 'megVipHamar'))
      : ''; // közben megnyílt mindenkinek: nincs mit magyarázni
  return turaOldal({
    tr,
    kepSor: { kepek: m.kepek },
    ford: m.forditas,
    elojel: m.elo,
    id: m.id,
    lang,
    request,
    meghivo: {
      kod,
      sor: `<style>${CSS}</style>${mondat ? `<div class="megh">${icon('lakat')}<span>${esc(mondat)}</span></div>` : ''}`,
      gomb,
    },
  });
}
