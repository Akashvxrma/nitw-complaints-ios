import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from '../../lib/toast';

/** Opens the device's share sheet with the permanent link, or copies the link where there is none. */
export function ShareButton({ publicId, title }: { publicId: string; title: string }) {
  const url = `${window.location.origin}/i/${publicId}`;
  const [blocked, setBlocked] = useState(false);

  async function share() {
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title, url });
      } catch (error) {
        // Closing the sheet is a choice, not a failure. Anything else falls through to copying.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      setBlocked(true);
    }
  }

  return (
    <>
      <button type="button" aria-label="Share this report" onClick={() => void share()}><Share2 size={18} />Share</button>
      {blocked && <p className="hint share-link" role="status">Copy this link: <span className="mono">{url}</span></p>}
    </>
  );
}
