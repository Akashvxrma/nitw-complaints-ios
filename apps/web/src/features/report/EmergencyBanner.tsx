import { Phone, Siren } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { EMERGENCY_CONTACTS } from './emergency-contacts';

export function EmergencyBanner({ contacts = EMERGENCY_CONTACTS }) {
  const banner = useRef<HTMLElement>(null);
  // It opens below the category list, often under the pinned button: bring the numbers into view.
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    banner.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  }, []);
  const missing = contacts.filter((c) => !c.phone).map((c) => c.label);
  return (
    <aside ref={banner} className="emergency" role="alert">
      <strong><Siren size={26} />Anyone in danger? Call first, report after.</strong>
      <div className="emergency-calls">
        {contacts.map(
          (c) =>
            c.phone && (
              <a key={c.label} href={`tel:${c.phone}`}>
                <Phone size={18} /><span>Call {c.label} <b>{c.phone}</b></span>
              </a>
            ),
        )}
      </div>
      {missing.length > 0 && <p>{missing.join(' and ')} numbers are not listed here yet. Alert the nearest security post.</p>}
    </aside>
  );
}
