# Hi-Pointe site

One Cloudflare Worker serves the pages, the data and the sign-in. The database is Cloudflare D1. Everything runs on this laptop without a Cloudflare account.

## Commands

Run each from this folder.

| Command | What it does |
|---|---|
| `npm run gate` | Runs every check: types, build, tests. Prints four lines when everything passes and the full failure when something does not. |
| `npm run site` | Builds the site, applies database migrations to the local database, and serves the site at http://localhost:8787. Stays running until Ctrl+C. |
| `npm run migrate` | Applies database migrations to the local database. |
| `npm run build` | Builds the pages into `dist`. Safe to run while `npm run site` is running. |
| `npm run account -- add "<username>" "<display name>"` | Creates an account and prints a temporary password once. The display name is what the site shows; without one, the username as typed is shown. |
| `npm run account -- reset <username>` | Replaces an account's password, ends its sessions, and prints the new password once. |
| `npm run account -- remove <username>` | Deletes an account and its sessions. |
| `npm run account -- song <username> on` | Plays the first sign-in song once for that account, at its next sign-in. `off` turns it off. New accounts start with it off. |
| `npm run account -- list` | Lists accounts. |

`npm run migrate` and `npm run account` act on the local database. Add `-- --remote` (for `account`, `--remote` at the end) to act on the live Cloudflare database once the account is connected.

## Layout

| Path | Contents |
|---|---|
| `src/worker` | The Worker: routing, sign-in, sessions, lockout, static files |
| `src/shared` | Code used by the Worker, the pages and the scripts |
| `web/sign-in` | The sign-in page, the only page served without a session |
| `web/app/music/tracks` | The songs in the music player. Every mp3 in this folder is a track; its title is the file name |
| `web/app` | The site shown after sign-in: the frame, Home, the section pages, the cycling margin, the settings and reference panel, and the workspace window |
| `web/shared` | Design tokens, base styles, fonts, logo |
| `migrations` | Numbered database migrations. An applied file is never edited. |
| `scripts` | The commands above |
| `test` | Tests run by the gate |
| `docs` | `Open_Work.md`: everything asked for that is not finished, in the order it will be built |

## Scheduled work

Cloudflare allows 5 scheduled triggers on the free plan. The site uses 1.

| Trigger | What runs | Use per day |
|---|---|---|
| Every 30 minutes | Reads one news feed, taking the three feeds in turn, so each is read every 90 minutes | 48 runs, 48 outside requests, and one database row written per new article |

Before the Cloudflare account is connected nothing runs on a schedule. The Home page reads the feeds itself when the news is more than 2 hours old.
