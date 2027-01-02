# Architecture and rules

Complaints for exactly two NIT Warangal hostels: **1.8K** (Ramappa, code `K18`) and **Mega** (Kakatiya / 1K, code `MEGA`).
Residents register a room, see one feed for their own hostel, upvote, and follow each complaint until residents confirm the fix.
There is **no map**. Places are picked from short lists; the 3D building is one page of its own, not decoration. **Simple comes first.** A student project, not an official NITW service.

API contract: [`api-contract.md`](api-contract.md). Code map: [`project-map.md`](project-map.md). Building facts and sources: [`hostel-research.md`](hostel-research.md).

## Commands (repo root)

```bash
pnpm install
pnpm db:migrate:local && pnpm db:seed   # local D1
VITE_API_URL=http://localhost:8787 pnpm dev   # API :8787, web :5173 (API secrets: apps/api/.dev.vars, see .dev.vars.example)
pnpm typecheck && pnpm lint && pnpm test && pnpm build
uv run packages/shared/tools/build_hostels.py   # layout JSON from the outlines
blender -b --python blender/build_hostels.py    # GLB models from the layout JSON
```

## The hostel registry is the single source of truth

`packages/shared/tools/build_hostels.py` -> `packages/shared/data/hostels/*.json` -> database seed, room pickers, Blender, 3D view.

- Place id: `<HOSTEL>-<BLOCK>-<FLOOR 2 digits>-<KIND LETTER><n>`, e.g. `K18-B-08-R20`. Permanent once seeded.
- Labels are what is on the door (`B8-20`, `3306`). Staff correct a wrong label, bed count or closed room with a **place override**; ids never change.
- Each fact carries `confirmed`, `reported` or `assumed`. Floors, lifts and room totals are official. **Room positions, washroom positions
  and number ranges are assumed.** Never present them as surveyed. Do not add a fact without a source.

| | 1.8K (`K18`) | Mega (`MEGA`) |
|---|---|---|
| Floors | Ground + 1 to 9 | Ground + 1 to 6 |
| Parts | Zone A, Zone B | Block 1, 2, 3 (codes A, B, C) |
| Rooms | 1,194 (640 single, 554 double) | 1,050 |
| Lifts | 8 | 4 |

## Role hierarchy

`STUDENT` and `STAFF` < `RESOLVER` < `WARDEN` < `ADMIN`. Every check happens in the API; the web only hides what would be refused.

| Can they | STUDENT | STAFF | RESOLVER | WARDEN | ADMIN |
|---|---|---|---|---|---|
| Who | `@student.nitw.ac.in` | `@nitw.ac.in`, no duty yet | caretaker, electrician, plumber, mess, network | hostel warden | hostel office / app owner |
| Scope | the hostel they live in | none | given hostels **and** categories | given hostels, all categories | both hostels |
| Register a room | once | no | no | no | no |
| Change own room | **once**, then never | no | no | no | no |
| Move a resident | no | no | no | own hostels | yes |
| Read feed, metrics, model | own hostel | no | own hostels | own hostels | both |
| Report, upvote, add detail, verify a fix | own hostel | no | no | no | no |
| See the exact room on a complaint | own, or same room | no | in scope | in scope | yes |
| Acknowledge, progress, resolve, ticket, reassign | no | no | in scope | in scope | yes |
| Moderate flags, merge duplicates | no | no | no | own hostels | yes |
| Correct room labels, beds, closures | no | no | no | own hostels | yes |
| Give roles, edit contacts | no | no | no | no | yes |

Roles are given only by an ADMIN (audited in `role_grants`); the first admin comes from `pnpm admin:grant-role`. No one changes their own role.

## The room rule

1. A new student must register a room before anything else (`403 ROOM_REQUIRED`).
2. They may change it themselves **once**, with a reason.
3. After that only a WARDEN of that hostel or an ADMIN can move them, with a note. A warden may only move someone when both the old and new
   rooms are in their hostels; a move between hostels outside that needs an ADMIN.
4. A full or closed room refuses registration (`409`). Nobody can see who else lives in a room.

The database enforces this, not just the service: `room_assignments` is append-only, with unique partial indexes allowing one `REGISTER`
and one `SELF_CHANGE` row per user for ever.

## Complaints

- Where: the place comes from the registry by `placeId`. Residents report shared places in their own hostel, or **their own room only**.
- What: 12 categories in `CATEGORIES`. A photo is required except for `PHOTO_OPTIONAL_CATEGORIES`.
- Upvote: one per resident per complaint, can be taken back, enforced by a unique index. The reporter's own vote counts from the start.
- Feed order: `hot` (votes decay with age, severity gives a head start), `new`, `top`.
- Lifecycle: `TRANSITIONS`. Resolving needs an AFTER photo (or a note where a photo cannot show it). Two residents verify, or two say
  "still broken" and it reopens.
- Deadlines: `slaHours`. High severity 24 h, medium 48 h, low 7 days (14 for civil and furniture). Overdue ones escalate:
  1 hall assistant (caretaker), 2 warden at 100% of the time allowed, 3 chief warden at 150%. Tier 4, the dean of student welfare, is listed
  for people to turn to; nothing is sent there automatically.
- Metrics: open, overdue, median hours to acknowledge and fix, deadline met %, verified %, reopened %; by block, floor and category;
  worst washrooms; most wanted fixes. No median below `MIN_SAMPLE` closed complaints.

## Security and privacy

- Google sign-in restricted to the two NITW domains and verified server-side; 15 min access token in memory, rotating refresh token in an
  HttpOnly cookie, reuse kills the session family.
- **Nothing is readable signed out.** Every hostel-scoped read checks the caller's hostel or scope from the database, not the token.
- **A room number identifies people.** On a bedroom complaint other residents see only "Zone A, Floor 3": never the number, `placeId`, a
  bed count, or a pin in the live 3D counts. Build every place shown to a user with the one `placeView` helper.
- Anonymous complaints store no user id (AES-GCM escrow, per-purpose HMACs). A bedroom complaint cannot be anonymous, because the room gives
  it away: the API refuses it and the form says why.
- Never log or return emails, rooms or reporter ids. Resident lookup is WARDEN/ADMIN only, and every room move is recorded.
- Photos: faces blurred on the device, metadata stripped on the server, short-lived signed links. No photos of people or of others' rooms.
- Turnstile on sign-in and reports; D1 rate limits on every write; CORS allow-list, never `*`; strict CSP.
- Never commit `.env*` or `.dev.vars` (examples excepted). Dev sign-in works only with `ENVIRONMENT=development` and `DEV_AUTH_BYPASS=true`.

- Deleting an account removes the name, room, updates and sessions. The history table allows that one change, name to "Former resident", and
  no other. The address hash stays a year, so the room rule and a suspension hold; signing in again opens the same account without a room.
- Contacts are shown as listed by the institute until an admin confirms them. Only confirmed offices are ever emailed.

## App frame

| Route | Who | What |
|---|---|---|
| `/` | resident | Feed of their hostel, one "Report a problem" button, sort and filters. No 3D |
| `/register` | new student | Hostel, zone or block, floor, room, from plain choices; confirm the one-change rule |
| `/report` | resident | Photo; my room or a shared place, from short lists (2D floor plan optional); details |
| `/i/$issueId` | same hostel | Complaint, deadline, history, upvote, verify |
| `/building` | all with a hostel | **The only page with 3D**: whole building, then one floor cut open with rooms, washrooms, coolers, lifts, stairs |
| `/metrics` | all with a hostel | How the hostel is doing |
| `/my-room` | resident | Own room, change left or used, own complaints, notifications |
| `/scan` | resident | QR on a washroom or cooler door -> `/report?place=<placeId>` |
| `/directory` | everyone signed in | Contacts, helplines first |
| `/privacy`, `/help` | open signed out | What is kept, deleting the account, help |
| `/triage` | resolver and up | Work queue by priority |
| `/admin` | warden, admin | Residents and room moves, room labels, flags, merges; admin also roles and contacts |

3D rules: only `/building` loads three.js or a GLB. Whole building = one GLB; an open floor =
one plan GLB. Render on change only, cap pixel ratio at 2, free GPU memory on unmount. Every action on the model has a list or select that
does the same (keyboard, screen reader, no WebGL). Red, amber and green mean status only. Targets 44 px, text AA, reduced motion respected.

## Code rules

| Package | Holds | May import |
|---|---|---|
| `packages/shared` | enums, Zod schemas, types, errors, registry | `zod` |
| `apps/api` | Hono Worker, Drizzle/D1, R2 | `@complaints/shared` |
| `apps/web` | Vite, React, TanStack | `@complaints/shared`, **types only** from `@complaints/api` |

1. Organise by feature: `features/<name>/{routes,service,repository}.ts`. Routes do HTTP and Zod only; services never see HTTP types.
2. Config from env, validated at startup in `shared/config.ts`, fail fast.
3. Errors are `AppError` subclasses in one format. No silent `catch`.
4. Validate all input at the boundary. Trust nothing from the client, above all hostel, role and place.
5. Structured JSON logs with a request id. No `console.log`.
6. Chain routes and mount with `.route()` in `app.ts`, or `AppType` loses them. Give RPC status codes: `c.json(body, 200)`.
7. Enums come from `@complaints/shared`; never retype them. Never edit an applied migration.
8. Files near 150 lines. No speculative abstractions. Update `docs/project-map.md` when modules move.
