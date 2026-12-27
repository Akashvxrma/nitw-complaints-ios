# iOS app: implementation plan

Port of the hostel complaints student app to its own iOS repo. Expo 57, React Native 0.86. The API stays in the main project.

1. **Tools:** CocoaPods and Xcode 26.6 (Xcode 27 needs macOS 26.6 or later).
2. **Config:** bundle ID `in.ac.nitw.complaints`, Google iOS client and URL scheme, camera text, privacy manifest. iPhone only at first.
3. **Baseline:** lint, types and tests pass, then a simulator build and a run through every screen.
4. **Sign-in:** check which client ID the iOS token carries; the API must accept it in `GOOGLE_CLIENT_IDS`.
5. **iOS fixes:** upvote error message (Android toast today), Keychain session left after reinstall, keyboard, safe areas, swipe-back, VoiceOver.
6. **Close gaps:** worker login, invite acceptance, hide New for accounts that cannot file.
7. **Release:** TestFlight, which needs the paid Apple Developer Program.

Needs from outside this repo: a hosted HTTPS API, account deletion and content reporting in the API.
