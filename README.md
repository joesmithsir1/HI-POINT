# Hi-Pointe site

One Cloudflare Worker serves the pages, the data and the sign-in. The database is Cloudflare D1. The site runs on this laptop without a Cloudflare account, and on Cloudflare once `npm run live -- connect` and `npm run live -- publish` have been run.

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
| `npm run account -- manager <username> on` | Lets that account add people, replace their passwords and remove them in Settings, under People. `off` takes it away. |
| `npm run account -- list` | Lists accounts. |
| `npm run live -- connect` | Signs this folder in to the Hi-Pointe Cloudflare account, in the browser. Other Cloudflare sign-ins on this computer are not changed. Creates nothing on Cloudflare. |
| `npm run live -- publish` | Builds the site, updates the live database, uploads a new version, checks it at its own address, then makes it the live one. A version that fails its check never goes live. |
| `npm run live -- measure` | Times each page's data on the live site against the free plan's 10 milliseconds. |
| `npm run live -- back` | Returns the live site to the version before the current one. The database is not changed. |

`npm run migrate` and `npm run account` act on the database on this laptop. Add `--remote` at the end of an `account` command to act on the live one. The two databases are separate: accounts and workspace items made in one are not in the other.

## Publishing from GitHub

Cloudflare can publish the site each time `main` changes on GitHub. In Cloudflare, open the `hi-pointe` Worker, then Settings, then Builds, then Connect, and enter:

| Setting | Value |
|---|---|
| Repository | `joesmithsir1/HI-POINT` |
| Branch | `main` |
| Build command | `npm run gate` |
| Deploy command | `npm run live -- publish` |

The API token chosen there also needs the permission Account, D1, Edit. Without it the database update stops and the live site is not changed. A gate that fails stops the build before anything is published. The free plan has 3,000 build minutes a month.

## Layout

| Path | Contents |
|---|---|
| `src/worker` | The Worker: routing, sign-in, sessions, lockout, static files |
| `src/shared` | Code used by the Worker, the pages and the scripts |
| `web/sign-in` | The sign-in page, the only page served without a session |
| `web/app/music/tracks` | The songs in the music player. Every mp3 in this folder is a track; its title is the file name |
| `web/app` | The site shown after sign-in: the frame, Home, the section pages, the phone screens, the settings and reference panel, and the workspace window |
| `web/shared` | Design tokens, base styles, fonts, logo |
| `migrations` | Numbered database migrations. An applied file is never edited. |
| `scripts` | The commands above |
| `test` | Tests run by the gate |
| `docs` | `Open_Work.md`: everything asked for that is not finished, in the order it will be built |

## Free plan limits

| Limit | What the site uses |
|---|---|
| 50 database queries in one request | At most 50 in every request the tests make. A test fails when a request goes over |
| 100,000 database rows written in a day | About 30,000 the first time the live database is filled |
| 10 milliseconds of processing in one request | Measured on the live site by `npm run live -- measure` |

## Scheduled work

Cloudflare allows 5 scheduled triggers on the free plan. The site uses 1.

| Trigger | What runs | Use per day |
|---|---|---|
| Every 30 minutes | Reads one news feed, taking the three feeds in turn, so each is read every 90 minutes | 48 runs, 48 outside requests, and one database row written per new article |

On the laptop nothing runs on a schedule. The Home page reads the feeds itself when the news is more than 2 hours old.
