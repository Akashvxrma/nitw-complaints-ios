import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { NO_WEBSITE, publicUrl } from '../../native/links';
import { shareLink } from '../../native/share';

/** Opens the device's share sheet with the permanent link, or copies the link where there is none. */
export function ShareButton({ publicId, title }: { publicId: string; title: string }) {
  const url = publicUrl(`/i/${publicId}`);
  const [blocked, setBlocked] = useState(false);

  async function share(link: string) {
    try {
      const done = await shareLink({ title, url: link });
      if (done === 'copied') toast('Link copied');
      setBlocked(done === 'blocked');
    } catch (error) {
      toast(userMessage(error), true);
    }
  }

  return (
    <>
      <button type="button" aria-label="Share this report" disabled={!url} onClick={() => url && void share(url)}><Share2 size={18} />Share</button>
      {!url && <p className="hint share-link">{NO_WEBSITE}</p>}
      {blocked && <p className="hint share-link" role="status">Copy this link: <span className="mono">{url}</span></p>}
    </>
  );
}
