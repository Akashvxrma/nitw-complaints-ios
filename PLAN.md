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

In a browser every one of these falls back to the original web behaviour.

## Steps

1. Import the client and generate the native project.
2. Native layer, wiring and tests.
3. iOS project: identity, icons, permissions, backups and network rules.
4. CI: checks, then a debug build.
5. On-device pass, then release signing.
