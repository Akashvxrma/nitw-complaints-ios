import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { NO_WEBSITE, publicUrl } from '../../native/links';
import { saveFile } from '../../native/share';
import { Fold } from './Fold';
import { drawPlacard } from './placard';

/** FR-10: a printable tag encoding the permanent /i/<id> link. The encoder loads on demand. */
export function QrTag({ publicId }: { publicId: string }) {
  const link = publicUrl(`/i/${publicId}`);
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!link) return;
    let live = true;
    drawPlacard(link, publicId)
      .then((url) => live && setImage(url))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [link, publicId]);

  const save = (file: string) => void saveFile(`${publicId}-tag.png`, file).catch((error: unknown) => toast(userMessage(error), true));
  const waiting = !link ? NO_WEBSITE : failed ? 'The QR code could not be drawn.' : 'Drawing QR code…';

  return (
    <Fold title="Printable tag" summary="A QR code to stick at the spot" className="qr-tag">
      <div className="qr-copy">
        <p className="hint">Print it and stick it at the spot. Scanning it opens this page.</p>
        <p className="qr-id mono">{publicId}</p>
      </div>
      {image ? <img src={image} alt={`QR code for ${publicId}`} width={150} height={195} /> : <p role="status">{waiting}</p>}
      {image && <button type="button" className="qr-get" onClick={() => save(image)}><Download size={18} />Download the tag</button>}
    </Fold>
  );
}
