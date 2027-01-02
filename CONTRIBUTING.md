# Contributing

## Local setup

Needs Node 24+ and pnpm (the version in `package.json`). [README.md](README.md) covers running the app in Xcode and its settings.
To work on the web client in a browser:

```bash
pnpm install
pnpm demo                      # API :8787 and web :5173, with sample data
```

Or, with your own local database:

```bash
cp apps/api/.dev.vars.example apps/api/.dev.vars   # local placeholders only
pnpm db:migrate:local
pnpm db:seed
VITE_API_URL=http://localhost:8787 pnpm dev
```

## Before a pull request

```bash
pnpm typecheck && pnpm lint && pnpm test && VITE_API_URL= VITE_GOOGLE_CLIENT_ID=1-ci.apps.googleusercontent.com VITE_TURNSTILE_SITE_KEY=0xCI pnpm build && pnpm audit --prod
```

Pull requests run these checks only. The iOS build runs after a merge to `main`, or from the Actions tab.

## iOS project

- Run `pnpm exec cap sync ios` in `apps/web` after changing `capacitor.config.ts` or a Capacitor package, and commit the new
  `CapApp-SPM/Package.swift`. Never edit that file by hand. CI fails if it is out of date.
- Swift package versions are pinned in `App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved`. Commit it when Xcode changes it.
- A new plugin or permission may need a line in `Info.plist` and `PrivacyInfo.xcprivacy`.
- `apps/web/src/native` is the same in the Android and iOS repositories. Change both.

## Rules

[`docs/architecture.md`](docs/architecture.md) holds the full rules and [`docs/project-map.md`](docs/project-map.md) the code map.

1. Organize by feature, not by technical layer: `apps/api/src/features/<feature>/{routes,service,repository}.ts`.
2. Routes handle HTTP and validation only; business logic lives in services.
3. Services never import HTTP request or response types.
4. All configuration comes from environment variables, validated at startup.
5. Errors are typed `AppError` subclasses with one response format.
6. Validate all input at the boundary.
7. Structured JSON logging with a request ID. No `console.log`.

Also:

- `apps/api` is a pinned copy. Change the API in [nitw-complaints-app](https://github.com/Akashvxrma/nitw-complaints-app), which is also the only place it is deployed from.
- Buildings come from `packages/shared/tools/build_hostels.py`. Never hand-edit `data/hostels/*.json` or a `.glb`.
- Enums come from `@complaints/shared`.
- Never edit an applied migration; generate a new one.
- Changed what is stored or sent? Change `/privacy` (`features/about/PrivacyPage.tsx`) with it.
- Never commit `.env*` or `.dev.vars` (examples excepted).
