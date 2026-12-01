# Nasadenie na alwaysdata (zadarmo)

alwaysdata má bezplatný plán so 100 MB diskom, bez platobnej karty. Podporuje Node.js a súbory
na disku zostávajú, takže SQLite databáza prežije reštart aj nové nasadenie. Ak by sa prekročil
limit, appka sa zastaví, ale nič sa neúčtuje.

Appka bude bežať na adrese `https://<ucet>.alwaysdata.net`, kde `<ucet>` je názov tvojho účtu.

> Postup vychádza z dokumentácie alwaysdata (stav december 2026). Názvy položiek v administrácii
> sa môžu mierne líšiť.

## 1. Účet

1. Zaregistruj sa na <https://www.alwaysdata.com> a vyber bezplatný plán (Free, 100 MB).
2. Názov účtu zvoľ s rozmyslom, bude súčasťou adresy (napr. `nikol-cvicenia`).

## 2. Verzia Node.js

V administrácii otvor **Environment → Node.js** a nastav verziu **22** alebo **24**.
Appka potrebuje aspoň Node 22.13, lebo používa vstavané `node:sqlite`.

## 3. Nahratie kódu

Otvor **Remote access → SSH**, zapni prihlásenie heslom a pripoj sa:

```sh
ssh <ucet>@ssh-<ucet>.alwaysdata.net
```

Na serveri:

```sh
cd ~
git clone https://github.com/tomashlavaty/web.git app
cd app
node -v          # skontroluj, že je 22.13+
npm ci --omit=dev
```

Ak je repozitár súkromný, `git clone` si vypýta prihlásenie. Ako heslo zadaj GitHub
*personal access token* s právom iba na čítanie tohto repozitára. Druhá možnosť je nahrať
priečinok cez SFTP (napr. WinSCP alebo FileZilla, rovnaký server a prihlasovacie údaje ako SSH).
Priečinky `node_modules`, `data` a `backups` nenahrávaj.

## 4. Web stránka

V administrácii otvor **Web → Sites → Add a site** a vyplň:

| pole | hodnota |
|---|---|
| Addresses | `<ucet>.alwaysdata.net` (už je predvyplnená) |
| Type | **Node.js** |
| Command | `node --no-warnings=ExperimentalWarning server.js` |
| Working directory | `app` (teda `/home/<ucet>/app`) |
| Environment | pozri nižšie |

Do poľa **Environment** daj (jedna premenná na riadok):

```
NODE_ENV=production
DB_FILE=/home/<ucet>/app/data/app.db
BASE_URL=https://<ucet>.alwaysdata.net
```

Ak formulár nemá pole **Working directory**, nastav celý príkaz takto:
`cd /home/<ucet>/app && node --no-warnings=ExperimentalWarning server.js`.

Adresu a port, na ktorých má appka počúvať, dodá alwaysdata v premenných `IP` a `PORT`.
`server.js` ich načíta sám, netreba ich vypĺňať.

Ulož formulár, stránka sa spustí. Otvor `https://<ucet>.alwaysdata.net` a potom `/admin`.
Heslo do administrácie je to isté ako v lokálnej verzii, pretože jeho hash je v `src/auth.js`.

### HTTPS

Adresy `*.alwaysdata.net` by mali mať HTTPS automaticky. Ak by stránka na `https://` nešla,
zapni ho v **Web → SSL → Certificates** (Let's Encrypt, zadarmo).

## 5. Zálohy

alwaysdata si robí vlastné zálohy, ale oplatí sa mať aj vlastné. Skript `scripts/backup.js`
vytvorí konzistentnú kópiu databázy aj počas behu appky a nechá posledných 30 kópií.

V administrácii otvor **Advanced → Scheduled tasks → Add**:

| pole | hodnota |
|---|---|
| Type | Execute the command(s) |
| Command | `cd /home/<ucet>/app && DB_FILE=data/app.db node --no-warnings=ExperimentalWarning scripts/backup.js` |
| Frequency | každý deň, napr. o 3:00 |

Raz za čas si stiahni priečinok `~/app/backups` k sebe cez SFTP. Ak by účet zmizol, budeš mať
dáta aj mimo servera.

Obnova zo zálohy: zastav stránku (**Web → Sites**, tlačidlo reštartu/vypnutia), skopíruj
vybraný `backups/app-RRRR-MM-DD.db` na `data/app.db`, zmaž `data/app.db-wal` a `data/app.db-shm`
a stránku znova spusti.

## 6. Aktualizácia appky

Po zmene kódu na GitHube:

```sh
ssh <ucet>@ssh-<ucet>.alwaysdata.net
cd ~/app
git pull
npm ci --omit=dev
```

Potom v **Web → Sites** stránku reštartuj. Databáza v `data/` ostáva nedotknutá
(`data/` je v `.gitignore`).

## Riešenie problémov

- **Stránka ukazuje chybu 502/503:** appka nebeží. Pozri logy v `~/admin/logs/sites/`
  (cez SSH alebo SFTP). Najčastejšia príčina je stará verzia Node, ktorú opravíš v kroku 2.
- **`No such built-in module: node:sqlite`:** Node je starší ako 22.13.
- **Prihlásenie do adminu po správnom hesle nefunguje:** skontroluj, že stránku otváraš
  cez `https://` a že `BASE_URL` sa zhoduje s adresou v prehliadači.
