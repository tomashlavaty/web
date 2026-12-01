# Deploying to alwaysdata (free)

alwaysdata has a free plan with 100 MB of disk and no credit card required. It runs Node.js and
files on disk persist, so the SQLite database survives restarts and redeploys. If a limit is
exceeded the app is stopped; nothing is ever charged.

The app runs at `https://<account>.alwaysdata.net`, where `<account>` is your account name
(the examples below use `physio`).

## 1. Account

Sign up at <https://www.alwaysdata.com> and pick the free plan (100 MB). The account name becomes
part of the address, so choose it with care.

## 2. Upload the code

Under **Remote access → SSH**, enable password login and connect:

```sh
ssh physio@ssh-physio.alwaysdata.net
```

On the server:

```sh
cd ~
git clone https://github.com/tomashlavaty/web.git app
cd app
npm ci --omit=dev
```

If the repository is private, `git clone` asks for credentials: use a GitHub personal access
token with read-only access to this repository as the password. Alternatively, upload the folder
over SFTP (e.g. WinSCP or FileZilla, same host and credentials as SSH), leaving out
`node_modules`, `data` and `backups`.

## 3. Site

Under **Web → Sites**, add a site (or edit the existing `physio.alwaysdata.net` one) and fill in
the **Configuration** section:

| field | value |
|---|---|
| Type | `Node.js` |
| Command | `node --no-warnings=ExperimentalWarning server.js` |
| Working directory | `app` (the form prefixes `/home/physio/`) |
| Environment | see below |
| Node.js version | **24** (or 22) – not "Default version" |
| Hot restart | `Not supported` |

**Environment** – variables separated by spaces:

```
NODE_ENV=production DB_FILE=/home/physio/app/data/app.db BASE_URL=https://physio.alwaysdata.net
```

Do not set `IP` or `PORT`. alwaysdata sets them itself (an IPv6 address such as `fd00::8:14ee`
and a port such as `8100`), and `server.js` listens on them.

The app needs Node 22.13 or newer for the built-in `node:sqlite`. The default version may be
older, which is why the version is picked explicitly.

Save, then open `https://physio.alwaysdata.net` and `/admin`. The admin password is the same as
locally, because its hash lives in `src/auth.js`.

### HTTPS

`*.alwaysdata.net` addresses already work over HTTPS. In the site's **SSL** settings, enable
**Force HTTPS** so plain `http://` requests are redirected. The admin login cookie is marked
`Secure` only over HTTPS.

## 4. Backups

alwaysdata keeps its own backups, but keep yours too. `scripts/backup.js` writes a consistent
copy of the database (safe while the app runs) to `backups/` and keeps the newest 30.

Under **Advanced → Scheduled tasks**, add a task:

| field | value |
|---|---|
| Type | execute command(s) |
| Command | `cd /home/physio/app && DB_FILE=data/app.db node --no-warnings=ExperimentalWarning scripts/backup.js` |
| Frequency | daily, e.g. at 03:00 |

If the task's Node version is older than 22.13, prefix the command with `NODEJS_VERSION=24`.

Every so often, download `~/app/backups` over SFTP so a copy exists off the server.

**Restoring:** stop the site in **Web → Sites**, copy the chosen `backups/app-YYYY-MM-DD.db` to
`data/app.db`, delete `data/app.db-wal` and `data/app.db-shm`, then start the site again.

## 5. Updating the app

After pushing changes to GitHub:

```sh
ssh physio@ssh-physio.alwaysdata.net
cd ~/app
git pull
npm ci --omit=dev
```

Then restart the site in **Web → Sites**. The database in `data/` is untouched (it is in
`.gitignore`).

## Troubleshooting

- **502/503 error:** the app is not running. Check the logs in `~/admin/logs/sites/` (over SSH
  or SFTP). The usual cause is an old Node version; set it in the site form (step 3).
- **`No such built-in module: node:sqlite`:** Node is older than 22.13.
- **Admin login does nothing after a correct password:** open the site over `https://` and make
  sure `BASE_URL` matches the address in the browser.
