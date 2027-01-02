// Published by the institute at https://nitw.ac.in/emergency-contact-numbers/ (docs/contact-sources.md). Bundled, so they are
// there without a network. A number that is not published stays null: a wrong emergency number is worse than none.
export const EMERGENCY_CONTACTS: { label: string; phone: string | null }[] = [
  { label: 'NITW Security', phone: '8332969706' },
  { label: 'NITW Ambulance', phone: '9491065006' },
  { label: 'Emergency', phone: '112' },
  { label: 'Ambulance', phone: '108' },
];
