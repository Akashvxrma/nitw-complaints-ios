# Where the contacts come from

Read on 30 December 2026 from public pages of the institute. The data is in `apps/api/src/features/sla/contacts-data.ts`.

| Contact | Source |
|---|---|
| Hall assistants, wardens, mess wardens | <https://nitw.ac.in/hor/> and <https://nitw.ac.in/hor/wardens/> |
| Chief Warden: name, email | <https://nitw.ac.in/hor/> |
| Chief Warden: phone | <https://nitw.ac.in/emergency-contact-numbers/> |
| Dean of Student Welfare | <https://nitw.ac.in/deans/> |
| Main gate, ambulance, medical officer, Woman Protection Cell, Kazipet police | <https://nitw.ac.in/emergency-contact-numbers/> |
| Ambulance (second source) | <https://nitw.ac.in/institute-facilities/health-center/> |
| Counselling | <https://nitw.ac.in/students-counselling-services/> |
| Mental health and wellness | <https://nitw.ac.in/center-for-mental-health-and-wellness/> |

`https://erp.nitw.ac.in/ext/` has no directory: only a profile per person under `/ext/profile/`. The profiles were used to check
names. No page behind a sign-in was used.

## Where official pages disagree

| What | Pages say | Used |
|---|---|---|
| Chief Warden | Prof. P Hari Prasada Reddy (`/hor/`); Prof. P Abdul Azeem (emergency numbers) | the `/hor/` name, and the office number |
| Dean of Student Welfare | Prof. K Kiran Kumar (`/deans/`); Prof. D. Srinivasacharya (emergency numbers) | the `/deans/` name; both give the same number |
| Prof. Rajib Sarkar's office line | 9491065955 (`/hor/`); 9491065944 (`/hor/wardens/`) | email only |
| Prof. Manoj Kumar Patra, Kakatiya warden | `wdn_kkthor1`, 9491065956 (`/hor/`); `wdn_kkthor2`, 9491065969 (`/hor/wardens/`) | not listed |
| 0870-2462099 | ambulance (health centre); academic area lift (emergency numbers) | not listed |
| Medical officer in charge | different doctors, same number 9490165359 | the number, without a name |

Not published, so still missing: which warden covers which block, and direct lines for electricians, plumbers and Wi-Fi.

## Keeping them right

An entry is shown as "Listed on nitw.ac.in" with the date it was read. Once an admin saves it in **Manage → Contacts** it shows as
"Confirmed", and only then does the app send that office email about late complaints. Wardens change each year: read the pages again
before every academic year, update the data file and `LISTED_AT`, and correct saved contacts in the app.
