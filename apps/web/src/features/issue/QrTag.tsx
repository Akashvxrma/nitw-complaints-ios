import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Fold } from './Fold';
import { drawPlacard } from './placard';

/** FR-10: a printable tag encoding the permanent /i/<id> link. The encoder loads on demand. */
export function QrTag({ publicId }: { publicId: string }) {
  const link = `${window.location.origin}/i/${publicId}`;
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    drawPlacard(link, publicId)
      .then((url) => live && setImage(url))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [link, publicId]);

  return (
    <Fold title="Printable tag" summary="A QR code to stick at the spot" className="qr-tag">
      <div className="qr-copy">
        <p className="hint">Print it and stick it at the spot. Scanning it opens this page.</p>
        <p className="qr-id mono">{publicId}</p>
      </div>
      {image ? <img src={image} alt={`QR code for ${publicId}`} width={150} height={195} /> : <p role="status">{failed ? 'The QR code could not be drawn.' : 'Drawing QR code…'}</p>}
      {image && <a className="button qr-get" href={image} download={`${publicId}-tag.png`}><Download size={18} />Download the tag</a>}
    </Fold>
  );
}
