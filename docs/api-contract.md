# Decisions and API contract

Rules live in [`architecture.md`](architecture.md); this file holds decisions, the contract between the parts, and progress.

## Decisions

| Decision | Why |
|---|---|
| Build on an earlier campus complaints codebase | Its auth, escrow, uploads, SLA, triage and tests already worked; its map does not apply here |
| One generated registry for database, UI and Blender | The 3D room and the database room cannot drift apart |
| Layout generated inside the real outline to the official room totals | No floor plan is public. Marked `assumed`, correctable by override |
| "Zone" for 1.8K, "Block" for Mega | Residents say zone; official papers say block. Same A and B |
| Every room allows 2 people | Single and double rooms are not published per door. Staff can set 1 |
| Upvotes separate from "add detail" | An upvote is one tap and reversible; a detail is text or a photo in the history |
| 3D only on `/building` | Keeps the app simple; lists are quicker for registering and reporting |
| Blender run headless from a script | Repeatable, and the models always match the registry |

## API contract

Schemas and response types are in `packages/shared/src`. All routes need a session unless marked.

| Route | Body or query | Returns | Who |
|---|---|---|---|
| `POST /api/auth/google`, `/dev-login`, `/refresh`, `/logout`, `GET /me` | | `SessionResponse` (`user.residence`) | open |
| `DELETE /api/account` | | `{ ok: true }` | STUDENT, STAFF; also while suspended |
| `GET /api/hostels/:hostel/rooms?block=&floor=` | | `{ rooms: PlaceOption[] }` | any session |
| `POST /api/residence` | `registerRoomSchema` | `{ residence }` 201 | STUDENT without a room |
| `POST /api/residence/change` | `changeRoomSchema` | `{ residence }` | STUDENT with a change left |
| `GET /api/feed` | `feedQuerySchema` | `FeedPage` | hostel scope |
| `POST` / `DELETE /api/issues/:publicId/upvote` | | `UpvoteResult` | resident |
| `POST /api/issues` | `createIssueSchema` | `CreatedIssue` 201 | resident |
| `GET /api/issues/duplicates` | `duplicatesQuerySchema` | `{ candidates: DuplicateCandidate[] }` | resident |
| `GET /api/issues/:publicId` | | `IssueDetail` | hostel scope |
| `POST /api/issues/:publicId/observe`, `/verify`, `/flag`, `/escalate`; `PATCH .../status` | see the `*-schemas.ts` files | see the `*-schemas.ts` files | hostel scoped |
| `GET /api/hostels/:hostel/live` | | `HostelLive` | hostel scope |
| `GET /api/hostels/:hostel/metrics` | | `HostelMetrics` | hostel scope |
| `GET /api/hostels/:hostel/export.csv` | | CSV, no rooms or people | RESOLVER and up, in scope |
| `GET /api/triage`, bulk-acknowledge, ticket, reassign | see the `*-schemas.ts` files | see the `*-schemas.ts` files | in scope |
| `GET /api/residents?q=&hostel=` | | `{ residents: ResidentRow[] }` | WARDEN, ADMIN |
| `PATCH /api/residents/:id/room` | `staffMoveSchema` | `ResidentRow` | WARDEN, ADMIN |
| `PATCH /api/admin/places/:placeId` | `placeOverrideSchema` | `PlaceOption` | WARDEN, ADMIN |
| `/api/admin/*`, `/api/notifications`, `/api/my-reports`, `/api/directory`, `/api/uploads/*`, `/api/ai/analyze-media` | see the `*-schemas.ts` files | see the `*-schemas.ts` files | as in [`architecture.md`](architecture.md) |

Error codes the web acts on: `ROOM_REQUIRED` (403), `ROOM_CHANGE_USED` (403), `ROOM_FULL` (409).

## 3D contract

Metres, glTF axes: +X east, +Y up, -Z north, origin at the outline centre on the ground. Draco compressed.
In `apps/web/public/models/hostels/`:

- `<code>.glb` (`k18`, `mega`): whole building. Node `shell` plus one node `band_<block>_<floor 2 digits>` for each block and floor, tinted by the web.
- `<code>-plan-<i>.glb`: one storey, `i` = index in the layout's `plans`, floor surface at y = 0. One node `<block>_<slot>` (e.g. `A_R12`)
  for each place, for picking and tinting; the rest merged as `slab`, `walls`, `fittings`.
- `manifest.json`: for each hostel `{ building, floorHeightM, levels, plans: [{ file, floors }] }` and byte sizes.

## Order and status

- [x] Research both buildings ([`hostel-research.md`](hostel-research.md))
- [x] Registry, shared contract, docs
- [x] Blender models
- [x] API: schema, room rule, feed, upvotes, metrics, hostel scoping
- [x] Web: register, feed, 3D building, report on floor plan, metrics, admin
- [x] End-to-end check in a browser (local). Not yet: Google sign-in, Turnstile, email, AI, live camera scan, offline build
- [ ] Hosting: accounts, keys, real door numbers from the hostel office

## Needs a person

- Real door numbers, single or double per room, and which wing is which: check with the hostel office before launch.
- Google client id, Turnstile, Cloudflare D1/R2 ids and secrets ([`deploy.md`](deploy.md)); the hostel office's agreement.
- Confirmation of the published contacts, and who answers questions about personal data.
