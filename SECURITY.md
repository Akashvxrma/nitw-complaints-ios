# Security Policy

## Reporting a vulnerability

Report privately through **Security → Report a vulnerability** on the GitHub repository.
Do not open a public issue for a suspected vulnerability, and do not include real personal
data in a report. Please say what you found, how to reproduce it and what it exposes.
This is a volunteer project: there is no bounty and no guaranteed response time.

Test only against your own local copy.

## Design summary

- **Domain-locked sign-in.** Google ID tokens are verified server-side (RS256, audience,
  verified email, hosted domain). Only `@student.nitw.ac.in` and `@nitw.ac.in` are accepted.
  The access token lives in memory; the refresh token is an httpOnly cookie, rotated on use. A replaced token works
  for 60 seconds more, for two tabs or a lost reply; any later use ends the session.
- **Pseudonymous reporting.** Pseudonymous rows carry no user foreign key. Votes, flags and
  uploads use HMACs scoped per issue or per object. Email addresses are stored only as keyed hashes.
- **Rate counters.** Limits use counters for a fixed window under a key that changes with it. They hold no time of a
  single request, so they cannot be matched with the time of an anonymous report.
- **Account deletion.** Name, room, updates and sessions go at once, the keyed address hash after a year.
- **Identity escrow.** The reporter's id is sealed with AES-256-GCM. The application exposes no
  unmasking route. Unmasking should need two people to agree; that process is still
  to be decided and built.
- **Hostel isolation.** Nothing is readable signed out. Role, hostel and room are read from the database on every request.
- **Room privacy.** Other residents see a bedroom complaint as part and floor only. Bedroom complaints cannot be anonymous. Door
  numbers typed into the text are masked by pattern, so an unusual spelling can slip through.
- **Room rule.** One registration and one self-change per student for ever, held by unique indexes on an append-only table.
- **Server-side scrub.** EXIF, XMP and location boxes are removed from JPEG, PNG, WebP and MP4. WebM metadata is not.
- **Client-side redaction.** Photos are re-encoded in the browser (which drops EXIF), faces are
  pixelated where on-device detection succeeds, and the reporter can blur by hand and must confirm.
  Video cannot be blurred. Automatic detection can miss faces.

## Known limits

- Residents say themselves which room they live in. Nothing checks it against the hostel's records, so a student could
  register in the other hostel. Wardens can move them.
- Someone who hides their name cannot be suspended for what they wrote, because no one can see who it was. Their report can be
  flagged, hidden and rejected.
- Videos on an anonymous report are not blurred and can give the person away by face or voice.
- Text is not filtered for abuse; residents flag it and wardens decide.

No independent security review or load test has been done. The development role switcher works only with
`ENVIRONMENT=development` and `DEV_AUTH_BYPASS=true`; staging and production configuration reject it. They also reject the sample secrets published in `.dev.vars.example`.
