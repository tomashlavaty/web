# Cvičenia – rozvrh a prihlasovanie

Jednoduchá webová appka pre cvičiteľku: týždenné opakujúce sa kurzy (napr. po/ut/št 16:00),
každý so stálymi členmi a niekoľkými voľnými miestami navyše.

- Stály člen je **štandardne prihlásený**. Ak nemôže prísť, klikne **Neprídem** a uvoľní miesto.
- Ktokoľvek sa môže prihlásiť na **voľné miesto** na inom kurze v danom týždni (náhrada).
- Zmeny sa dajú robiť **do 20:00 predchádzajúceho dňa**, potom je termín uzamknutý (admin môže meniť stále).
- Všetci vidia, kto na ktorý termín príde a koľko miest je voľných.
- Ráta sa **história účasti** (každý odcvičený termín, náhrady, ospravedlnenia).
- **Admin** pridáva ľudí a kurzy, spravuje stálych členov, môže zrušiť termín (sviatok, choroba)
  a prihlásiť/odhlásiť kohokoľvek.

## Prihlasovanie

Bez hesiel. Admin pridá osobu a pošle jej **osobný odkaz** (`/login/<token>`), napr. cez WhatsApp.
Po otvorení si ju prehliadač zapamätá na rok. Ak sa odkaz dostane k niekomu inému, admin klikne
**Nový odkaz** a starý prestane fungovať.

Pri prvom spustení s prázdnou databázou sa vytvorí admin a jeho odkaz sa vypíše do logu.
Meno admina sa dá nastaviť cez `ADMIN_NAME`. Odkazy existujúcich adminov vypíše `PRINT_ADMIN_LINKS=1`.

## Spustenie

Potrebný je Node.js 22.13+ (používa vstavané `node:sqlite`, jedinou závislosťou je Express).

```sh
npm install
npm start          # http://localhost:3000, databáza v data/app.db
npm test
```

Premenné prostredia:

| premenná | význam | predvolené |
|---|---|---|
| `PORT` | port | `3000` |
| `IP` / `HOST` | adresa, na ktorej appka počúva (alwaysdata ju nastaví sama) | všetky |
| `DB_FILE` | cesta k SQLite súboru | `data/app.db` |
| `BASE_URL` | verejná adresa, použije sa v prihlasovacích odkazoch | z požiadavky |
| `ADMIN_NAME` | meno prvého admina | `Admin` |
| `ADMIN_PASSWORD_HASH` | scrypt hash hesla do `/admin` (`npm run hash-password -- "heslo"`) | heslo zabudované v kóde |
| `TZ_STUDIO` | časové pásmo pre uzávierku 20:00 | `Europe/Bratislava` |

## Nasadenie

Bezplatné nasadenie na alwaysdata (bez platobnej karty) popisuje
[docs/deploy-alwaysdata.md](docs/deploy-alwaysdata.md). Zálohu databázy vytvorí
`node scripts/backup.js` (konzistentná kópia do `backups/`, ponechá posledných 30).

Appka je jeden Node proces so SQLite súborom, takže potrebuje hosting s **trvalým diskom**.
Priložený `Dockerfile` ukladá databázu do `/data` (pripojiť ako volume). Zálohovať stačí súbor `app.db`.

### Northflank (zadarmo, Developer Sandbox)

Free plán beží stále (neuspáva sa) a má trvalé volumes. Pri registrácii chce platobnú kartu (len overenie).

1. Zaregistrovať sa na northflank.com, prepojiť GitHub a povoliť prístup k repozitáru `web`.
2. **Create project** → región `Europe West` (alebo Frankfurt).
3. **Create service → Combined service**, repozitár `web`, vetva s aktuálnym kódom,
   build type **Dockerfile** (`/Dockerfile`), port `3000` HTTP, **public**.
4. **Environment variables** (ako *secret*):
   - `ADMIN_PASSWORD_HASH` – výstup `npm run hash-password -- "nové heslo"`
   - `BASE_URL` – verejná adresa služby (napr. `https://web--fyzio--xxxx.code.run`)
5. **Volumes → Add volume**, 1 GB, mount path `/data`.
6. Po nasadení otvoriť `BASE_URL/admin` a prihlásiť sa heslom.

Každý push do zvolenej vetvy sa nasadí automaticky; databáza na volume ostáva.

### Iné možnosti

Fly.io alebo Railway s volume (platené od pár €/mesiac), alebo akékoľvek malé VPS
(`docker run -v data:/data -p 3000:3000 -e ADMIN_PASSWORD_HASH=… …`).
