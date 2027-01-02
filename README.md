# Hostel Complaints for iPhone

The iPhone app for reporting what is broken in two NIT Warangal hostels (1.8K and Mega), upvoting it and following it until it is fixed.
It is the web client of [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app) inside a native iOS project, built with
Capacitor 9. [PLAN.md](PLAN.md) explains how it is put together.

**This is an unofficial student project. It is not run or endorsed by NIT Warangal.**

[![CI](https://github.com/Akashvxrma/nitw-complaints-ios/actions/workflows/ci.yml/badge.svg)](https://github.com/Akashvxrma/nitw-complaints-ios/actions/workflows/ci.yml)

**Status: demonstration.** It has run on an iPhone simulator only, not yet on a real phone, and there is no hosted API, so it is not ready for real users. See [Known limits](#known-limits).

There is also an [Android app](https://github.com/Akashvxrma/nitw-complaints-android). The website and the API are in [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app).

## What it does

- **Report** a problem with a photo and its exact place. Faces the phone finds are blurred before the photo leaves it, and the sender checks the picture.
- **Follow** it: everyone in the hostel sees what is broken, can upvote it, and sees how late the repair is.
- **Look around** the hostel in 3D and open a floor to see its problems.
- **Call** the right office: the institute's published hostel, security and health contacts, and the national helplines.
- **Leave**: anyone can delete their account inside the app.
- **Staff** get one queue, most urgent first. Late work goes up to the warden, then the chief warden.

Ragging and harassment do not belong here. Those go to the anti-ragging committee and the Internal Complaints Committee.

<!-- media -->
## See it

Recorded on an iPhone 17 simulator with made-up sample data. **[Presentation, 75 seconds](docs/media/presentation.mp4)** · [Screen recording](docs/media/demo.mp4) · [How to show it to people](docs/DEMO.md)

<img src="docs/media/demo.webp" width="250" alt="Short preview of the walkthrough">

| Sign in | What is broken | A late repair | 3D building |
|---|---|---|---|
| <img src="docs/media/01-sign-in.webp" width="190" alt="Sign in"> | <img src="docs/media/02-feed.webp" width="190" alt="What is broken"> | <img src="docs/media/03-late-report.webp" width="190" alt="A late repair"> | <img src="docs/media/04-building-3d.webp" width="190" alt="3D building"> |

| One floor | The figures | Faces check | Report received |
|---|---|---|---|
| <img src="docs/media/05-floor-plan.webp" width="190" alt="One floor"> | <img src="docs/media/06-metrics.webp" width="190" alt="The figures"> | <img src="docs/media/10-privacy-check.webp" width="190" alt="Faces check"> | <img src="docs/media/13-received.webp" width="190" alt="Report received"> |

| Follow a report | Staff queue | Being fixed | Dark theme |
|---|---|---|---|
| <img src="docs/media/14-follow.webp" width="190" alt="Follow a report"> | <img src="docs/media/15-staff-queue.webp" width="190" alt="Staff queue"> | <img src="docs/media/17-being-fixed.webp" width="190" alt="Being fixed"> | <img src="docs/media/18-dark-theme.webp" width="190" alt="Dark theme"> |

[`demo/`](demo) is the walkthrough behind these pictures. Run the **Demo** workflow under Actions to repeat it on the newest build.
<!-- /media -->

## Run it on a Mac

You need Node 24 or later, pnpm (the version in `package.json`) and Xcode 26.4 to 26.6.

```bash
pnpm install
pnpm demo                      # the API with sample data on http://localhost:8787; leave it running
```

In a second terminal:

```bash
cd apps/web
VITE_NATIVE=true VITE_API_URL=http://localhost:8787 VITE_DEV_SIGN_IN=true pnpm build
pnpm exec cap sync ios         # copies the web build and the settings into the Xcode project
pnpm exec cap open ios
```

Choose an iPhone simulator in Xcode and press Run. Repeat the build and sync after changing web code. Always run the sync once after
`pnpm install`, because it also prepares the plugins' Swift packages.

Debug builds may use plain `http` to `localhost`. Release builds accept `https` only.

### Without building it yourself

Download `HostelComplaints-simulator.zip` from the [releases](https://github.com/Akashvxrma/nitw-complaints-ios/releases). It runs in the
simulator on Apple silicon Macs and still needs `pnpm demo` running. Start a simulator, then:

```bash
ditto -x -k HostelComplaints-simulator.zip .
xcrun simctl install booted App.app
xcrun simctl launch booted io.github.akashvxrma.nitwcomplaints
```

CI also builds this app after pushes to `main` that change more than documents. It is kept for 14 days, and downloading it needs a GitHub account.

This build cannot be installed on a real iPhone.

## Settings

Set these when building the web client, in the shell or in `apps/web/.env.local`. They end up inside the app, so none may be a secret.

| Variable | Value |
|---|---|
| `VITE_NATIVE` | Always `true` for the app: adds its content security policy and leaves out the service worker |
| `VITE_API_URL` | Address of the API. Must be `https` unless `VITE_DEV_SIGN_IN` is `true` |
| `VITE_GOOGLE_CLIENT_ID` | Google **web** client id. The API accepts only tokens made for this one |
| `VITE_GOOGLE_IOS_CLIENT_ID` | Google iOS client id for `io.github.akashvxrma.nitwcomplaints` |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key. With it the app explains that signing in needs the website (see the limits below); without it the API refuses each attempt |
| `VITE_PUBLIC_WEB_URL` | `https` address of the website, used in shared links, QR tags and the check for a newer version |
| `VITE_DEV_SIGN_IN` | `true` shows the developer sign-in. Debug builds only. The API must allow it too |

Without `VITE_DEV_SIGN_IN=true` the build stops with a list if the API, website, web client id or site key is missing or wrong.

Google sign-in also needs the iOS client id reversed, in `apps/web/ios/App/Local.xcconfig`, which git ignores:

```
GOOGLE_REVERSED_CLIENT_ID = com.googleusercontent.apps.<the part before .apps.googleusercontent.com>
```

Set both or neither: with `VITE_GOOGLE_IOS_CLIENT_ID` alone, the app crashes when someone taps "Sign in with Google".

## Signing

The simulator needs none. For your own iPhone, add your Apple account in Xcode and put `DEVELOPMENT_TEAM = <your team id>` in
`Local.xcconfig`. A free account works, but the app stops opening after 7 days. If the bundle id is already taken by another
team, change it in Xcode and do not commit the change. Never commit certificates, `.p8`, `.p12` or `.mobileprovision` files.

## Known limits

- iPhones cannot install an app from a website. Until this one is on TestFlight or the App Store, iPhone users open the website in Safari and
  choose **Share → Add to Home Screen**.
- There is no hosted API yet, so the app works only against one running on your Mac, in the simulator.
- TestFlight and the App Store need the paid Apple Developer Program.
- The Turnstile bot check does not run inside the iPhone app. Against an API that requires it, signing in and reporting will not work yet.
- No build has been tested on a real iPhone. The camera, QR scanning, face blurring on a real photo and offline sending are unchecked.
- The contacts come from public NITW pages ([sources](docs/contact-sources.md)). The offices have not confirmed them yet.
- There has been no independent security review.
- iPhone only, portrait only, iOS 16 or later.

## Icon and launch screen

The sources are `apps/web/assets/icon.svg` and `splash.svg`. After changing one, export it over the PNG files in
`apps/web/ios/App/App/Assets.xcassets` at the same size and without transparency.

See also [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [LICENSE](LICENSE).
