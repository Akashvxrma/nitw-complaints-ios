# Putting it online

> The website and the API are deployed from [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app), never from this copy.
> The app itself: see "Signing" in the [README](../README.md) and "Before real users" in [PLAN.md](../PLAN.md).

One Cloudflare Worker serves the web app and the API from one address, on the **free** plan. The website, the installed web app and the
Android app all use that address and its one database, so everyone sees the same complaints. Nothing runs on your computer.

The commands below are for **staging**. Do them for **production** too: replace `staging` by `production`, and use the production names
in the comments. Staging is optional but a safe place to try an update. Nothing here has been run against a real account yet.

**Never put `pnpm dev`, `pnpm demo` or `wrangler dev` online through a tunnel.** They let anyone sign in as admin.

## 1. Accounts

| Need | For | Without it |
|---|---|---|
| Cloudflare, free plan | hosting, database, photos | nothing runs. Photo storage (R2) has its own checkout and may ask for a card or PayPal, even for its free amount |
| Google Cloud OAuth client (Web) | sign-in | nobody can sign in |
| Cloudflare Turnstile widget | bot check on sign-in and reports | nobody can sign in |
| Gemini API key | photo suggestions | the button gives no suggestion; reporting works |
| Resend, with a sending domain you own | emails to confirmed offices about late complaints | those emails are not sent; the app's own updates work |

Google client: add the app's address under **Authorized JavaScript origins**, and publish the consent screen: in testing mode only listed
test users can sign in. Turnstile: add the app's host name, and `localhost` if the Android app is used. Use separate ones for staging and
production.

Free plan limits that matter ([Workers](https://developers.cloudflare.com/workers/platform/limits/),
[D1](https://developers.cloudflare.com/d1/platform/limits/), [R2](https://developers.cloudflare.com/r2/pricing/)):

| Limit | What happens past it |
|---|---|
| 100,000 API requests a day (static files are free) | the API answers with an error until 05:30 IST |
| 5 million rows read and 100,000 written a day | database errors until 05:30 IST |
| 10 ms of CPU a request or scheduled run | that request fails with error 1102. Metrics with thousands of complaints, and large uploads, are the likeliest |
| 10 GB of photos and video | **charged** to the payment method. Set a billing notification |

If 1102 errors appear in the logs, moving to Workers Paid lifts the CPU limit without a code change; deploy again after upgrading.

## 2. Database and photos

```bash
cd apps/api
pnpm exec wrangler login
pnpm exec wrangler d1 create nitw-complaints-staging            # production: nitw-complaints
pnpm exec wrangler r2 bucket create nitw-complaints-media-staging   # production: nitw-complaints-media
```

The app's first address is `https://<Worker name>.<your subdomain>.workers.dev`. The Worker is named `nitw-complaints` in production and
`nitw-complaints-staging` in staging; the subdomain is in the dashboard under Workers & Pages.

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
VITE_API_URL= pnpm --filter @complaints/web run build   # empty on purpose: a local address in .env.local must not get in
cd apps/api && pnpm exec wrangler deploy --env staging
```

Migrations come before the deploy, so each one must also suit the version that is still running.

**Every later update** is `db:migrate`, build, deploy, in that order. The website updates itself. Installed Android apps keep their old
code until the user installs a new APK, so the API may only add: do not remove or rename a field, route or value that an older app uses.
When an old app truly cannot go on, raise `minimum` in `apps/web/public/app.json` and it shows a notice with the download link.

The Android app is built in [nitw-complaints-android](https://github.com/Akashvxrma/nitw-complaints-android#release) with this same address.
iPhones use the website through **Share → Add to Home Screen**.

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
- **Bad data:** D1 keeps 7 days on the free plan (30 on paid). Take note of the time, then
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
