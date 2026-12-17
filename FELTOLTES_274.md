# 274: egységes fejléc a weboldalon (2026-12-17)

## Mi változott
- Minden oldalon ugyanaz a menü, ugyanabban a sorrendben: Túrák · Utazóknak · Szervezőknek · Biztonság · Letöltés (angolul: Trips · For travellers · For organisers · Safety · Download).
- A kiválasztott menüpont lazán alá van húzva (vékony, lekerekített vonal, kis távolságra a szövegtől). A főoldalon az „Aihoy!” felirat van aláhúzva. Egér alatt halvány vonal jelenik meg.
- A fejléc magassága minden oldalon ugyanakkora (helyben mérve: asztali gépen 65 px, mobilon 105 px, minden oldalon azonos), és a menüpontok is ugyanott állnak.
- A Vízen / Szárazföldön kapcsoló minden oldalon ott van:
  - a túrakeresőn (/turak, /trips) szűr is, ugyanaz, mint a fülek;
  - máshol a színeket váltja (szárazföldön a TerrAihoy zöldes palettája), és a választás megmarad a következő oldalra is;
  - szárazföldi módban a menü „Túrák” linkje a szárazföldi túrákra visz.
- Mellékjavítás: a Felhasználási feltételek és a Gyermekvédelem oldalon a szövegközi linkek eddig alapértelmezett kékek voltak (sötét háttéren alig látszottak). Most a márkaszínt kapják.
- A pitch-oldalak menüjéből az „Elveink” kikerült (a láblécben és a szövegben megmaradt), helyette ott is a „Letöltés” van.

## Feltöltés a GitHubra (Airayan/aihoy-legal), mappánként
A fájlok ebben a mappában ugyanabban a szerkezetben vannak, mint a tárolóban. Mindegyik a régit cseréli, új fájl nincs.

1. **Gyökér** (12 fájl): `index.html`, `biztonsag.html`, `safety.html`, `elveink.html`, `principles.html`, `pitch_user.html`, `pitch_business-2.html`, `terms.html`, `privacy.html`, `child-safety.html`, `delete-account.html`, `404.html`
2. **hu/** (6 fájl): `index.html`, `pitch_user.html`, `pitch_business-2.html`, `terms.html`, `privacy.html`, `child-safety.html`
3. **functions/** (2 fájl): `_kereso.js`, `_shared.js`
4. **functions/naptar/** (1 ÚJ fájl, 275): `[id].js` — a túra naptárfájlja (aihoy.app/naptar/<túra>), ezt nyitja meg
   az iPhone-os app „Naptárba” gombja. Új mappa: a GitHubon a `functions` mappában „Add file → Upload files”, és húzd
   be az egész `naptar` mappát (a mappanév megmarad). Ezt az app 213 előtt töltsd fel.

Commit-üzenet: `274: egységes fejléc, aktív menüpont aláhúzva, mód-kapcsoló minden oldalon · 275: naptárfájl a túrákhoz`

## Ellenőrzés feltöltés után
- aihoy.app/hu/ → az „Aihoy!” alá van húzva; Túrák → a menü sorrendje nem változik, a „Túrák” alá van húzva; Biztonság → ugyanígy.
- Bármelyik oldalon Szárazföldön → zöldes színek; átlépve egy másik oldalra is úgy marad.
- A túrakeresőn a fejléc Szárazföldön gombja ugyanazt csinálja, mint a Szárazföldön fül.
- aihoy.app/naptar/<egy élő túra azonosítója> → letölt egy .ics fájlt (iPhone-on: „Hozzáadás a Naptárhoz”).
- Ha valami nem jó: a régi fájlok a `_mentes_20261217_r274` mappában vannak, ugyanebben a szerkezetben.

## Ha később a fejlécen kell változtatni
A fejlécet egy szkript írja minden oldalba ugyanúgy (`claude/eszkozok/fejlec274.py` a projektben). Kézzel egy-egy oldalt szerkesztve újra szétcsúszhat.
