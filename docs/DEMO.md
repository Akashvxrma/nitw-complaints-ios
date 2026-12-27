# Showing the app

Everything shown is made-up sample data. It is an unofficial student project, so say that first.

## Running it live

A real iPhone needs Xcode and an Apple account, so for a meeting use the video, or a Mac with Xcode:

1. In this folder: `pnpm install`, then `pnpm demo`. Leave it running.
2. Start an iPhone simulator, unzip the app from the [release](https://github.com/Akashvxrma/nitw-complaints-ios/releases), then:

   ```bash
   xcrun simctl install booted App.app
   xcrun simctl launch booted io.github.akashvxrma.nitwcomplaints
   ```

**If anything fails, play [the presentation](media/presentation.mp4)** (75 seconds, with captions) **or [the screen recording](media/demo.mp4).** The website is a second fallback: `pnpm demo` also opens it at http://localhost:5173. To start again
with fresh data, stop it and run `pnpm demo:fresh`.

## Five minutes

| Minute | Show | Say |
|---|---|---|
| 0 | Sign-in page, "Student with a room" | Real users sign in with their NITW Google account. Others are refused |
| 1 | Feed, then "Lift stops between floors" | Everyone in the hostel sees what is broken and how late the repair is |
| 2 | Building, Floor 6 | Problems are pinned to the real floor and zone |
| 2½ | Report: Power, photo, My room, send | Faces the phone finds are blurred before the photo leaves it, and the student checks the picture. It takes under a minute |
| 4 | Menu, Sign out, "Repair staff": Acknowledge, Start work | Staff get one queue, most urgent first. Late work goes up by itself: to the warden, then the chief warden |
| 4½ | Metrics | The figures come from the same records, not from anyone's report |

## Likely questions

- **Can other students see my room?** No, only the floor. The people who must go there see the room.
- **Can a report be anonymous?** Yes, except one about your own room. The sender's id is kept encrypted, and nobody can open it in the app. Who may, and how, is still to be decided with the institute.
- **Is this for ragging or harassment?** No. Those must go to the anti-ragging committee and the Internal Complaints Committee.
- **Is it ready for students?** Not yet. It needs what is listed below.

## What we need to go live

1. A server and an `https` address, and a decision on where the data may be kept.
2. Permission to use NITW Google sign-in, and the client ids for it.
3. A pilot hostel, and names and contacts for its caretaker, repair staff and warden.
4. Agreed repair deadlines for each kind of problem.
5. The Apple Developer Program (99 USD a year), and a bot check that works in an iPhone app: Turnstile does not.
