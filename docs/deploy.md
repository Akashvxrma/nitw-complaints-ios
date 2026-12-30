# Putting it online

> The website and the API are deployed from [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app), never from this copy.
> The app itself: see "Signing" in the [README](../README.md) and "Before real users" in [PLAN.md](../PLAN.md).

One Cloudflare Worker serves the web app and the API from one address. Do all of this for **staging** first, then again for
**production**: replace `staging` by `production` in the commands. Nothing here has been run against a real account yet.

## 1. Accounts

| Need | For | Without it |
|---|---|---|
| Cloudflare, Workers Paid plan | hosting, database, photos | the deadline check can go over the free plan's 50 database queries a run |
| Google Cloud OAuth client (Web) | sign-in | nobody can sign in |
| Cloudflare Turnstile widget | bot check on sign-in and reports | nobody can sign in |
| Gemini API key | photo suggestions | the button gives no suggestion; reporting works |
| Resend, with a sending domain you own | emails to confirmed offices about late complaints | those emails are not sent; the app's own updates work |

Google client: add the app's address under **Authorized JavaScript origins**. Turnstile: add its host name. Use separate ones for
staging and production.

## 2. Database and photos

```bash
cd apps/api
pnpm exec wrangler login
pnpm exec wrangler d1 create nitw-complaints-staging            # production: nitw-complaints
pnpm exec wrangler r2 bucket create nitw-complaints-media-staging   # production: nitw-complaints-media
```

In `wrangler.jsonc`, in the matching `env` block, set `database_id` to the id it printed and `ALLOWED_ORIGINS` to the app's own
`https://` address, without a path. For a custom domain add `"routes": [{ "pattern": "complaints.your-domain", "custom_domain": true }]`.
The app refuses to start while an address still ends in `.example`.

## 3. Secrets

```bash
openssl rand -base64 48 | pnpm exec wrangler secret put JWT_SECRET --env staging
pnpm exec wrangler secret put ESCROW_ENCRYPTION_KEY --env staging    # paste the output of: openssl rand -base64 32
pnpm exec wrangler secret put GOOGLE_CLIENT_ID --env staging
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env staging
# Optional
pnpm exec wrangler secret put GEMINI_API_KEY --env staging
pnpm exec wrangler secret put RESEND_API_KEY --env staging           # both or neither with EMAIL_FROM
pnpm exec wrangler secret put EMAIL_FROM --env staging
```

**Keep a copy of `ESCROW_ENCRYPTION_KEY` in a password manager that two people can open.** Accounts are recognised with it. If it is lost
or changed, nobody gets their account back and no anonymous report can ever be traced.

## 4. Tables and starting data

```bash
pnpm run db:migrate:staging     # production: db:migrate:remote
pnpm run db:seed:staging        # production: db:seed:remote
```

The seed can be run again: it never overwrites a contact, label or bed count that staff saved.

## 5. Build and deploy

From the repository root. The web build carries two public ids; the address of the API is the page's own.

```bash
export VITE_GOOGLE_CLIENT_ID=...        # the same id as the secret
export VITE_TURNSTILE_SITE_KEY=...      # the public half of the widget
export VITE_CONTACT_EMAIL=...           # who answers questions about the app and its data; shown on Privacy and Help
pnpm --filter @complaints/web run build
cd apps/api && pnpm exec wrangler deploy --env staging
```

Migrations come before the deploy, so each one must also suit the version that is still running.

## 6. First admin

```bash
read -rs ESCROW_ENCRYPTION_KEY && export ESCROW_ENCRYPTION_KEY       # the same value as the secret; not kept in the shell history
pnpm admin:grant-role --email someone@nitw.ac.in --role ADMIN --env staging
unset ESCROW_ENCRYPTION_KEY
```

That admin gives every other role in the app, and confirms the contacts under **Manage → Contacts**. Until an office is confirmed it
is shown as "Listed on nitw.ac.in" and is sent no email.

## 7. Check it

1. `https://<address>/health` and `/ready` answer 200. `/ready` also needs the tables and the seed.
2. Sign in with a student account, register a room, send a report with a photo, and see the photo in the feed.
3. Sign in as a warden, acknowledge it and resolve it with a photo. Confirm the repair as the student.
4. A personal Gmail account is refused.
5. In the Cloudflare dashboard, the cron run every 15 minutes is green and the logs show no `error` lines.

## When something goes wrong

- **Bad release:** `pnpm exec wrangler rollback --env production`. It brings back the code, not the database.
- **Bad data:** D1 keeps 30 days on the paid plan. Take note of the time, then
  `pnpm exec wrangler d1 time-travel restore nitw-complaints --env production --timestamp=<time>`. Everything written after it is lost.
- **Before a risky migration:** `pnpm exec wrangler d1 export nitw-complaints --remote --env production --output backup.sql`. The file holds
  names and rooms: keep it off shared drives and delete it afterwards.
- **A leaked secret:** set a new `JWT_SECRET`, Turnstile, Gemini or Resend key at once. Changing `JWT_SECRET` only makes everyone's app
  refresh its session. `ESCROW_ENCRYPTION_KEY` cannot simply be replaced, see above.

## Before real students use it

- [ ] The hostel office agrees, and has checked door numbers, beds and which wing is which.
- [ ] The offices have confirmed the contacts ([`contact-sources.md`](contact-sources.md)).
- [ ] Someone is named who answers questions about personal data (`VITE_CONTACT_EMAIL`).
- [ ] It is decided who may unmask an anonymous report, and how. The app has no way to do it ([`SECURITY.md`](../SECURITY.md)).
- [ ] It was tried on real phones, on hostel Wi-Fi.
- [ ] On GitHub: `main` is protected, CI is required, and secret scanning is on.

Sources: [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).
