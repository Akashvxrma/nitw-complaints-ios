const configured: unknown = import.meta.env.VITE_CONTACT_EMAIL;
const EMAIL = typeof configured === 'string' && configured.includes('@') ? configured : null;

/** Whoever runs this copy of the app gives the address when building it. None is made up here. */
export function Contact({ about }: { about: string }) {
  return EMAIL ? <>To ask about {about}, write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</> : <>To ask about {about}, go to your hostel office.</>;
}
