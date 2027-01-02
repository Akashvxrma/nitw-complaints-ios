// Final bytes for upload: each redacted photo with its audit strip, re-encoded.
import type { MediaType } from '@complaints/shared';
import { useEffect, useState } from 'react';
import type { DraftFile } from './outbox/db';
import type { Media } from './media/capture';
import { encodeImage } from './media/sanitize';
import { auditCaption, stampCanvas } from './media/stamp';

export type Evidence = { file: DraftFile; url: string };
type Where = { hostel: string; place: string };

async function render(media: Media, { hostel, place }: Where): Promise<Evidence[]> {
  if (media.video) {
    return [{ file: { data: await media.video.blob.arrayBuffer(), type: media.video.type }, url: media.video.url }];
  }
  const out: Evidence[] = [];
  for (const photo of media.photos) {
    const stamped = stampCanvas(photo.canvas, auditCaption(photo.takenAt, hostel, place));
    const blob = await encodeImage(stamped);
    const file = { data: await blob.arrayBuffer(), type: blob.type as MediaType, width: stamped.width, height: stamped.height };
    out.push({ file, url: URL.createObjectURL(blob) });
  }
  return out;
}

/** null while rendering, and 'failed' when the browser could not draw a picture. `active` is true on the details step, where the preview must match what is sent. */
export function useEvidence(media: Media, where: Where | null, active: boolean): Evidence[] | 'failed' | null {
  const [result, setResult] = useState<Evidence[] | 'failed' | null>(null);
  const hostel = where?.hostel;
  const place = where?.place;

  useEffect(() => {
    if (!active || !hostel || !place) return;
    let live = true;
    let urls: string[] = [];
    void render(media, { hostel, place }).then((rendered) => {
      urls = media.video ? [] : rendered.map((e) => e.url);
      if (live) setResult(rendered);
      else urls.forEach((u) => URL.revokeObjectURL(u));
    }).catch(() => live && setResult('failed'));
    return () => {
      live = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
      setResult(null);
    };
  }, [media, hostel, place, active]);

  return result;
}
