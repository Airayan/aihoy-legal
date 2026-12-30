// functions/_shared.js
// ─────────────────────────────────────────────────────────────────────────────
// Közös segédek a megosztható túra- és utazásiablak-oldalakhoz.
//
// A "_" prefix miatt a Cloudflare Pages NEM teszi ki útvonalként — ez csak modul.
//
// FONTOS: itt CSAK az anon kulcsot használjuk. A szerveroldali szűrést a
// Supabase RPC-k végzik (24_public_sharing.sql), amik SECURITY DEFINER-ek és
// szűk mezőkészletet adnak vissza. Service-role kulcsra nincs szükség, és nem
// is szabad ide tenni.
//
// TÖBBNYELVŰSÉG (2026-08-18)
// ──────────────────────────
// Az oldal nyelvét a LÁTOGATÓ böngészője dönti el (Accept-Language), NEM a
// linket létrehozó felhasználó app-nyelve. Két oka van:
//   1. A létrehozó app-nyelve sehol nincs eltárolva (a Flutter oldalon a
//      localeResolutionCallback futásidőben az eszköz rendszernyelvéből
//      dolgozik, a profiles táblán nincs locale mező) — szerveroldalról tehát
//      nem is elérhető.
//   2. Ez amúgy is a helyes webes minta (Airbnb/Booking ugyanígy): a felület
//      a NÉZŐ nyelvén van, a felhasználó saját szövege (leírás, úti cél)
//      viszont marad azon a nyelven, ahogy beírták. A kettő keveredése nem
//      hiba, hanem elvárt viselkedés.
// Ismeretlen/nem támogatott nyelv → ANGOL (semlegesebb egy külföldi
// látogatónak, mint a magyar).
// ─────────────────────────────────────────────────────────────────────────────

const PLAY_URL =
  'https://play.google.com/store/apps/details?id=com.aihoy.app';

// 2026-12-10: az iOS-app kint van az App Store-ban.
const APP_STORE_URL = 'https://apps.apple.com/app/id6840762280';

/** Áruház-link eszköz szerint: iPhone/iPad → App Store, minden más → Google Play. */
function storeUrl(request) {
  const ua = (request && request.headers.get('user-agent')) || '';
  return /iPhone|iPad|iPod/i.test(ua) ? APP_STORE_URL : PLAY_URL;
}

/**
 * 293 (2026-12-20): A FŐ GOMB KÉT FÉL — egymás mellett az Android és az iPhone.
 * Eddig egyetlen nagy gomb volt, ami eszköz szerint vitt (iPhone → App Store, minden más → Google Play):
 * gépről vagy Androidról nézve semmi nem mutatta, hogy iPhone-ra is van app. Most a gomb eredeti felirata
 * (pl. „Megnyitás az Aihoy! appban”) kis címként a két egyforma gomb fölé kerül.
 * A két név márkanév, nem kell fordítani.
 */
function storeButtons(felirat) {
  return `${felirat ? `<div class="cta-cim">${esc(felirat)}</div>` : ''}
        <div class="cta2">
          <a class="cta" href="${PLAY_URL}"><b>Android</b><span>Google Play</span></a>
          <a class="cta" href="${APP_STORE_URL}" rel="noopener"><b>iPhone</b><span>App Store</span></a>
        </div>`;
}

// Ha egy túrának nincs fotója, ez az arculati kép megy az előnézetbe.
// (A repó gyökerében már ott van.)
const FALLBACK_OG = 'https://aihoy.app/og-image.jpg';
// 259: az új link-előnézet (a hős 3 fókusza) — nyelv szerint; az új fájlnév miatt a platformok nem a tárolt régit adják
const OG_HU = 'https://aihoy.app/og-hu-2.jpg';
const OG_EN = 'https://aihoy.app/og-en-2.jpg';

// A 7 app-nyelv — SZÁNDÉKOSAN ugyanaz a lista, mint a main.dart
// supportedLocales-e. Ha ott bővül, ide is fel kell venni.
const SUPPORTED_LANGS = ['hu', 'en', 'hr', 'el', 'pl', 'de', 'it'];
const DEFAULT_LANG = 'en';

/** 341: nyelvválasztó a fejlécbe — `ut`: az oldal útvonala lekérdezés nélkül („/trip/<id>”) */
const NYELV_NEV = { hu: 'Magyar', en: 'English', de: 'Deutsch', it: 'Italiano', el: 'Ελληνικά', hr: 'Hrvatski', pl: 'Polski' };
const nyelvValaszto = (l, ut) => (ut
  ? `<details class="nyv"><summary class="nyelv" aria-label="${esc(NYELV_NEV[l] || l)}">${esc(l.toUpperCase())}</summary><div class="nyv-l">${Object.entries(NYELV_NEV)
      .map(([k, n]) => `<a href="${esc(ut)}?ny=${k}" hreflang="${k}" lang="${k}" rel="nofollow"${k === l ? ' aria-current="true"' : ''}>${n}</a>`).join('')}</div></details>`
  : '');

/** 332: a linkben kért nyelv (`?ny=en`), vagy '' */
export function kertNyelv(request) {
  try {
    const ny = (new URL(request.url).searchParams.get('ny') || '').toLowerCase();
    return SUPPORTED_LANGS.includes(ny) ? ny : '';
  } catch (_e) {
    return '';
  }
}

/**
 * Accept-Language fejléc → a legjobb támogatott nyelv kódja.
 * Kezeli a q-értékeket ("hu-HU,hu;q=0.9,en;q=0.8") és a régió-utótagot
 * ("de-AT" → "de"). Ha semmi nem illik, DEFAULT_LANG.
 */
export function pickLang(request) {
  // 332: a link kérhet nyelvet (`?ny=en`) — így egy angol csoportba az angol változat osztható meg, az előnézete is angol
  const kert = kertNyelv(request);
  if (kert) return kert;
  try {
    const header = request?.headers?.get('accept-language') || '';
    if (!header) return DEFAULT_LANG;

    const ranked = header
      .split(',')
      .map((part) => {
        const [tagRaw, ...params] = part.trim().split(';');
        const tag = (tagRaw || '').trim().toLowerCase();
        const qParam = params.find((p) => p.trim().startsWith('q='));
        const q = qParam ? parseFloat(qParam.trim().slice(2)) : 1;
        return { tag, q: Number.isFinite(q) ? q : 0 };
      })
      .filter((x) => x.tag && x.tag !== '*')
      .sort((a, b) => b.q - a.q);

    for (const { tag } of ranked) {
      const base = tag.split('-')[0];
      if (SUPPORTED_LANGS.includes(base)) return base;
    }
  } catch (_e) {
    // Fejléc-hiba nem érhet oldalt: essünk vissza az alapértelmezettre.
  }
  return DEFAULT_LANG;
}

// ── Szótár ───────────────────────────────────────────────────────────────────
// Minden felületi szöveg innen jön. A {param} helyőrzőket a tpl() tölti ki.
const DICT = {
  hu: {
    learnMore: 'Mi az az Aihoy? → aihoy.app',
    privacy: 'Adatvédelem',
    goneTitleTrip: 'Ez a túra már nem elérhető',
    goneTitleWindow: 'Ez a megosztás már nem elérhető',
    goneBody: 'Lehet, hogy lezajlott, vagy a megosztást visszavonták. Az aktuális programokat az appban találod.',
    goneCta: 'Aihoy! letöltése',
    gonePageTitle: 'Már nem elérhető | Aihoy!',
    brandTagline: 'Vitorlázás, legénység, útitársak a Mediterráneumban és az Adrián.',
    // ── utazási ablak ──
    windowWho: '{name} utazása',
    windowWhoFallback: 'Utazás',
    windowSub: 'Utazási ablak: ki lesz ott ugyanakkor?',
    windowCta: 'Csatlakozom az Aihoy!-hoz',
    windowCtaNote: 'Az appban látod, ki lesz még ott ugyanekkor.',
    windowOgFallback: 'Nézd meg az Aihoy!-ban.',
    // ── túra ──
    tripStarted: 'Ez a túra már elindult',
    tripStartedShort: 'Már elindult',
    tripFreeSeats: '{free} szabad hely a {cap} főből',
    tripFreeSeatsShort: '{free} szabad hely',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: '{going} fő már megy · {free} szabad hely', tripFlexDays: '{days} napos, rugalmas időpont', tripOnMap: 'Megnyitás térképen',
    photoPrev: 'Előző kép', photoNext: 'Következő kép', photoClose: 'Bezárás', photoOpen: 'Kép nagyban', // 324
    appbanCim: "Ezt az appban tudod megnézni", appbanSzoveg: "A részletek az appban vannak. Telepítés után koppints újra erre a linkre.", appbanTobbi: "A többi az appban.", // 330 (145)
    fordAuto: "Automatikus fordítás", fordEredeti: "Eredeti szöveg", fordVissza: "Fordítás", // 332 (146)
    tripShare: 'Megosztás', tripCopyLink: 'Link másolása', tripCopied: 'Link másolva', // 321
    sziv: 'Tetszik', szivDb: '{n} embernek tetszik', // 355
    tripFull: 'Betelt',
    tripOrganizer: 'Szervező: {name}',
    tripInitiator: 'Kezdeményező: {name}', // 252 (128): közös foglalás
    tripKozos: 'Közös foglalás',
    tripElo: 'Előjelentkezés', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'a szervező választ a jelentkezők közül, a jelentkezés még nem foglal helyet.',
    tripEloAllas: '{fo} / {max} fő jelentkezett · döntés: {nap}',
    tripEloZart: 'A jelentkezés lezárult.',
    tripEloFelt: 'A szervező feltételei',
    tripEloHogyan: 'Jelentkezés az appban, a túra lapján.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "Meghívót kaptál",
    megTura: "Meghívót kaptál egy túrára. A részleteket az appban látod.",
    megZart: "Meghívásos túra: csak az látja, akinek a szervező elküldte ezt a linket.",
    megVip: "Még nem nyilvános (nyitás mindenkinek: {nap}), te már most jelentkezhetsz.",
    megNyit: "Megnyitás az appban",
    megLepes: "Ha most telepíted az appot, a regisztráció után koppints újra erre a linkre. Ha az app nem nyílik meg, frissítsd.",
    megVipCim: "{nev} meghív a VIP-listájára",
    megVipSzoveg: "Az Aihoy! appban előbb látod az új túráit, mint a többiek, és értesítést kapsz róluk. Bármikor kiléphetsz.",
    megNincsCim: "Ez a meghívó már nem érvényes",
    megNincsSzoveg: "Lehet, hogy a szervező új linket készített. Kérd el tőle a frisset.",
    megNincsApp: "Még nincs meg az app?",
    megVipHamar: "Hamarosan megnyílik mindenkinek, te már most jelentkezhetsz.",
    tripKozosNote: 'nem ő tartja a programot, ő is foglalja. Együtt foglaljátok le, és megosztjátok a költséget.',
    tripPerBoat: '/ hajó',
    tripOwnCost: "Saját költségen",
    tripOwnCostNote: "Nincs részvételi díj: a szervező útitársat keres, mindenki a saját költségeit fizeti.",
    tripPerPersonNote: 'kb. {price} {sign}/fő teljes hajó esetén',
    tripPerPersonShort: 'kb. {price} {sign}/fő',
    tripCtaOpen: 'Megnyitás az Aihoy! appban',
    tripCtaOpenNote: 'Jelentkezés és üzenetváltás az appban.',
    tripCtaStarted: 'Aktuális programok az Aihoy!-ban',
    tripCtaStartedNote: 'Erre a túrára már nem lehet jelentkezni.',
    tripFromPerPerson: '{price} {sign}/fő-től',
    tripFromPerPersonShort: '{price} {sign}/fő-től',
    tripTieredNote: 'A hajó díja a létszámtól függ: ez a legkedvezőbb, teli hajós ár.',
    tripPerVehicle: '/ jármű', tripPerPersonUnit: '/ fő', tripPerGroup: '/ csoport',
    tripPerPersonNoteLand: 'kb. {price} {sign}/fő teljes létszámnál',
    tripTieredNoteLand: 'Az ár a létszámtól függ: ez a legkedvezőbb, teljes létszámos ár.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'legfeljebb {count} jármű', tripStartsFrom: 'indul {count} főtől',
    tripRouteDeparture: 'Közös indulás', tripEndPoint: 'Végpont', tripRouteTravel: 'Odaút / hazaút',
    tripOgFallback: 'Nézd meg ezt a programot az Aihoy!-ban.',
    tagNoSmoking: '🚭 nemdohányzó',
    tagChildFriendly: '👶 gyerekbarát',
    tagLicense: '📄 jogosítvány szükséges',
    tagWomenOnly: '♀️ csak nőknek',
    tagWomenCap: '♀️ csak női vendégek · férfi kapitány',
    tagWomenOrg: '♀️ csak női vendégek · férfi szervező',
    modeSkippered: 'Kapitányos túra',
    modeBareboat: 'Hajóbérlés kapitány nélkül',
    modeCrewFinding: 'Hajóstársakat keres',
    modeCharterHost: 'Hajóst keres',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: 'Terepjárós túra', modeMotorbike: 'Motoros túra',
    modeCycling: 'Kerékpártúra', modeHiking: 'Gyalogtúra', modeWinter: 'Téli sporttúra',
    actSailing: '⛵ Hajózás', actDiving: '🤿 Búvárkodás', actSnorkeling: '🥽 Snorkeling',
    actFishing: '🎣 Horgászat', actWhale: '🐋 Bálnales', actKayak: '🛶 Kajak',
    actBeach: '🏖️ Strand', actCulture: '🏛️ Kultúra', actRuins: '🏺 Romkereső',
    actHiking: '🥾 Gyaloglás', actCycling: '🚴 Kerékpározás', actFood: '🍽️ Gasztro',
    actNightlife: '🎉 Szórakozás', actBaby: '👶 Kisgyerekes',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Séta', actMotorbike: '🏍️ Motorozás', actOffroad: '🚙 Terepezés', actDrinks: '☕ Igyunk valamit', actWinter: '⛷️ Téli sportok',
    actParty: '🎉 Buli', actSurf: '🏄 Szörf', actWakeboard: '🏄 Wakeboard',
  },
  en: {
    learnMore: 'What is Aihoy? → aihoy.app',
    privacy: 'Privacy',
    goneTitleTrip: 'This trip is no longer available',
    goneTitleWindow: 'This share is no longer available',
    goneBody: 'It may have already taken place, or the share was revoked. You can find current plans in the app.',
    goneCta: 'Download Aihoy!',
    gonePageTitle: 'No longer available | Aihoy!',
    brandTagline: 'Sailing, crew and travel companions across the Mediterranean and the Adriatic.',
    windowWho: "{name}'s trip",
    windowWhoFallback: 'Travel plan',
    windowSub: 'Travel window: who else will be there?',
    windowCta: 'Join Aihoy!',
    windowCtaNote: 'See in the app who else will be around at the same time.',
    windowOgFallback: 'Take a look on Aihoy!',
    tripStarted: 'This trip has already departed',
    tripStartedShort: 'Already departed',
    tripFreeSeats: '{free} seats left of {cap}',
    tripFreeSeatsShort: '{free} seats left',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: '{going} already going · {free} seats left', tripFlexDays: '{days} days, flexible dates', tripOnMap: 'Open on the map',
    photoPrev: 'Previous photo', photoNext: 'Next photo', photoClose: 'Close', photoOpen: 'View photo', // 324
    appbanCim: "You can see this in the app", appbanSzoveg: "The details are in the app. After installing, tap this link again.", appbanTobbi: "The rest is in the app.", // 330 (145)
    fordAuto: "Automatic translation", fordEredeti: "Original text", fordVissza: "Translation", // 332 (146)
    tripShare: 'Share', tripCopyLink: 'Copy link', tripCopied: 'Link copied', // 321
    sziv: 'Like', szivDb: '{n} people like this', // 355
    tripFull: 'Fully booked',
    tripOrganizer: 'Organizer: {name}',
    tripInitiator: 'Initiator: {name}', // 252 (128): közös foglalás
    tripKozos: 'Shared booking',
    tripElo: 'Pre-registration', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'the organizer chooses from the applicants, applying does not reserve a place yet.',
    tripEloAllas: '{fo} / {max} people applied · decision: {nap}',
    tripEloZart: 'Applications are closed.',
    tripEloFelt: 'The organizer\'s conditions',
    tripEloHogyan: 'Apply in the app, on the trip page.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "You have an invitation",
    megTura: "You are invited to a trip. See the details in the app.",
    megZart: "Invitation-only trip: only people who got this link from the organizer can see it.",
    megVip: "Not public yet: it opens to everyone on {nap}, but you can sign up now.",
    megNyit: "Open in the app",
    megLepes: "If you are installing the app now, tap this link again after registering. If the app does not open, update it.",
    megVipCim: "{nev} invites you to their VIP list",
    megVipSzoveg: "In the Aihoy! app you see their new trips before everyone else and get notified about them. You can leave at any time.",
    megNincsCim: "This invitation is no longer valid",
    megNincsSzoveg: "The organizer may have created a new link. Ask them for the latest one.",
    megNincsApp: "No app yet?",
    megVipHamar: "It opens to everyone soon, but you can sign up now.",
    tripKozosNote: 'they don\'t run this activity, they\'re booking it too. You book it together and share the cost.',
    tripPerBoat: '/ boat',
    tripOwnCost: "Pay your own way",
    tripOwnCostNote: "No fee: the organizer is looking for travel companions; everyone pays their own costs.",
    tripPerPersonNote: 'approx. {price} {sign}/person with a full boat',
    tripPerPersonShort: 'approx. {price} {sign}/person',
    tripCtaOpen: 'Open in the Aihoy! app',
    tripCtaOpenNote: 'Booking and messaging happen in the app.',
    tripCtaStarted: 'Current plans on Aihoy!',
    tripCtaStartedNote: 'This trip can no longer be booked.',
    tripFromPerPerson: 'from {price} {sign}/person',
    tripFromPerPersonShort: 'from {price} {sign}/person',
    tripTieredNote: 'The boat fee depends on how many of you there are: this is the best case, with a full boat.',
    tripPerVehicle: '/ vehicle', tripPerPersonUnit: '/ person', tripPerGroup: '/ group',
    tripPerPersonNoteLand: 'approx. {price} {sign}/person with a full group',
    tripTieredNoteLand: 'The price depends on group size: this is the best rate, with a full group.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'vehicles: max. {count}', tripStartsFrom: 'min. group: {count}',
    tripRouteDeparture: 'Setting off together', tripEndPoint: 'End point', tripRouteTravel: 'Getting there / back',
    tripOgFallback: 'Take a look at this trip on Aihoy!',
    tagNoSmoking: '🚭 non-smoking',
    tagChildFriendly: '👶 child-friendly',
    tagLicense: '📄 licence required',
    tagWomenOnly: '♀️ women only',
    tagWomenCap: '♀️ women guests only · male skipper',
    tagWomenOrg: '♀️ women guests only · male organizer',
    modeSkippered: 'Skippered trip',
    modeBareboat: 'Bareboat charter',
    modeCrewFinding: 'Looking for crew',
    modeCharterHost: 'Captain wanted',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: '4×4 off-road tour', modeMotorbike: 'Motorbike tour',
    modeCycling: 'Cycling trip', modeHiking: 'Hiking trip', modeWinter: 'Winter sports trip',
    actSailing: '⛵ Sailing', actDiving: '🤿 Diving', actSnorkeling: '🥽 Snorkelling',
    actFishing: '🎣 Fishing', actWhale: '🐋 Whale watching', actKayak: '🛶 Kayaking',
    actBeach: '🏖️ Beach', actCulture: '🏛️ Culture', actRuins: '🏺 Ruins',
    actHiking: '🥾 Hiking', actCycling: '🚴 Cycling', actFood: '🍽️ Food',
    actNightlife: '🎉 Nightlife', actBaby: '👶 With small children',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Walk', actMotorbike: '🏍️ Motorbiking', actOffroad: '🚙 Off-roading', actDrinks: '☕ Grab a drink', actWinter: '⛷️ Winter sports',
    actParty: '🎉 Party', actSurf: '🏄 Surfing', actWakeboard: '🏄 Wakeboarding',
  },
  hr: {
    learnMore: 'Što je Aihoy? → aihoy.app',
    privacy: 'Privatnost',
    goneTitleTrip: 'Ovaj izlet više nije dostupan',
    goneTitleWindow: 'Ovo dijeljenje više nije dostupno',
    goneBody: 'Možda je već prošao ili je dijeljenje povučeno. Aktualne planove pronađi u aplikaciji.',
    goneCta: 'Preuzmi Aihoy!',
    gonePageTitle: 'Više nije dostupno | Aihoy!',
    brandTagline: 'Jedrenje, posada i suputnici na Mediteranu i Jadranu.',
    windowWho: 'Putovanje · {name}',
    windowWhoFallback: 'Putovanje',
    windowSub: 'Putni prozor: tko će još biti ondje?',
    windowCta: 'Pridružujem se Aihoy!',
    windowCtaNote: 'U aplikaciji vidiš tko će još biti ondje u isto vrijeme.',
    windowOgFallback: 'Pogledaj na Aihoy!',
    tripStarted: 'Ovaj izlet je već krenuo',
    tripStartedShort: 'Već krenuo',
    tripFreeSeats: '{free} slobodnih mjesta od {cap}',
    tripFreeSeatsShort: '{free} slobodnih mjesta',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: 'Već idu: {going} · {free} slobodnih mjesta', tripFlexDays: '{days} dana, fleksibilan termin', tripOnMap: 'Otvori na karti',
    photoPrev: 'Prethodna fotografija', photoNext: 'Sljedeća fotografija', photoClose: 'Zatvori', photoOpen: 'Povećaj fotografiju', // 324
    appbanCim: "Ovo možeš vidjeti u aplikaciji", appbanSzoveg: "Detalji su u aplikaciji. Nakon instalacije ponovno dodirni ovaj link.", appbanTobbi: "Ostalo je u aplikaciji.", // 330 (145)
    fordAuto: "Automatski prijevod", fordEredeti: "Izvorni tekst", fordVissza: "Prijevod", // 332 (146)
    tripShare: 'Podijeli', tripCopyLink: 'Kopiraj poveznicu', tripCopied: 'Poveznica kopirana', // 321
    sziv: 'Sviđa mi se', szivDb: 'Oznaka „sviđa mi se”: {n}', // 355
    tripFull: 'Popunjeno',
    tripOrganizer: 'Organizator: {name}',
    tripInitiator: 'Pokretač: {name}', // 252 (128): közös foglalás
    tripKozos: 'Zajednička rezervacija',
    tripElo: 'Predbilježba', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'organizator bira između prijavljenih, prijava još ne rezervira mjesto.',
    tripEloAllas: 'prijavljeno {fo} / {max} · odluka: {nap}',
    tripEloZart: 'Prijave su zatvorene.',
    tripEloFelt: 'Uvjeti organizatora',
    tripEloHogyan: 'Prijava u aplikaciji, na stranici ture.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "Imaš poziv",
    megTura: "Imaš poziv na turu. Pojedinosti su u aplikaciji.",
    megZart: "Tura samo s pozivom: vide je samo oni kojima je organizator poslao ovu poveznicu.",
    megVip: "Još nije javna: za sve se otvara {nap}, a ti se možeš prijaviti već sada.",
    megNyit: "Otvori u aplikaciji",
    megLepes: "Ako aplikaciju tek instaliraš, nakon registracije ponovno dodirni ovu poveznicu. Ako se aplikacija ne otvori, ažuriraj je.",
    megVipCim: "{nev} te poziva na svoj VIP popis",
    megVipSzoveg: "U aplikaciji Aihoy! nove ture vidiš prije svih ostalih i dobivaš obavijest o njima. Možeš izaći kad god želiš.",
    megNincsCim: "Ovaj poziv više ne vrijedi",
    megNincsSzoveg: "Možda je organizator napravio novu poveznicu. Zatraži je od njega.",
    megNincsApp: "Još nemaš aplikaciju?",
    megVipHamar: "Uskoro se otvara za sve, a ti se možeš prijaviti već sada.",
    tripKozosNote: 'ne vodi on program, i on ga rezervira. Rezervirate zajedno i dijelite trošak.',
    tripPerBoat: '/ brod',
    tripOwnCost: "Svatko plaća svoje",
    tripOwnCostNote: "Bez naknade: organizator traži suputnike, svatko plaća svoje troškove.",
    tripPerPersonNote: 'cca. {price} {sign}/osobi uz puni brod',
    tripPerPersonShort: 'cca. {price} {sign}/osobi',
    tripCtaOpen: 'Otvori u Aihoy! aplikaciji',
    tripCtaOpenNote: 'Prijava i poruke idu preko aplikacije.',
    tripCtaStarted: 'Aktualni planovi na Aihoy!',
    tripCtaStartedNote: 'Na ovaj izlet više se nije moguće prijaviti.',
    tripFromPerPerson: 'od {price} {sign}/os.',
    tripFromPerPersonShort: 'od {price} {sign}/os.',
    tripTieredNote: 'Cijena broda ovisi o broju putnika: ovo je najpovoljnija cijena, uz pun brod.',
    tripPerVehicle: '/ vozilo', tripPerPersonUnit: '/ osoba', tripPerGroup: '/ grupa',
    tripPerPersonNoteLand: 'cca. {price} {sign}/osobi uz punu grupu',
    tripTieredNoteLand: 'Cijena ovisi o broju osoba: ovo je najpovoljnija cijena, uz punu grupu.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'vozila: najviše {count}', tripStartsFrom: 'najmanje sudionika: {count}',
    tripRouteDeparture: 'Zajednički polazak', tripEndPoint: 'Završna točka', tripRouteTravel: 'Put tamo / natrag',
    tripOgFallback: 'Pogledaj ovaj izlet na Aihoy!',
    tagNoSmoking: '🚭 nepušački',
    tagChildFriendly: '👶 prilagođeno djeci',
    tagLicense: '📄 potrebna dozvola',
    tagWomenOnly: '♀️ samo za žene',
    tagWomenCap: '♀️ samo žene kao gosti · skiper je muškarac',
    tagWomenOrg: '♀️ samo žene kao gosti · organizator je muškarac',
    modeSkippered: 'Izlet sa skiperom',
    modeBareboat: 'Najam broda bez skipera',
    modeCrewFinding: 'Traži posadu',
    modeCharterHost: 'Traži se kapetan',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: 'Izlet terencem', modeMotorbike: 'Moto izlet',
    modeCycling: 'Biciklistički izlet', modeHiking: 'Pješačka tura', modeWinter: 'Zimski sportski izlet',
    actSailing: '⛵ Jedrenje', actDiving: '🤿 Ronjenje', actSnorkeling: '🥽 Ronjenje na dah',
    actFishing: '🎣 Ribolov', actWhale: '🐋 Promatranje kitova', actKayak: '🛶 Kajak',
    actBeach: '🏖️ Plaža', actCulture: '🏛️ Kultura', actRuins: '🏺 Ruševine',
    actHiking: '🥾 Pješačenje', actCycling: '🚴 Biciklizam', actFood: '🍽️ Gastro',
    actNightlife: '🎉 Izlasci', actBaby: '👶 S malom djecom',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Šetnja', actMotorbike: '🏍️ Vožnja motorom', actOffroad: '🚙 Off-road', actDrinks: '☕ Na piće', actWinter: '⛷️ Zimski sportovi',
    actParty: '🎉 Party', actSurf: '🏄 Surfanje', actWakeboard: '🏄 Wakeboard',
  },
  el: {
    learnMore: 'Τι είναι το Aihoy; → aihoy.app',
    privacy: 'Απόρρητο',
    goneTitleTrip: 'Αυτή η εκδρομή δεν είναι πλέον διαθέσιμη',
    goneTitleWindow: 'Αυτή η κοινοποίηση δεν είναι πλέον διαθέσιμη',
    goneBody: 'Μπορεί να έχει ήδη πραγματοποιηθεί ή η κοινοποίηση να ανακλήθηκε. Θα βρεις τα τρέχοντα προγράμματα στην εφαρμογή.',
    goneCta: 'Κατέβασε το Aihoy!',
    gonePageTitle: 'Μη διαθέσιμο πλέον | Aihoy!',
    brandTagline: 'Ιστιοπλοΐα, πλήρωμα και συνταξιδιώτες στη Μεσόγειο και την Αδριατική.',
    windowWho: 'Το ταξίδι του/της {name}',
    windowWhoFallback: 'Ταξίδι',
    windowSub: 'Ταξιδιωτικό παράθυρο: ποιος άλλος θα είναι εκεί;',
    windowCta: 'Μπαίνω στο Aihoy!',
    windowCtaNote: 'Στην εφαρμογή βλέπεις ποιος άλλος θα βρίσκεται εκεί την ίδια περίοδο.',
    windowOgFallback: 'Ρίξε μια ματιά στο Aihoy!',
    tripStarted: 'Αυτή η εκδρομή έχει ήδη ξεκινήσει',
    tripStartedShort: 'Έχει ήδη ξεκινήσει',
    tripFreeSeats: '{free} ελεύθερες θέσεις από {cap}',
    tripFreeSeatsShort: '{free} ελεύθερες θέσεις',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: 'Ήδη πηγαίνουν: {going} · {free} ελεύθερες θέσεις', tripFlexDays: '{days} ημέρες, ευέλικτες ημερομηνίες', tripOnMap: 'Άνοιγμα στον χάρτη',
    photoPrev: 'Προηγούμενη φωτογραφία', photoNext: 'Επόμενη φωτογραφία', photoClose: 'Κλείσιμο', photoOpen: 'Μεγέθυνση φωτογραφίας', // 324
    appbanCim: "Αυτό μπορείς να το δεις στην εφαρμογή", appbanSzoveg: "Οι λεπτομέρειες είναι στην εφαρμογή. Μετά την εγκατάσταση πάτησε ξανά αυτόν τον σύνδεσμο.", appbanTobbi: "Τα υπόλοιπα στην εφαρμογή.", // 330 (145)
    fordAuto: "Αυτόματη μετάφραση", fordEredeti: "Αρχικό κείμενο", fordVissza: "Μετάφραση", // 332 (146)
    tripShare: 'Κοινοποίηση', tripCopyLink: 'Αντιγραφή συνδέσμου', tripCopied: 'Ο σύνδεσμος αντιγράφηκε', // 321
    sziv: 'Μου αρέσει', szivDb: '«Μου αρέσει»: {n}', // 355
    tripFull: 'Πλήρες',
    tripOrganizer: 'Διοργανωτής: {name}',
    tripInitiator: 'Συντονιστής: {name}', // 252 (128): közös foglalás
    tripKozos: 'Κοινή κράτηση',
    tripElo: 'Προεγγραφή', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'ο διοργανωτής επιλέγει από τις αιτήσεις, η αίτηση δεν κρατά ακόμη θέση.',
    tripEloAllas: '{fo} / {max} άτομα έκαναν αίτηση · απόφαση: {nap}',
    tripEloZart: 'Οι αιτήσεις έκλεισαν.',
    tripEloFelt: 'Οι όροι του διοργανωτή',
    tripEloHogyan: 'Αίτηση στην εφαρμογή, στη σελίδα της εκδρομής.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "Έχεις πρόσκληση",
    megTura: "Έχεις πρόσκληση σε μια εκδρομή. Οι λεπτομέρειες είναι στην εφαρμογή.",
    megZart: "Εκδρομή μόνο με πρόσκληση: τη βλέπουν μόνο όσοι έλαβαν αυτόν τον σύνδεσμο από τον διοργανωτή.",
    megVip: "Δεν είναι ακόμη δημόσια: ανοίγει για όλους στις {nap}, εσύ όμως μπορείς να δηλώσεις συμμετοχή από τώρα.",
    megNyit: "Άνοιγμα στην εφαρμογή",
    megLepes: "Αν εγκαθιστάς τώρα την εφαρμογή, μετά την εγγραφή πάτα ξανά αυτόν τον σύνδεσμο. Αν δεν ανοίγει, ενημέρωσέ την.",
    megVipCim: "Πρόσκληση στη λίστα VIP: {nev}",
    megVipSzoveg: "Στην εφαρμογή Aihoy! βλέπεις τις νέες εκδρομές πριν από όλους και λαμβάνεις ειδοποίηση. Μπορείς να φύγεις όποτε θέλεις.",
    megNincsCim: "Αυτή η πρόσκληση δεν ισχύει πια",
    megNincsSzoveg: "Ίσως ο διοργανωτής έφτιαξε νέο σύνδεσμο. Ζήτησέ του τον καινούργιο.",
    megNincsApp: "Δεν έχεις ακόμη την εφαρμογή;",
    megVipHamar: "Ανοίγει σύντομα για όλους, εσύ όμως μπορείς να δηλώσεις συμμετοχή από τώρα.",
    tripKozosNote: 'δεν διοργανώνει ο ίδιος το πρόγραμμα, το κλείνει κι αυτός. Το κλείνετε μαζί και μοιράζεστε το κόστος.',
    tripPerBoat: '/ σκάφος',
    tripOwnCost: "Ο καθένας πληρώνει τα δικά του",
    tripOwnCostNote: "Χωρίς χρέωση: ο διοργανωτής αναζητά συνταξιδιώτες· ο καθένας πληρώνει τα δικά του έξοδα.",
    tripPerPersonNote: 'περίπου {price} {sign}/άτομο με πλήρες σκάφος',
    tripPerPersonShort: 'περίπου {price} {sign}/άτομο',
    tripCtaOpen: 'Άνοιγμα στην εφαρμογή Aihoy!',
    tripCtaOpenNote: 'Η κράτηση και τα μηνύματα γίνονται στην εφαρμογή.',
    tripCtaStarted: 'Τρέχοντα προγράμματα στο Aihoy!',
    tripCtaStartedNote: 'Δεν είναι πλέον δυνατή η κράτηση σε αυτή την εκδρομή.',
    tripFromPerPerson: 'από {price} {sign}/άτομο',
    tripFromPerPersonShort: 'από {price} {sign}/άτομο',
    tripTieredNote: 'Η τιμή του σκάφους εξαρτάται από τον αριθμό των ατόμων: αυτή είναι η καλύτερη τιμή, με πλήρες σκάφος.',
    tripPerVehicle: '/ όχημα', tripPerPersonUnit: '/ άτομο', tripPerGroup: '/ ομάδα',
    tripPerPersonNoteLand: 'περίπου {price} {sign}/άτομο με πλήρη ομάδα',
    tripTieredNoteLand: 'Η τιμή εξαρτάται από τον αριθμό των ατόμων: αυτή είναι η καλύτερη τιμή, με πλήρη ομάδα.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'οχήματα: έως {count}', tripStartsFrom: 'ελάχιστη συμμετοχή: {count}',
    tripRouteDeparture: 'Κοινή αναχώρηση', tripEndPoint: 'Σημείο λήξης', tripRouteTravel: 'Μετάβαση / επιστροφή',
    tripOgFallback: 'Δες αυτό το πρόγραμμα στο Aihoy!',
    tagNoSmoking: '🚭 μη καπνιστές',
    tagChildFriendly: '👶 φιλικό για παιδιά',
    tagLicense: '📄 απαιτείται δίπλωμα',
    tagWomenOnly: '♀️ μόνο για γυναίκες',
    tagWomenCap: '♀️ μόνο γυναίκες επιβάτες · άνδρας καπετάνιος',
    tagWomenOrg: '♀️ μόνο γυναίκες συμμετέχουσες · άνδρας διοργανωτής',
    modeSkippered: 'Εκδρομή με καπετάνιο',
    modeBareboat: 'Ενοικίαση σκάφους χωρίς κυβερνήτη',
    modeCrewFinding: 'Αναζήτηση πληρώματος',
    modeCharterHost: 'Αναζήτηση καπετάνιου',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: 'Εκδρομή με 4×4', modeMotorbike: 'Εκδρομή με μοτοσυκλέτα',
    modeCycling: 'Ποδηλατική εκδρομή', modeHiking: 'Πεζοπορία', modeWinter: 'Εκδρομή χειμερινών σπορ',
    actSailing: '⛵ Ιστιοπλοΐα', actDiving: '🤿 Καταδύσεις', actSnorkeling: '🥽 Snorkeling',
    actFishing: '🎣 Ψάρεμα', actWhale: '🐋 Παρατήρηση φαλαινών', actKayak: '🛶 Καγιάκ',
    actBeach: '🏖️ Παραλία', actCulture: '🏛️ Πολιτισμός', actRuins: '🏺 Αρχαία ερείπια',
    actHiking: '🥾 Πεζοπορία', actCycling: '🚴 Ποδηλασία', actFood: '🍽️ Γαστρονομία',
    actNightlife: '🎉 Διασκέδαση', actBaby: '👶 Με μικρά παιδιά',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Βόλτα', actMotorbike: '🏍️ Βόλτα με μηχανή', actOffroad: '🚙 Off-road 4×4', actDrinks: '☕ Ένα ποτό', actWinter: '⛷️ Χειμερινά σπορ',
    actParty: '🎉 Πάρτι', actSurf: '🏄 Σέρφινγκ', actWakeboard: '🏄 Wakeboard',
  },
  pl: {
    learnMore: 'Czym jest Aihoy? → aihoy.app',
    privacy: 'Prywatność',
    goneTitleTrip: 'Ten rejs nie jest już dostępny',
    goneTitleWindow: 'To udostępnienie nie jest już dostępne',
    goneBody: 'Mógł się już odbyć albo udostępnienie zostało wycofane. Aktualne plany znajdziesz w aplikacji.',
    goneCta: 'Pobierz Aihoy!',
    gonePageTitle: 'Już niedostępne | Aihoy!',
    brandTagline: 'Żeglarstwo, załoga i towarzysze podróży na Morzu Śródziemnym i Adriatyku.',
    windowWho: 'Podróż · {name}',
    windowWhoFallback: 'Podróż',
    windowSub: 'Okno podróży: kto jeszcze tam będzie?',
    windowCta: 'Dołączam do Aihoy!',
    windowCtaNote: 'W aplikacji zobaczysz, kto jeszcze będzie tam w tym samym czasie.',
    windowOgFallback: 'Zobacz w Aihoy!',
    tripStarted: 'Ten rejs już wypłynął',
    tripStartedShort: 'Już wypłynął',
    tripFreeSeats: '{free} wolnych miejsc z {cap}',
    tripFreeSeatsShort: '{free} wolnych miejsc',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: 'Już jadą: {going} · {free} wolnych miejsc', tripFlexDays: '{days} dni, elastyczny termin', tripOnMap: 'Otwórz na mapie',
    photoPrev: 'Poprzednie zdjęcie', photoNext: 'Następne zdjęcie', photoClose: 'Zamknij', photoOpen: 'Powiększ zdjęcie', // 324
    appbanCim: "To zobaczysz w aplikacji", appbanSzoveg: "Szczegóły są w aplikacji. Po instalacji dotknij ponownie tego linku.", appbanTobbi: "Reszta w aplikacji.", // 330 (145)
    fordAuto: "Tłumaczenie automatyczne", fordEredeti: "Tekst oryginalny", fordVissza: "Tłumaczenie", // 332 (146)
    tripShare: 'Udostępnij', tripCopyLink: 'Kopiuj link', tripCopied: 'Link skopiowany', // 321
    sziv: 'Lubię to', szivDb: 'Polubienia: {n}', // 355
    tripFull: 'Komplet',
    tripOrganizer: 'Organizator: {name}',
    tripInitiator: 'Inicjator: {name}', // 252 (128): közös foglalás
    tripKozos: 'Wspólna rezerwacja',
    tripElo: 'Wstępne zgłoszenia', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'organizator wybiera spośród zgłoszonych, zgłoszenie nie rezerwuje jeszcze miejsca.',
    tripEloAllas: 'zgłoszeni: {fo} / {max} · decyzja: {nap}',
    tripEloZart: 'Zgłoszenia są zamknięte.',
    tripEloFelt: 'Warunki organizatora',
    tripEloHogyan: 'Zgłoszenie w aplikacji, na stronie wyprawy.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "Masz zaproszenie",
    megTura: "Masz zaproszenie na wyprawę. Szczegóły zobaczysz w aplikacji.",
    megZart: "Wyprawa tylko z zaproszeniem: widzą ją tylko osoby, które dostały ten link od organizatora.",
    megVip: "Jeszcze niepubliczna: dla wszystkich otworzy się {nap}, a Ty możesz zgłosić się już teraz.",
    megNyit: "Otwórz w aplikacji",
    megLepes: "Jeśli dopiero instalujesz aplikację, po rejestracji dotknij tego linku jeszcze raz. Jeśli aplikacja się nie otwiera, zaktualizuj ją.",
    megVipCim: "{nev} zaprasza Cię na swoją listę VIP",
    megVipSzoveg: "W aplikacji Aihoy! widzisz nowe wyprawy przed wszystkimi i dostajesz o nich powiadomienie. Możesz wyjść w każdej chwili.",
    megNincsCim: "To zaproszenie jest już nieważne",
    megNincsSzoveg: "Być może organizator utworzył nowy link. Poproś go o aktualny.",
    megNincsApp: "Nie masz jeszcze aplikacji?",
    megVipHamar: "Wkrótce otworzy się dla wszystkich, a Ty możesz zgłosić się już teraz.",
    tripKozosNote: 'nie prowadzi tego programu, sam też go rezerwuje. Rezerwujecie razem i dzielicie koszty.',
    tripPerBoat: '/ łódź',
    tripOwnCost: "Każdy płaci za siebie",
    tripOwnCostNote: "Bez opłat: organizator szuka towarzyszy podróży, każdy płaci za siebie.",
    tripPerPersonNote: 'ok. {price} {sign}/os. przy pełnej łodzi',
    tripPerPersonShort: 'ok. {price} {sign}/os.',
    tripCtaOpen: 'Otwórz w aplikacji Aihoy!',
    tripCtaOpenNote: 'Zgłoszenia i wiadomości w aplikacji.',
    tripCtaStarted: 'Aktualne plany w Aihoy!',
    tripCtaStartedNote: 'Na ten rejs nie można się już zapisać.',
    tripFromPerPerson: 'od {price} {sign}/os.',
    tripFromPerPersonShort: 'od {price} {sign}/os.',
    tripTieredNote: 'Cena łodzi zależy od liczby osób: to najkorzystniejsza cena, przy pełnej łodzi.',
    tripPerVehicle: '/ pojazd', tripPerPersonUnit: '/ osoba', tripPerGroup: '/ grupa',
    tripPerPersonNoteLand: 'ok. {price} {sign}/os. przy pełnej grupie',
    tripTieredNoteLand: 'Cena zależy od liczby osób: to najkorzystniejsza stawka, przy pełnej grupie.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'pojazdy: maks. {count}', tripStartsFrom: 'min. uczestników: {count}',
    tripRouteDeparture: 'Wspólny wyjazd', tripEndPoint: 'Punkt końcowy', tripRouteTravel: 'Dojazd / powrót',
    tripOgFallback: 'Zobacz ten rejs w Aihoy!',
    tagNoSmoking: '🚭 dla niepalących',
    tagChildFriendly: '👶 przyjazny dzieciom',
    tagLicense: '📄 wymagany patent',
    tagWomenOnly: '♀️ tylko dla kobiet',
    tagWomenCap: '♀️ goście: tylko kobiety · skipper mężczyzna',
    tagWomenOrg: '♀️ goście: tylko kobiety · organizator mężczyzna',
    modeSkippered: 'Rejs ze skipperem',
    modeBareboat: 'Czarter bez sternika',
    modeCrewFinding: 'Szuka załogi',
    modeCharterHost: 'Szukam kapitana',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: 'Wyprawa 4×4', modeMotorbike: 'Wyprawa motocyklowa',
    modeCycling: 'Wycieczka rowerowa', modeHiking: 'Wycieczka piesza', modeWinter: 'Wyjazd na sporty zimowe',
    actSailing: '⛵ Żeglarstwo', actDiving: '🤿 Nurkowanie', actSnorkeling: '🥽 Snorkeling',
    actFishing: '🎣 Wędkarstwo', actWhale: '🐋 Obserwacja wielorybów', actKayak: '🛶 Kajak',
    actBeach: '🏖️ Plaża', actCulture: '🏛️ Kultura', actRuins: '🏺 Ruiny',
    actHiking: '🥾 Wędrówki', actCycling: '🚴 Rower', actFood: '🍽️ Gastronomia',
    actNightlife: '🎉 Życie nocne', actBaby: '👶 Z małymi dziećmi',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Spacer', actMotorbike: '🏍️ Jazda motocyklem', actOffroad: '🚙 Off-road', actDrinks: '☕ Coś do picia', actWinter: '⛷️ Sporty zimowe',
    actParty: '🎉 Impreza', actSurf: '🏄 Surfing', actWakeboard: '🏄 Wakeboard',
  },
  de: {
    learnMore: 'Was ist Aihoy? → aihoy.app',
    privacy: 'Datenschutz',
    goneTitleTrip: 'Diese Tour ist nicht mehr verfügbar',
    goneTitleWindow: 'Diese Freigabe ist nicht mehr verfügbar',
    goneBody: 'Sie hat vielleicht schon stattgefunden, oder die Freigabe wurde zurückgezogen. Aktuelle Programme findest du in der App.',
    goneCta: 'Aihoy! herunterladen',
    gonePageTitle: 'Nicht mehr verfügbar | Aihoy!',
    brandTagline: 'Segeln, Crew und Reisebegleitung im Mittelmeer und in der Adria.',
    windowWho: 'Reise von {name}',
    windowWhoFallback: 'Reise',
    windowSub: 'Reisefenster: wer ist zur gleichen Zeit dort?',
    windowCta: 'Ich mache bei Aihoy! mit',
    windowCtaNote: 'In der App siehst du, wer sonst noch zur gleichen Zeit dort ist.',
    windowOgFallback: 'Schau es dir auf Aihoy! an.',
    tripStarted: 'Diese Tour ist bereits gestartet',
    tripStartedShort: 'Bereits gestartet',
    tripFreeSeats: '{free} freie Plätze von {cap}',
    tripFreeSeatsShort: '{free} freie Plätze',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: 'Schon dabei: {going} · {free} freie Plätze', tripFlexDays: '{days} Tage, flexibler Termin', tripOnMap: 'Auf der Karte öffnen',
    photoPrev: 'Vorheriges Foto', photoNext: 'Nächstes Foto', photoClose: 'Schließen', photoOpen: 'Foto vergrößern', // 324
    appbanCim: "Das kannst du in der App ansehen", appbanSzoveg: "Die Details findest du in der App. Tippe nach der Installation noch einmal auf diesen Link.", appbanTobbi: "Der Rest steht in der App.", // 330 (145)
    fordAuto: "Automatische Übersetzung", fordEredeti: "Originaltext", fordVissza: "Übersetzung", // 332 (146)
    tripShare: 'Teilen', tripCopyLink: 'Link kopieren', tripCopied: 'Link kopiert', // 321
    sziv: 'Gefällt mir', szivDb: 'Gefällt {n} Leuten', // 355
    tripFull: 'Ausgebucht',
    tripOrganizer: 'Veranstalter: {name}',
    tripInitiator: 'Initiator: {name}', // 252 (128): közös foglalás
    tripKozos: 'Gemeinsam buchen',
    tripElo: 'Voranmeldung', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'der Veranstalter wählt aus den Anmeldungen aus, eine Voranmeldung reserviert noch keinen Platz.',
    tripEloAllas: '{fo} / {max} Personen angemeldet · Entscheidung: {nap}',
    tripEloZart: 'Die Anmeldung ist geschlossen.',
    tripEloFelt: 'Bedingungen des Veranstalters',
    tripEloHogyan: 'Anmeldung in der App, auf der Seite der Tour.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "Du hast eine Einladung",
    megTura: "Du bist zu einer Tour eingeladen. Die Details siehst du in der App.",
    megZart: "Tour nur mit Einladung: Sie sehen nur Personen, denen der Veranstalter diesen Link geschickt hat.",
    megVip: "Noch nicht öffentlich: Für alle öffnet sie am {nap}, du kannst dich schon jetzt anmelden.",
    megNyit: "In der App öffnen",
    megLepes: "Wenn du die App jetzt installierst, tippe nach der Registrierung noch einmal auf diesen Link. Öffnet sich die App nicht, aktualisiere sie.",
    megVipCim: "{nev} lädt dich auf die VIP-Liste ein",
    megVipSzoveg: "In der Aihoy! App siehst du neue Touren vor allen anderen und wirst darüber benachrichtigt. Du kannst jederzeit austreten.",
    megNincsCim: "Diese Einladung ist nicht mehr gültig",
    megNincsSzoveg: "Vielleicht hat der Veranstalter einen neuen Link erstellt. Frag ihn nach dem aktuellen.",
    megNincsApp: "Noch keine App?",
    megVipHamar: "Sie öffnet bald für alle, du kannst dich schon jetzt anmelden.",
    tripKozosNote: 'diese Person veranstaltet das Programm nicht, sondern bucht es selbst. Ihr bucht gemeinsam und teilt die Kosten.',
    tripPerBoat: '/ Boot',
    tripOwnCost: "Auf eigene Kosten",
    tripOwnCostNote: "Keine Gebühr: der Organisator sucht Reisebegleitung, jeder zahlt seine eigenen Kosten.",
    tripPerPersonNote: 'ca. {price} {sign}/Person bei vollem Boot',
    tripPerPersonShort: 'ca. {price} {sign}/Person',
    tripCtaOpen: 'In der Aihoy!-App öffnen',
    tripCtaOpenNote: 'Buchung und Nachrichten laufen über die App.',
    tripCtaStarted: 'Aktuelle Programme auf Aihoy!',
    tripCtaStartedNote: 'Für diese Tour ist keine Anmeldung mehr möglich.',
    tripFromPerPerson: 'ab {price} {sign}/Person',
    tripFromPerPersonShort: 'ab {price} {sign}/Person',
    tripTieredNote: 'Der Bootspreis hängt von der Personenzahl ab: das ist der günstigste Fall, bei vollem Boot.',
    tripPerVehicle: '/ Fahrzeug', tripPerPersonUnit: '/ Person', tripPerGroup: '/ Gruppe',
    tripPerPersonNoteLand: 'ca. {price} {sign}/Person bei voller Gruppe',
    tripTieredNoteLand: 'Der Preis hängt von der Gruppengröße ab: dies ist der günstigste Preis bei voller Gruppe.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'Fahrzeuge: max. {count}', tripStartsFrom: 'Mindestteilnehmer: {count}',
    tripRouteDeparture: 'Gemeinsamer Start', tripEndPoint: 'Endpunkt', tripRouteTravel: 'Hin- / Rückreise',
    tripOgFallback: 'Sieh dir dieses Programm auf Aihoy! an.',
    tagNoSmoking: '🚭 Nichtraucher',
    tagChildFriendly: '👶 kinderfreundlich',
    tagLicense: '📄 Führerschein erforderlich',
    tagWomenOnly: '♀️ nur für Frauen',
    tagWomenCap: '♀️ nur weibliche Gäste · männlicher Skipper',
    tagWomenOrg: '♀️ nur weibliche Gäste · männlicher Veranstalter',
    modeSkippered: 'Tour mit Skipper',
    modeBareboat: 'Bootscharter ohne Skipper',
    modeCrewFinding: 'Sucht Crew',
    modeCharterHost: 'Skipper gesucht',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: 'Geländewagen-Tour', modeMotorbike: 'Motorradtour',
    modeCycling: 'Radtour', modeHiking: 'Wanderung', modeWinter: 'Wintersport-Tour',
    actSailing: '⛵ Segeln', actDiving: '🤿 Tauchen', actSnorkeling: '🥽 Schnorcheln',
    actFishing: '🎣 Angeln', actWhale: '🐋 Walbeobachtung', actKayak: '🛶 Kajak',
    actBeach: '🏖️ Strand', actCulture: '🏛️ Kultur', actRuins: '🏺 Ruinen',
    actHiking: '🥾 Wandern', actCycling: '🚴 Radfahren', actFood: '🍽️ Kulinarik',
    actNightlife: '🎉 Nachtleben', actBaby: '👶 Mit Kleinkindern',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Spaziergang', actMotorbike: '🏍️ Motorradfahren', actOffroad: '🚙 Offroad', actDrinks: '☕ Etwas trinken', actWinter: '⛷️ Wintersport',
    actParty: '🎉 Party', actSurf: '🏄 Surfen', actWakeboard: '🏄 Wakeboard',
  },
  it: {
    learnMore: "Cos'è Aihoy? → aihoy.app",
    privacy: 'Privacy',
    goneTitleTrip: 'Questa gita non è più disponibile',
    goneTitleWindow: 'Questa condivisione non è più disponibile',
    goneBody: 'Potrebbe essersi già svolta, oppure la condivisione è stata revocata. Trovi i programmi attuali nell\'app.',
    goneCta: 'Scarica Aihoy!',
    gonePageTitle: 'Non più disponibile | Aihoy!',
    brandTagline: 'Vela, equipaggio e compagni di viaggio nel Mediterraneo e nell\'Adriatico.',
    windowWho: 'Il viaggio di {name}',
    windowWhoFallback: 'Viaggio',
    windowSub: 'Finestra di viaggio: chi altro ci sarà?',
    windowCta: 'Mi unisco ad Aihoy!',
    windowCtaNote: "Nell'app vedi chi altro ci sarà nello stesso periodo.",
    windowOgFallback: 'Dai un\'occhiata su Aihoy!',
    tripStarted: 'Questa gita è già partita',
    tripStartedShort: 'Già partita',
    tripFreeSeats: '{free} posti liberi su {cap}',
    tripFreeSeatsShort: '{free} posti liberi',
    // 241: már menők, rugalmas ablak, térkép
    tripGoingFree: 'Già iscritti: {going} · {free} posti liberi', tripFlexDays: '{days} giorni, date flessibili', tripOnMap: 'Apri sulla mappa',
    photoPrev: 'Foto precedente', photoNext: 'Foto successiva', photoClose: 'Chiudi', photoOpen: 'Ingrandisci foto', // 324
    appbanCim: "Puoi vederlo nell'app", appbanSzoveg: "I dettagli sono nell'app. Dopo l'installazione tocca di nuovo questo link.", appbanTobbi: "Il resto è nell'app.", // 330 (145)
    fordAuto: "Traduzione automatica", fordEredeti: "Testo originale", fordVissza: "Traduzione", // 332 (146)
    tripShare: 'Condividi', tripCopyLink: 'Copia link', tripCopied: 'Link copiato', // 321
    sziv: 'Mi piace', szivDb: 'Piace a {n} persone', // 355
    tripFull: 'Al completo',
    tripOrganizer: 'Organizzatore: {name}',
    tripInitiator: 'Promotore: {name}', // 252 (128): közös foglalás
    tripKozos: 'Prenotazione condivisa',
    tripElo: 'Pre-iscrizione', // 348 (154): a szervező választ a jelentkezőkből
    tripEloNote: 'l\'organizzatore sceglie tra le candidature, candidarsi non riserva ancora un posto.',
    tripEloAllas: '{fo} / {max} persone candidate · decisione: {nap}',
    tripEloZart: 'Le candidature sono chiuse.',
    tripEloFelt: 'Le condizioni dell\'organizzatore',
    tripEloHogyan: 'Candidatura nell\'app, sulla pagina del tour.',
    // 349 (155): meghívó link — aihoy.app/m/<kód>
    megCim: "Hai un invito",
    megTura: "Hai un invito a un tour. I dettagli sono nell'app.",
    megZart: "Tour solo su invito: lo vede solo chi ha ricevuto questo link dall'organizzatore.",
    megVip: "Non è ancora pubblico: si apre a tutti il {nap}, ma tu puoi iscriverti già ora.",
    megNyit: "Apri nell'app",
    megLepes: "Se installi l'app adesso, dopo la registrazione tocca di nuovo questo link. Se l'app non si apre, aggiornala.",
    megVipCim: "{nev} ti invita nella sua lista VIP",
    megVipSzoveg: "Nell'app Aihoy! vedi i nuovi tour prima di tutti gli altri e ricevi una notifica. Puoi uscire quando vuoi.",
    megNincsCim: "Questo invito non è più valido",
    megNincsSzoveg: "Forse l'organizzatore ha creato un nuovo link. Chiedigli quello aggiornato.",
    megNincsApp: "Non hai ancora l'app?",
    megVipHamar: "Si apre presto a tutti, ma tu puoi iscriverti già ora.",
    tripKozosNote: 'chi l\'ha pubblicata non organizza l\'attività, la prenota anche lui. La prenotate insieme e dividete la spesa.',
    tripPerBoat: '/ barca',
    tripOwnCost: "Ognuno paga per sé",
    tripOwnCostNote: "Nessuna quota: l'organizzatore cerca compagni di viaggio, ognuno paga le proprie spese.",
    tripPerPersonNote: 'circa {price} {sign}/persona a barca piena',
    tripPerPersonShort: 'circa {price} {sign}/persona',
    tripCtaOpen: "Apri nell'app Aihoy!",
    tripCtaOpenNote: "Prenotazioni e messaggi avvengono nell'app.",
    tripCtaStarted: 'Programmi attuali su Aihoy!',
    tripCtaStartedNote: 'Non è più possibile iscriversi a questa gita.',
    tripFromPerPerson: 'da {price} {sign}/persona',
    tripFromPerPersonShort: 'da {price} {sign}/persona',
    tripTieredNote: 'Il prezzo della barca dipende dal numero di persone: questo è il caso migliore, a barca piena.',
    tripPerVehicle: '/ veicolo', tripPerPersonUnit: '/ persona', tripPerGroup: '/ gruppo',
    tripPerPersonNoteLand: 'circa {price} {sign}/persona a gruppo completo',
    tripTieredNoteLand: 'Il prezzo dipende dal numero di persone: questa è la tariffa migliore, a gruppo completo.',
    // 164 (98): jármű-keret, minimumlétszám, útvonal — az app szövegeivel egyezően
    tripMaxVehicles: 'veicoli: max. {count}', tripStartsFrom: 'minimo partecipanti: {count}',
    tripRouteDeparture: 'Partenza insieme', tripEndPoint: 'Punto di arrivo', tripRouteTravel: 'Andata / ritorno',
    tripOgFallback: 'Guarda questo programma su Aihoy!',
    tagNoSmoking: '🚭 non fumatori',
    tagChildFriendly: '👶 adatto ai bambini',
    tagLicense: '📄 patente richiesta',
    tagWomenOnly: '♀️ solo donne',
    tagWomenCap: '♀️ solo ospiti donne · skipper uomo',
    tagWomenOrg: '♀️ solo ospiti donne · organizzatore uomo',
    modeSkippered: 'Gita con skipper',
    modeBareboat: 'Noleggio barca senza skipper',
    modeCrewFinding: 'Cerca equipaggio',
    modeCharterHost: 'Cercasi capitano',
    // 163: szárazföldi (TerrAihoy!) túratípusok — az app szövegeivel egyezően
    modeOffroad: 'Tour in fuoristrada', modeMotorbike: 'Tour in moto',
    modeCycling: 'Tour in bici', modeHiking: 'Escursione a piedi', modeWinter: 'Gita sulla neve',
    actSailing: '⛵ Vela', actDiving: '🤿 Immersioni', actSnorkeling: '🥽 Snorkeling',
    actFishing: '🎣 Pesca', actWhale: '🐋 Avvistamento balene', actKayak: '🛶 Kayak',
    actBeach: '🏖️ Spiaggia', actCulture: '🏛️ Cultura', actRuins: '🏺 Rovine',
    actHiking: '🥾 Escursioni', actCycling: '🚴 Ciclismo', actFood: '🍽️ Gastronomia',
    actNightlife: '🎉 Vita notturna', actBaby: '👶 Con bambini piccoli',
    // 2026-11-16: TerrAihoy-tevékenységek (az app 156-os buildjétől)
    actWalking: '🚶 Passeggiata', actMotorbike: '🏍️ Giro in moto', actOffroad: '🚙 Fuoristrada', actDrinks: '☕ Bere qualcosa', actWinter: '⛷️ Sport invernali',
    actParty: '🎉 Festa', actSurf: '🏄 Surf', actWakeboard: '🏄 Wakeboard',
  },
};

/**
 * Fordítás-lekérő. Ismeretlen kulcsnál MAGÁT A KULCSOT adja vissza (nem dob,
 * nem tüntet el semmit) — így egy elfelejtett fordítás látható hiba lesz, nem
 * néma üres string. Ismeretlen nyelvnél angolra esik vissza.
 */
export function t(lang, key, params) {
  const table = DICT[lang] || DICT[DEFAULT_LANG];
  const raw = table[key] ?? DICT[DEFAULT_LANG][key] ?? key;
  if (!params) return raw;
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => `${params[k] ?? ''}`);
}

/** Tevékenység-kulcs (DB-érték) → lefordított címke. Ismeretlen kulcs marad nyersen. */
export function activityLabel(lang, key) {
  const map = {
    sailing: 'actSailing', diving: 'actDiving', snorkeling: 'actSnorkeling',
    fishing: 'actFishing', whale: 'actWhale', kayak: 'actKayak',
    beach: 'actBeach', culture: 'actCulture', ruins: 'actRuins',
    hiking: 'actHiking', cycling: 'actCycling', food: 'actFood',
    nightlife: 'actNightlife', baby: 'actBaby',
    // 2026-11-16: TerrAihoy (szárazföldi mód) — az app 156-os buildjétől választhatók.
    walking: 'actWalking', motorbike: 'actMotorbike', offroad4x4: 'actOffroad',
    drinks: 'actDrinks',
    // 2026-11-29: téli sport (az app 164-es buildjétől)
    winter_sports: 'actWinter',
    // Régi értékek: már nem választhatók az appban, de meglévő sorokban
    // még szerepelhetnek. Megtartva, hogy azok se essenek vissza nyers kulcsra.
    party: 'actParty', surf: 'actSurf', wakeboard: 'actWakeboard',
  };
  const dictKey = map[key];
  return dictKey ? t(lang, dictKey) : key;
}

/** trips.trip_mode → lefordított címke. Ismeretlen mód → üres (a hívó elhagyja a sort). */
export function modeLabel(lang, mode) {
  const map = {
    skippered: 'modeSkippered',
    bareboat: 'modeBareboat',
    crew_finding: 'modeCrewFinding',
    charter_host: 'modeCharterHost',
    // 163: szárazföld
    offroad4x4: 'modeOffroad',
    motorbike: 'modeMotorbike',
    cycling: 'modeCycling',
    hiking: 'modeHiking',
    // 2026-11-29: téli sporttúra (164)
    winter_sports: 'modeWinter',
  };
  const dictKey = map[mode];
  return dictKey ? t(lang, dictKey) : '';
}

/** 163: szárazföldi (TerrAihoy!) túra-e — a trips.trip_mode alapján. */
export function isLandMode(mode) {
  return ['offroad4x4', 'motorbike', 'cycling', 'hiking', 'winter_sports'].includes(mode);
}

/**
 * 322–323: festett alapkép a fotó nélküli túrákhoz, típusonként (ugyanazok a képek, mint az appban:
 * lib/widgets/tura_alapkep.dart). meret: 800 | 1280 (webp, relatív cím) · 'og' (1200×630 jpg, teljes cím
 * a megosztási előnézethez). Új típusnál itt, az /img mappában és az appban is kell kép.
 */
const TURA_RAJZOK = ['skippered', 'bareboat', 'crew_finding', 'charter_host',
  'offroad4x4', 'motorbike', 'cycling', 'hiking', 'winter_sports'];
export function turaRajz(mode, meret, land = isLandMode(mode)) {
  const tipus = TURA_RAJZOK.includes(mode) ? mode : land ? 'hiking' : 'skippered';
  return meret === 'og'
    ? `https://aihoy.app/img/tura-${tipus}-og.jpg`
    : `/img/tura-${tipus}-${meret}.webp`;
}

/** 348: jsonb-t visszaadó függvény hívása (a callRpc a táblát visszaadókhoz való). */
export async function rpcJson(env, fn, body) {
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

/**
 * Supabase RPC hívás. Hibát NEM nyel el némán: a hívó dönt, mit csinál vele.
 */
export async function callRpc(env, fnName, body) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY;

  if (!url || !key) {
    // Ez konfigurációs hiba, nem felhasználói. Legyen egyértelmű a logban.
    throw new Error(
      'Hiányzó SUPABASE_URL vagy SUPABASE_ANON_KEY környezeti változó.'
    );
  }

  const res = await fetch(`${url}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`RPC ${fnName} hiba: ${res.status} ${await res.text()}`);
  }

  const rows = await res.json();
  // A két RPC RETURNS TABLE — tömböt ad vissza. Üres tömb = nincs/lejárt.
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

/** HTML-escape. Minden felhasználói szöveg ezen megy át. */
export function esc(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 241: a túraleírás KÖNNYŰ formázása — ugyanaz a jelölés, mint az appban (leiras_formazas.dart):
 *   „# ” sor elején = nagy cím · „## ” = kisebb cím · „- ” vagy „• ” = felsorolás · **szöveg** = félkövér.
 * Előbb MINDENT escape-elünk, és csak utána rakjuk rá a saját, fix jelöléseinket — a szervező szövegéből
 * így semmilyen HTML nem juthat át. Ami nem jelölés, az sima szöveg marad (a régi leírások változatlanok).
 */
export function leirasHtml(text) {
  const sorok = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const kiemel = (x) => esc(x).replace(/\*\*(\S(?:[^*]*?\S)?)\*\*/g, '<strong>$1</strong>');
  const ki = [];
  let bek = [];
  let lista = [];
  const zarBek = () => { if (bek.length) { ki.push(`<p>${bek.join('<br>')}</p>`); bek = []; } };
  const zarLista = () => { if (lista.length) { ki.push(`<ul>${lista.map((l) => `<li>${l}</li>`).join('')}</ul>`); lista = []; } };
  for (const nyers of sorok) {
    const sor = nyers.replace(/\s+$/, '');
    let m;
    if (!sor.trim()) { zarBek(); zarLista(); continue; }
    if ((m = sor.match(/^##\s+(.+)$/))) { zarBek(); zarLista(); ki.push(`<div class="d-h2">${kiemel(m[1])}</div>`); continue; }
    if ((m = sor.match(/^#\s+(.+)$/))) { zarBek(); zarLista(); ki.push(`<div class="d-h1">${kiemel(m[1])}</div>`); continue; }
    if ((m = sor.match(/^\s*[-•]\s+(.+)$/))) { zarBek(); lista.push(kiemel(m[1])); continue; }
    zarLista();
    bek.push(kiemel(sor));
  }
  zarBek(); zarLista();
  return ki.join('');
}

/** Szöveg rövidítése szóhatáron — OG-leíráshoz és alcímhez. */
export function clip(s, max) {
  if (!s) return '';
  const t = String(s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut) + '…';
}

/**
 * Dátumformázás. A timestamptz mezőket NYERSEN olvassuk (nem toLocaleString),
 * mert az app a túra helyszínének faliidejét tárolja UTC-nek álcázva — a nyers
 * olvasás adja vissza pontosan azt, amit a szervező beírt, és amit az appban is
 * lát mindenki. (Lásd a 2026-08-04-i vizsgálatot.)
 *
 * A számformátum SZÁNDÉKOSAN nyelvfüggetlen (ÉÉÉÉ. HH. NN.): a hónapnevek
 * lefordítása itt új hibalehetőség lenne (7 nyelv × 12 hónap), a számot
 * viszont mindenki érti, és a sorrend egyértelmű.
 */
export function fmtDateTime(iso) {
  if (!iso) return '';
  const m = String(iso).match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/
  );
  if (!m) return '';
  return `${m[1]}. ${m[2]}. ${m[3]}. ${m[4]}:${m[5]}`;
}

/** Csak dátum (date oszlopokhoz: date_from / date_to). */
export function fmtDate(iso) {
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[1]}. ${m[2]}. ${m[3]}.`;
}

// ── Vonalas ikonok (Lucide, ISC licenc) ─────────────────────────────────────
// A sorok és címkék ikonjai. Belső, fix jelölők — nem felhasználói szöveg,
// ezért nem mennek át az esc()-en.
const ICONS = {
  sziv: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>', // 355
  share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  compass: '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  building: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  // 164: jármű-keret és útvonal sorai
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  lakat: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', // 349
  anchor: '<path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/>',
  // 348: előjelentkezés (Lucide user-check)
  valaszt: '<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  // 252: közös foglalás (Lucide handshake)
  handshake: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
};

/**
 * 241: térkép-link egy HELYNÉVRE (nem koordinátára — a koordináta a weben nem megy ki).
 * A Google Térkép keresője nyílik a névvel; a felhasználó szövege URL-kódolva megy.
 */
export function mapUrl(place) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(String(place || '').trim());
}

/** Ikon inline SVG-ként. Ismeretlen név → üres string. */
export function icon(name) {
  const body = ICONS[name];
  return body
    ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
    : '';
}

/**
 * 355 (159): SZÍV — belépés nélkül nyomható. A szám csak 5-től látszik (a szerver adja), név soha.
 * A gomb rejtve megy ki, a script teszi láthatóvá (JavaScript nélkül nem működne). `felirat`: szöveggel együtt (a túra lapján).
 */
export function szivGomb(lang, id, db, { oszt = '', felirat = false } = {}) {
  const n = Number(db) > 0 ? Number(db) : 0;
  const hany = n ? t(lang, 'szivDb', { n }) : '';
  return `<button type="button" hidden class="sziv ${oszt}" data-sziv="${esc(id)}" data-hany="${esc(t(lang, 'szivDb', { n: '#' }))}" aria-pressed="false" aria-label="${esc(t(lang, 'sziv'))}" title="${esc(hany || t(lang, 'sziv'))}">${icon('sziv')}${felirat ? `<span>${esc(t(lang, 'sziv'))}</span>` : ''}<b class="sziv-db"${n ? '' : ' hidden'}>${n || ''}</b></button>`;
}

export const SZIV_CSS = `
.sziv[hidden],.sziv-db[hidden]{display:none!important}
button.sziv .ic{color:#FF7A8E;transition:transform .25s cubic-bezier(.3,1.6,.6,1)}
button.sziv[aria-pressed="true"] .ic{fill:currentColor;color:#FF5C76}
.sziv.dob .ic{transform:scale(1.35)}
.sziv-db{font-weight:700;font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.sziv .ic{transition:none}.sziv.dob .ic{transform:none}}`;

/** A böngésző túránként egy véletlen jelet jegyez meg (localStorage `aihoy_sziv`): ettől marad piros, és ettől vonható vissza. */
export const SZIV_JS = `<script>(function(){var gs=[].slice.call(document.querySelectorAll('[data-sziv]'));if(!gs.length||!window.fetch||!window.crypto||!crypto.getRandomValues)return;
var K='aihoy_sziv',T={};try{T=JSON.parse(localStorage.getItem(K))||{};}catch(e){}
function ment(){try{var k=Object.keys(T);while(k.length>300)delete T[k.shift()];localStorage.setItem(K,JSON.stringify(T));}catch(e){}}
function uj(){var b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;return [].map.call(b,function(x,i){return([4,6,8,10].indexOf(i)>-1?'-':'')+('0'+x.toString(16)).slice(-2);}).join('');}
function mind(id,f){gs.forEach(function(g){if(g.getAttribute('data-sziv')===id)f(g);});}
function jel(id,be){mind(id,function(g){g.setAttribute('aria-pressed',be?'true':'false');});}
function szam(id,n){mind(id,function(g){var s=g.querySelector('.sziv-db');s.textContent=n||'';s.hidden=!n;g.title=n?g.getAttribute('data-hany').replace('#',n):g.getAttribute('aria-label');});}
var fut={};gs.forEach(function(g){var id=g.getAttribute('data-sziv');g.hidden=false;if(T[id])g.setAttribute('aria-pressed','true');
g.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();if(fut[id])return;fut[id]=true;var be=!T[id],j=T[id]||uj();
if(be){T[id]=j;g.classList.add('dob');setTimeout(function(){g.classList.remove('dob');},180);}else delete T[id];ment();jel(id,be);
fetch('/api/sziv',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,jel:j,be:be}),keepalive:true}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){fut[id]=false;szam(id,d.db);}).catch(function(){fut[id]=false;if(be)delete T[id];else T[id]=j;ment();jel(id,!be);});});});})();</script>`;

/**
 * Címke-szövegből leveszi a vezető emojit (a szótárban és az app
 * tevékenység-címkéiben megmaradnak, a weboldal vonalas stílusa miatt
 * itt nem jelennek meg). Csak az elejéről vág, a szöveg többi része marad.
 */
/** 334 (147): a „csak nőknek” címke; ha férfi vezeti a túrát, azt is kiírja (a szerver mondja meg, ki vezeti). */
export function nokCimke(lang, ferfiVezeti, mode) {
  return t(lang, !ferfiVezeti ? 'tagWomenOnly' : isLandMode(mode) ? 'tagWomenOrg' : 'tagWomenCap');
}

export function plainLabel(s) {
  return String(s ?? '').replace(/^(?:[\p{Extended_Pictographic}♀♂️‍]+\s*)+/u, '');
}

const CSS = `
/* 274: a mód-kapcsoló ezen a lapon a színeket váltja (Vízen: tenger, Szárazföldön: TerrAihoy) */
html{--t-bg:#0A1628;--t-k:#13233A;--t-k2:#0E1C30;--t-k3:#06131F;--t-k4:#0F2A33;--t-acc:#3BAE9F;--t-acc-rgb:59,174,159;--t-acc-e:#147A71;--t-acc-h:#106B63;--t-tint:6,14,26;--t-k-rgb:19,35,58;--t-tx:#EAF1F5;--t-tx2:#D5E0E8;--t-h:#C9D5DE;--t-hh:#9BAFC0;--t-hh2:#8BA0B3;--t-hh3:#93A7B8;--t-hh4:#6B8196}
html[data-mod="fold"]{--t-bg:#12160D;--t-k:#1E2416;--t-k2:#181D11;--t-k3:#0D1009;--t-k4:#232B16;--t-acc:#B0C96C;--t-acc-rgb:176,201,108;--t-acc-e:#5E7A2E;--t-acc-h:#4F6826;--t-tint:14,18,10;--t-k-rgb:30,36,22;--t-tx:#F0F2E8;--t-tx2:#E1E6D5;--t-h:#D2D8C4;--t-hh:#AAB39A;--t-hh2:#9DA68C;--t-hh3:#A3AC93;--t-hh4:#7D866C}
body{transition:background-color .35s}
  *{box-sizing:border-box;margin:0;padding:0}
  body{
    background:var(--t-bg);color:var(--t-tx);
    font-family:'Outfit',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
    -webkit-font-smoothing:antialiased;
    line-height:1.55;min-height:100vh;
    display:flex;flex-direction:column;align-items:center;
    padding:0 0 48px;position:relative;isolation:isolate;
  }
  /* Arculati fotósáv a lap tetején, lefelé a háttérbe olvad. */
  body::before{
    content:'';position:absolute;left:0;right:0;top:0;height:300px;z-index:-1;
    background:
      linear-gradient(180deg,rgba(var(--t-tint),.55) 0%,rgba(var(--t-tint),.7) 55%,var(--t-bg) 100%),
      url('/img/hero-1280.webp') center 40%/cover no-repeat;
  }
  .wrap{width:100%;max-width:592px;padding:24px 16px 0}
  .fejlec{align-self:stretch}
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
/* 341: nyelvválasztó a túra és az utazási ablak oldalán (JavaScript nélkül is működik) */
.nyv{position:relative}
.nyv summary{height:44px!important;gap:6px;cursor:pointer;list-style:none;-webkit-tap-highlight-color:transparent}
.nyv summary::-webkit-details-marker{display:none}
.nyv summary::after{content:'';width:7px;height:7px;margin-top:-4px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}
.nyv[open] summary::after{margin-top:3px;transform:rotate(225deg)}
.nyv summary:focus-visible,.nyv-l a:focus-visible{outline:2px solid var(--fej-acc);outline-offset:2px}
.nyv-l{position:absolute;right:0;top:calc(100% + 8px);z-index:30;min-width:164px;padding:6px;border-radius:16px;background:#0F2036;border:1px solid rgba(255,255,255,.16);box-shadow:0 18px 44px rgba(0,0,0,.5)}
.nyv-l a{display:flex;align-items:center;min-height:44px;padding:0 14px;border-radius:11px;color:#EAF1F5;text-decoration:none;font-size:15px;font-weight:500}
.nyv-l a:hover{background:rgba(255,255,255,.08)}
.nyv-l a[aria-current]{background:rgba(255,255,255,.1);font-weight:700}
@media (max-width:1020px){.fejlec{flex-wrap:wrap;row-gap:2px}.fomenu{order:3;width:100%;margin:0;gap:20px;font-size:14.5px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.fomenu::-webkit-scrollbar{display:none}}
@media (max-width:700px){.fejlec{padding:9px 14px;gap:10px}.fejlec .brand-logo{width:54px;height:54px;border-radius:14px;margin:-4px 0 -10px}.modkapcs{height:40px}.modkapcs button{padding:0 11px}.modkapcs button span{display:none}}
.logo-nagy{position:absolute;left:14px;top:calc(100% + 14px);width:300px;height:300px;border-radius:32px;background:#0A1628 var(--logo512) center/cover;border:3px solid #fff;box-shadow:0 30px 80px rgba(0,0,0,.6);opacity:0;visibility:hidden;transform:scale(.22) rotate(-4deg);transform-origin:40px -50px;transition:opacity .2s,transform .3s cubic-bezier(.2,.8,.2,1),visibility .3s;pointer-events:none;z-index:40}
@media (hover:hover){.fejlec:has(.brand-logo:hover) .logo-nagy{opacity:1;visibility:visible;transform:none}}
.fejlec.nyitva .logo-nagy{opacity:1;visibility:visible;transform:none;pointer-events:auto}
@media (max-width:700px){.logo-nagy{left:10px;width:min(280px,78vw);height:min(280px,78vw)}}
  .card{
    background:var(--t-k);border:1px solid rgba(234,241,245,.09);border-radius:20px;
    overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.35);
  }
  .hero{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:var(--t-k2)}
  .body{padding:22px}
  h1{font-family:'Archivo',system-ui,sans-serif;font-size:25px;font-weight:700;line-height:1.2;letter-spacing:-.01em;margin-bottom:6px;color:#fff}
  .sub{color:var(--t-hh);font-size:13.5px;margin-bottom:18px}
  .rows{display:flex;flex-direction:column;gap:11px;margin-bottom:18px}
  .row{display:flex;gap:12px;font-size:15px;align-items:flex-start}
  .row .ico{width:20px;height:22px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--t-acc)}
  .row .val{flex:1}
  .row .val a.map{color:inherit;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px}
  .row .val a.map:hover{color:var(--t-acc)}
  .ic{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none}
  .price{
    background:var(--t-k2);border:1px solid rgba(234,241,245,.09);border-radius:14px;
    padding:13px 16px;margin-bottom:18px;
  }
  .price .big{font-family:'Archivo',system-ui,sans-serif;font-size:24px;font-weight:700;color:var(--t-acc)}
  .price .note{font-size:12.5px;color:var(--t-hh);margin-top:2px}
  .desc{
    color:rgba(234,241,245,.82);font-size:14.5px;white-space:pre-wrap;
    border-top:1px solid rgba(234,241,245,.09);padding-top:16px;margin-bottom:4px;
  }
  /* 241: formázott leírás */
  .desc.fmt{white-space:normal}
  .desc.fmt p{margin:0 0 10px}
  .desc.fmt strong{color:#fff;font-weight:600}
  .desc.fmt .d-h1{font-family:'Archivo',system-ui,sans-serif;font-size:20px;font-weight:700;color:#fff;line-height:1.25;margin:6px 0 8px}
  .desc.fmt .d-h2{font-size:16px;font-weight:600;color:#fff;margin:4px 0 6px}
  .desc.fmt ul{margin:0 0 10px 20px}
  .desc.fmt li{margin:2px 0}
  .tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:16px}
  .tag{
    display:inline-flex;align-items:center;gap:6px;
    border:1px solid rgba(234,241,245,.18);border-radius:999px;
    padding:4px 11px;font-size:12.5px;color:var(--t-h);
  }
  .tag .ic{width:13px;height:13px}
  .cta{
    display:block;margin-top:22px;padding:15px;border-radius:999px;
    background:var(--t-acc-e);color:#fff;text-align:center;
    font-weight:600;font-size:16px;text-decoration:none;
    box-shadow:0 6px 20px rgba(0,0,0,.25);transition:background .2s;
  }
  .cta:hover{background:var(--t-acc-h)}
  .cta-note{text-align:center;color:var(--t-hh);font-size:12.5px;margin-top:10px}
  /* 293: a fő gomb két fél — Android | iPhone, egyforma súllyal; fölöttük a gomb eredeti felirata kis címként */
  .cta-cim{margin-top:22px;text-align:center;color:var(--t-h);font-size:14.5px;font-weight:600}
  .cta2{display:flex;gap:10px;margin-top:22px}
  .cta-cim + .cta2{margin-top:10px}
  .cta2 .cta{
    flex:1 1 0;min-width:0;margin-top:0;padding:11px 8px;
    display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.25;
  }
  .cta2 .cta b{font-size:16.5px;font-weight:700}
  .cta2 .cta span{font-size:12px;font-weight:500;opacity:.88}
  /* Másodlagos kijárat: aki még nem ismeri az appot, előbb megnézné.
     SZÁNDÉKOSAN keretes, nem kitöltött — a türkiz CTA marad a fő gomb.
     Két egyforma súlyú gomb közt az emberek nem választanak, hanem elmennek. */
  .learn{
    display:block;margin-top:16px;padding:13px;border-radius:999px;
    background:transparent;border:1px solid rgba(234,241,245,.3);
    color:var(--t-tx);text-align:center;
    font-weight:500;font-size:15px;text-decoration:none;transition:background .2s;
  }
  .learn:hover{background:rgba(234,241,245,.08)}
  .gone{text-align:center;padding:44px 22px}
  .gone .em{
    width:60px;height:60px;margin:0 auto 18px;border-radius:50%;
    border:1px solid rgba(234,241,245,.18);color:var(--t-tx);
    display:flex;align-items:center;justify-content:center;
  }
  .gone .em .ic{width:26px;height:26px}
  .gone h1{margin-bottom:8px}
  .gone p{color:var(--t-hh);font-size:15px}
  footer{margin-top:28px;text-align:center;color:var(--t-hh4);font-size:12.5px}
  footer a{color:var(--t-hh);text-decoration:none}
  footer a:hover{color:var(--t-tx)}
  :focus-visible{outline:2px solid var(--t-acc);outline-offset:3px}
`;

function shell({ lang, title, ogTitle, ogDesc, ogImage, ogUrl, noindex, inner, ut }) { // ut: 341, nyelvválasztóhoz
  const l = lang || DEFAULT_LANG;
  return `<!DOCTYPE html>
<html lang="${esc(l)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(ogDesc)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
${ogUrl && !noindex ? `<link rel="canonical" href="${esc(ogUrl)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Aihoy!">
<meta property="og:locale" content="${esc(l)}">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(ogDesc)}">
<meta property="og:image" content="${esc(ogImage || (lang === 'hu' ? OG_HU : OG_EN))}">
${ogUrl ? `<meta property="og:url" content="${esc(ogUrl)}">` : ''}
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
  <a class="brand" href="${l === 'hu' ? '/hu/' : '/'}"><span class="brand-logo" aria-hidden="true"></span><span>Aihoy!</span></a>
  <span class="logo-nagy" aria-hidden="true"></span>
  <nav class="fomenu">${(l === 'hu' ? [['Túrák', '/turak'], ['Utazóknak', '/hu/pitch_user'], ['Szervezőknek', '/hu/pitch_business-2'], ['Biztonság', '/biztonsag'], ['Letöltés', '/hu/#letoltes']] : [['Trips', '/trips'], ['For travellers', '/pitch_user'], ['For organisers', '/pitch_business-2'], ['Safety', '/safety'], ['Download', '/#letoltes']]).map(([n, u]) => `<a href="${u}">${n}</a>`).join('')}</nav>
  <div class="fej-jobb">${l === 'hu' ? '<div class="modkapcs" role="group" aria-label="Mód"><button type="button" data-set="viz" aria-label="Vízen"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/></svg><span>Vízen</span></button><button type="button" data-set="fold" aria-label="Szárazföldön"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg><span>Szárazföldön</span></button></div>' : '<div class="modkapcs" role="group" aria-label="Mode"><button type="button" data-set="viz" aria-label="On the water"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/></svg><span>On the water</span></button><button type="button" data-set="fold" aria-label="On land"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg><span>On land</span></button></div>'}${nyelvValaszto(l, ut)}</div>
</header>
<script>/* 274: mód-kapcsoló: a választás megmarad; a túrakereső linkje a módhoz igazodik */(function(){var d=document.documentElement,gs=[].slice.call(document.querySelectorAll('.modkapcs button'));if(!gs.length)return;function linkek(m){[].forEach.call(document.querySelectorAll('a[href]'),function(a){var u=a.getAttribute('href').split('?');if((u[0]==='/turak'||u[0]==='/trips')&&(u.length===1||u[1]==='mod=viz'||u[1]==='mod=fold'))a.setAttribute('href',u[0]+(m==='fold'?'?mod=fold':''));});}function jel(m){gs.forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-set')===m?'true':'false');});}var ugrik=gs[0].hasAttribute('data-href');if(!ugrik){var m0=d.getAttribute('data-mod')==='fold'?'fold':'viz';jel(m0);linkek(m0);}gs.forEach(function(b){b.addEventListener('click',function(){var m=b.getAttribute('data-set');try{localStorage.setItem('aihoy_mod',m);}catch(e){}if(ugrik){location.href=b.getAttribute('data-href');return;}d.setAttribute('data-mod',m);jel(m);linkek(m);try{if(window.gtag)gtag('event','mode_switch',{mode:m});}catch(e){}});});})();</script>
<div class="wrap">
  ${inner}
  <a class="learn" href="/">${esc(t(l, 'learnMore'))}</a>
  <footer>
    <a href="${l === 'hu' ? '/elveink' : '/principles'}">${l === 'hu' ? 'Elveink' : 'Our principles'}</a> ·
    <a href="/privacy">${esc(t(l, 'privacy'))}</a> ·
    <a href="/">aihoy.app</a>
  </footer>
</div>
<script>(function(){var h=document.querySelector('.fejlec'),g=h&&h.querySelector('.brand-logo');if(!g)return;var erinto=window.matchMedia&&matchMedia('(hover: none)').matches;g.addEventListener('click',function(e){if(erinto&&!h.classList.contains('nyitva')){e.preventDefault();e.stopPropagation();h.classList.add('nyitva');}});document.addEventListener('click',function(e){if(!g.contains(e.target))h.classList.remove('nyitva');});document.addEventListener('keydown',function(e){if(e.key==='Escape')h.classList.remove('nyitva');});window.addEventListener('scroll',function(){h.classList.remove('nyitva');},{passive:true});})();</script>
</body>
</html>`;
}

export function renderPage(opts) {
  return new Response(shell(opts), {
    status: opts.status || 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // Rövid cache: a szabad helyek és a lejárat változhat, de a Facebook
      // robotjának se kelljen minden kattintásnál a Supabase-t terhelnie.
      'cache-control': 'public, max-age=300',
      // A válasz a látogató nyelvétől függ — a köztes cache-ek (és a
      // Cloudflare) ne szolgálják ki a magyar változatot egy görögnek.
      'vary': 'Accept-Language',
    },
  });
}

// ── 321: MEGOSZTÁS ───────────────────────────────────────────────────────────
// Telefonon a rendszer saját megosztó lapja nyílik (WhatsApp, Messenger, SMS…), ahogy az appban is — külön
// Facebook/Viber-gombot szándékosan nem építünk (08-09-i döntés). Gépen a link a vágólapra kerül.
// A gombok `hidden`-nel jönnek, a script teszi ki őket: JavaScript nélkül nincs halott gomb.
//   data-oszt="<link>" · data-cim="<a megosztott szöveg>" · data-csak="oszt" → csak ott látszik, ahol van megosztó lap
//   data-csak="masol" → mindig másol
export function megosztScript(masolva) {
  return `<script>(function(){var n=navigator,erinto=window.matchMedia&&matchMedia('(pointer: coarse)').matches,van=!!n.share&&erinto,kesz=${JSON.stringify(masolva)};
[].forEach.call(document.querySelectorAll('[data-oszt]'),function(g){if(g.getAttribute('data-csak')!=='oszt'||van)g.hidden=false;});
function jelez(g){g.classList.add('kesz');var c=g.querySelector('[data-felirat]');if(c){if(!c.hasAttribute('data-eredeti'))c.setAttribute('data-eredeti',c.textContent);c.textContent=kesz;}var e=document.getElementById('oszt-szo');if(e)e.textContent=kesz;clearTimeout(g._t);g._t=setTimeout(function(){g.classList.remove('kesz');if(c)c.textContent=c.getAttribute('data-eredeti');if(e)e.textContent='';},2200);}
function regi(u){var t=document.createElement('textarea');t.value=u;t.setAttribute('readonly','');t.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.appendChild(t);t.select();t.setSelectionRange(0,u.length);var ok=false;try{ok=document.execCommand('copy');}catch(x){}t.remove();return ok;}
function masol(g,u){function b(){if(regi(u))jelez(g);else window.prompt('',u);}if(n.clipboard&&window.isSecureContext)n.clipboard.writeText(u).then(function(){jelez(g);},b);else b();}
document.addEventListener('click',function(e){var g=e.target.closest&&e.target.closest('[data-oszt]');if(!g)return;e.preventDefault();var u=g.getAttribute('data-oszt'),c=g.getAttribute('data-cim')||'';
if(van&&g.getAttribute('data-csak')!=='masol'){n.share({title:c,text:c,url:u}).catch(function(h){if(!h||h.name!=='AbortError')masol(g,u);});return;}masol(g,u);});})();</script>`;
}

// ── 330 (145): ÉRZÉKENY BEJEGYZÉS („csak nőknek” túra, nő nőt keres / Titkos öböl / család … ablak) ─────────
// A szerver dönt: `web_szint` 1 = semmi · 2 = a lényeg · 3 = amit a gazdája kiválasztott · 0 vagy hiányzik = sima bejegyzés.

/** 'YYYY-MM' (és opcionálisan a vége) → „2027. július” / „2027. július – augusztus” a látogató nyelvén. */
export function fmtHonap(lang, tol, ig) {
  const m = (x) => String(x || '').match(/^(\d{4})-(\d{2})$/);
  const a = m(tol);
  if (!a) return '';
  const ir = (y, h, opt) => new Intl.DateTimeFormat(lang || DEFAULT_LANG, { ...opt, timeZone: 'UTC' }).format(new Date(Date.UTC(+y, +h - 1, 15)));
  const b = m(ig);
  const elso = ir(a[1], a[2], { year: 'numeric', month: 'long' });
  return b && b[0] !== a[0] ? `${elso} – ${ir(b[1], b[2], { year: 'numeric', month: 'long' })}` : elso;
}

/** 1-es fokozat: az oldal csak az appot kínálja. Szándékosan nem írja ki, hogy miért, és azt sem, hogy ez miféle bejegyzés. */
export function renderAppban(lang) {
  const l = lang || DEFAULT_LANG;
  return renderPage({
    lang: l,
    noindex: true,
    title: 'Aihoy!',
    ogTitle: 'Aihoy!',
    ogDesc: t(l, 'appbanCim'),
    inner: `
      <div class="card">
        <div class="body gone">
          <div class="em">${icon('compass')}</div>
          <h1>${esc(t(l, 'appbanCim'))}</h1>
          <p>${esc(t(l, 'appbanSzoveg'))}</p>
          ${storeButtons(t(l, 'tripCtaOpen'))}
        </div>
      </div>`,
  });
}

/**
 * Lejárt / nem létező / visszavont tartalom.
 * Szándékosan NEM mondjuk meg, melyik eset áll fenn — kívülről nézve mindegy,
 * és így nem lehet a linkek létezésére következtetni.
 * noindex: a keresők ne indexeljék a halott oldalakat.
 */
export function renderGone(kind, lang, request) {
  const l = lang || DEFAULT_LANG;
  const isTrip = kind === 'trip';
  return renderPage({
    lang: l,
    status: 404,
    noindex: true,
    title: t(l, 'gonePageTitle'),
    ogTitle: 'Aihoy!',
    ogDesc: t(l, 'brandTagline'),
    inner: `
      <div class="card">
        <div class="body gone">
          <div class="em">${icon('anchor')}</div>
          <h1>${esc(t(l, isTrip ? 'goneTitleTrip' : 'goneTitleWindow'))}</h1>
          <p>${esc(t(l, 'goneBody'))}</p>
          ${storeButtons(t(l, 'goneCta'))}
        </div>
      </div>`,
  });
}

export { PLAY_URL, APP_STORE_URL, storeUrl, storeButtons, FALLBACK_OG, SUPPORTED_LANGS, DEFAULT_LANG };
