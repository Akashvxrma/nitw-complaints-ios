# Hostel Complaints for iPhone

The iPhone app for reporting what is broken in two NIT Warangal hostels (1.8K and Mega), upvoting it and following it until it is fixed.
It is the web client of [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app) inside a native iOS project, built with
Capacitor 9. [PLAN.md](PLAN.md) explains how it is put together.

**This is an unofficial student project. It is not run or endorsed by NIT Warangal.**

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

Every push to `main` that changes more than documents builds an app for the simulator on Apple silicon Macs. It is kept for 14 days and
still needs `pnpm demo` running. Start a simulator, then:

```bash
gh run list --workflow ci.yml --branch main
gh run download <run-id> --name ios-simulator-app
ditto -x -k HostelComplaints-simulator.zip .
xcrun simctl install booted App.app
xcrun simctl launch booted io.github.akashvxrma.nitwcomplaints
```

This build cannot be installed on a real iPhone.

## Settings

Set these when building the web client, in the shell or in `apps/web/.env.local`. They end up inside the app, so none may be a secret.

| Variable | Value |
|---|---|
| `VITE_NATIVE` | Always `true` for the app: adds its content security policy and leaves out the service worker |
| `VITE_API_URL` | Address of the API. Must be `https` unless `VITE_DEV_SIGN_IN` is `true` |
| `VITE_GOOGLE_CLIENT_ID` | Google **web** client id. The API accepts only tokens made for this one |
| `VITE_GOOGLE_IOS_CLIENT_ID` | Google iOS client id for `io.github.akashvxrma.nitwcomplaints` |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key. Leave it unset here (see the limits below) |
| `VITE_PUBLIC_WEB_URL` | Address of the website, used in shared links and QR tags |
| `VITE_DEV_SIGN_IN` | `true` shows the developer sign-in. Debug builds only. The API must allow it too |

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

- There is no hosted API yet, so the app works only against one running on your Mac, in the simulator.
- TestFlight and the App Store need the paid Apple Developer Program.
- The Turnstile bot check does not run inside the iPhone app. Against an API that requires it, signing in and reporting will not work yet.
- iPhone only, portrait only, iOS 16 or later.

## Icon and launch screen

The sources are `apps/web/assets/icon.svg` and `splash.svg`. After changing one, export it over the PNG files in
`apps/web/ios/App/App/Assets.xcassets` at the same size and without transparency.

See also [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [LICENSE](LICENSE).
