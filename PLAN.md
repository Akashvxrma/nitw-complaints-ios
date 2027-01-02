# iOS app: implementation plan

Port of [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app) (imported at `ec6fb79`) to iOS with Capacitor 9.
The web client runs inside a native project, so the feed, reports, 3D building, face blurring and staff tools are the same code.
`apps/api` is a pinned copy, for its types and for running locally. The live API is deployed only from nitw-complaints-app.

## Native layer (`apps/web/src/native`, identical in the Android and iOS repos)

| File | Job |
|---|---|
| `platform.ts` | `isNative` |
| `http.ts` | `nativeFetch`: API calls through the phone's HTTP stack. No CORS, and the refresh cookie is kept in the native cookie store. `nativeFetch` removes it from responses before app code sees them |
| `media.tsx` | `ApiImage`, `ApiVideo`: evidence fetched through `nativeFetch` and shown as blob URLs, because the API's same-site resource policy blocks a webview from loading it directly |
| `links.ts` | `publicUrl(path)`: shared links and QR tags name the website (`VITE_PUBLIC_WEB_URL`), never the app's internal address |
| `share.ts` | `shareLink`, `saveFile`: the native share sheet, used for links, QR tags and CSV |
| `google.ts` | `nativeGoogleIdToken()`: the native Google sign-in |
| `shell.ts` | `startShell()`: Back button, incoming links, system bars, splash screen |
| `update.ts` | `announceUpdate()`: says so at start when the website's `/app.json` asks for a newer version than this one |

In a browser every one of these falls back to the original web behaviour.

## Steps

1. Import the client and generate the native project.
2. Native layer, wiring and tests.
3. iOS project: identity, icons, permissions, backups and network rules.
4. CI: checks, then a debug build.
5. On-device pass, then release signing.

## Status

Steps 1 to 4 are done. The walkthrough in `demo/` passes on an iPhone 17 simulator (iOS 26): sign-in kept after a restart, the 3D building,
a report with a gallery photo and the face check, the staff queue, a `nitwcomplaints://` link, and the dark theme.

Not checked, because it needs a real iPhone (step 5):

- the camera and QR scanning, faces blurred in a real photo, and a video attached
- a report sent after being offline
- sending from the share sheet, saving a tag and the CSV
- Google sign-in, which also needs the client ids

Before real users:

- a bot check that works in an iPhone app. Turnstile runs on http(s) pages only and this app's page is `capacitor://localhost`, so until then
  signing in and reporting do not work against a live API. The choice is Apple's App Attest, or the check on a page of the website
- a hosted https API, Google client ids and the Apple Developer Program
- the pass on a real iPhone above
- for the App Store, a privacy policy address (`https://<website>/privacy`), an account the reviewer can sign in with, and an answer to
  [guideline 1.2](https://developer.apple.com/app-store/review/guidelines/): the app does not filter text, and a writer who hid their name cannot be suspended

Store checks the code already meets: deleting an account inside the app, a privacy page that opens signed out, and flagging, hiding and
suspending for what people post.
