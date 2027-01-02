# Project map

Hostel complaints for Mega Hostel and 1.8K. Rules and roles: [`architecture.md`](architecture.md). API contract: [`api-contract.md`](api-contract.md).

## Where the building data comes from

`packages/shared/tools/build_hostels.py` writes `packages/shared/data/hostels/{k18,mega}.json`. Everything reads those two files:
the database seed, the room and place pickers, the 2D floor plans and the Blender models. After changing the script, run it, then
`blender/build_hostels.py`, `blender/check.py` and `pnpm db:seed`. Place ids (`K18-B-08-R20`) must not change once students register.

## `packages/shared/src` (contracts, no I/O)

| File | Holds |
|---|---|
| `constants.ts` | categories, statuses, roles, place kinds |
| `hostel-types.ts`, `hostels.ts` | registry types, every place, labels |
| `resident-schemas.ts`, `feed-schemas.ts` | registration, room change, feed |
| `lifecycle.ts`, `sla.ts`, `public-id.ts` | status rules, deadlines, report numbers |
| other `*-schemas.ts`, `errors.ts` | request/response shapes, `AppError` types |

## `apps/api/src` (Hono Worker, D1, R2)

Features are `features/<name>/{routes,service,repository}.ts`, mounted in `app.ts`. `index.ts` also runs the 15 minute deadline check.

| Feature | Does |
|---|---|
| `auth`, `account` | Google sign-in, sessions, local developer sign-in; deleting an account |
| `residence` | register once, one own room change |
| `residents`, `admin-users` | staff moves, search, roles |
| `hostels` | places, free beds, corrections to door numbers and beds |
| `issues`, `uploads`, `observations`, `upvotes` | reports, photos, details and repair checks, votes |
| `feed` | Hot, New and Top for one hostel |
| `lifecycle`, `triage`, `merge`, `sla` | status changes, work queue, duplicates, deadlines and escalation |
| `moderation`, `notifications`, `directory`, `ai`, `health` | flags, inbox and email, contacts, photo suggestions, health |

`shared/db/office-alerts.ts` holds the emails owed to offices, `features/notifications/office-delivery.ts` sends them, and
`features/uploads/orphans.ts` clears unused files. `features/sla/scheduled.ts` runs all of it. `features/sla/contacts-data.ts` is the
published contact list ([sources](contact-sources.md)).

`shared/viewer.ts` reads role, room and scope from the database on each request. `shared/place-view.ts` is the only code that decides
who sees a room number. `shared/config.ts` validates settings. `shared/db/` is the schema; migrations are in `apps/api/migrations`.

## `apps/web/src` (React, TanStack Router and Query)

| Folder | Page |
|---|---|
| `features/auth`, `features/residence` | `/auth`, `/register`, room change |
| `features/feed` (FeedHero starts a report), `features/issue`, `features/report` | `/`, `/i/:id`, `/report` |
| `features/building` | `/building`, the only page that loads 3D |
| `features/places` | 2D plans and place lists |
| `features/my-room`, `features/metrics`, `features/directory`, `features/scan` | the pages of the same name |
| `features/about` | `/privacy`, `/help`, deleting the account |
| `features/triage`, `features/admin` | staff queue, residents, places, roles, flags |

`lib/session.ts` holds the session, `lib/api-client.ts` the typed client. `lib/query-client.ts` sets retries and when polling stops,
`lib/media.ts` reuses photo links, `pwa/register.ts` moves open pages to a new release, and `build/required-env.ts` refuses a website
build without its public ids. `public/app.json` names the oldest Android app that still works. Models are in `public/models/hostels`.

## Hosting

One Worker serves the web build and the API from one address (`assets` in `apps/api/wrangler.jsonc`), so `apps/web` must be built first. Steps: [`deploy.md`](deploy.md).
