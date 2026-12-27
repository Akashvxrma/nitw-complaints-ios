import type { Place } from '@complaints/shared';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { drawPlacard } from '../issue/placard';

/** For wardens: the QR tag to stick on a washroom or cooler. Scanning it starts a report with the place filled in. */
export function PlaceTag({ place, label }: { place: Place; label: string }) {
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const draw = () => {
    drawPlacard(`${window.location.origin}/report?place=${place.id}`, label, 'Scan to report a problem here').then(setImage, () => setFailed(true));
  };
  if (image) {
    return (
      <div className="place-tag">
        <img src={image} alt={`QR tag for ${label}`} width={120} height={156} />
        <a className="button" href={image} download={`${place.id}-tag.png`}><Download size={18} />Download the tag</a>
      </div>
    );
  }
  return <>{failed && <p className="problem" role="alert">The tag could not be drawn.</p>}<button type="button" className="ghost" onClick={draw}>Make a QR tag for this door</button></>;
}
