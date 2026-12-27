import type { Place } from '@complaints/shared';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { NO_WEBSITE, publicUrl } from '../../native/links';
import { saveFile } from '../../native/share';
import { drawPlacard } from '../issue/placard';

/** For wardens: the QR tag to stick on a washroom or cooler. Scanning it starts a report with the place filled in. */
export function PlaceTag({ place, label }: { place: Place; label: string }) {
  const link = publicUrl(`/report?place=${place.id}`);
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (!link) return <p className="hint">{NO_WEBSITE}</p>;

  const draw = () => {
    drawPlacard(link, label, 'Scan to report a problem here').then(setImage, () => setFailed(true));
  };
  const save = (file: string) => void saveFile(`${place.id}-tag.png`, file).catch((error: unknown) => toast(userMessage(error), true));
  if (image) {
    return (
      <div className="place-tag">
        <img src={image} alt={`QR tag for ${label}`} width={120} height={156} />
        <button type="button" onClick={() => save(image)}><Download size={18} />Download the tag</button>
      </div>
    );
  }
  return <>{failed && <p className="problem" role="alert">The tag could not be drawn.</p>}<button type="button" className="ghost" onClick={draw}>Make a QR tag for this door</button></>;
}
