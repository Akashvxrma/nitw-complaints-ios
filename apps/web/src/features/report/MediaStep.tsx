import { MAX_PHOTOS, MAX_VIDEO_SECONDS } from '@complaints/shared';
import { Camera, Images, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BlurCanvas } from './BlurCanvas';
import { addFiles, NO_MEDIA, type Media } from './media/capture';
import { loadDetector } from './media/faces';
import { Picker } from './Picker';
import { FieldError, StepFoot } from './StepFoot';

type Props = { media: Media; setMedia: (m: Media) => void; confirmed: boolean; setConfirmed: (v: boolean) => void; onNext: () => void };

export function MediaStep({ media, setMedia, confirmed, setConfirmed, onNext }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const check = useRef<HTMLInputElement>(null);
  const hasMedia = media.photos.length > 0 || media.video !== null;
  const canAdd = !busy && !media.video && media.photos.length < MAX_PHOTOS;

  // Warm the detector now, so a slow first load is less likely to hit the deadline.
  useEffect(() => void loadDetector().catch(() => undefined), []);

  const onFiles = (files: File[]) => {
    setBusy(true);
    setError(null);
    addFiles(media, files)
      .then(({ media: next, unread }) => {
        if (unread) setError(`${unread} of the ${files.length} photos could not be read. Try a JPEG or PNG copy.`);
        setMedia(next);
        setConfirmed(false);
        setTried(false);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'That file could not be used'))
      .finally(() => setBusy(false));
  };

  const goOn = () => {
    if (confirmed) return onNext();
    setTried(true);
    check.current?.focus();
  };

  return (
    <>
      <div className="report-fields">
        <h1 tabIndex={-1}>Show the problem</h1>
        <p className="privacy-note"><ShieldCheck size={18} />Photograph the broken thing, not people, and never inside someone else’s room.</p>
        {media.photos.length > 0 && <p>Look over each picture before you go on. What you blur here is blurred for good, before anything leaves this device.</p>}
      </div>
      <div
        className="report-stage"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const files = [...e.dataTransfer.files];
          if (canAdd && files.length) onFiles(files);
        }}
      >
        {media.photos.map((photo, i) => (
          <figure key={photo.id} className="shot">
            <BlurCanvas source={photo.canvas} label={`Photo ${i + 1}`} />
            <figcaption>
              <span>
                {photo.autoChecked
                  ? `${photo.faces ? 'Faces blurred automatically.' : 'No faces found.'} Tap or drag on the photo to blur plates, ID cards or anything missed.`
                  : 'Faces could not be checked automatically. Tap or drag on the photo to blur sensitive areas.'}
              </span>
              <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setMedia({ ...media, photos: media.photos.filter((p) => p.id !== photo.id) })}>
                <Trash2 size={16} />Remove
              </button>
            </figcaption>
          </figure>
        ))}
        {media.video && (
          <figure className="shot">
            <video src={media.video.url} controls playsInline />
            <figcaption>
              <span>Videos cannot be blurred. Check that no face, plate or ID card is visible.</span>
              <button type="button" onClick={() => setMedia(NO_MEDIA)}>
                <Trash2 size={16} />Remove
              </button>
            </figcaption>
          </figure>
        )}
        {busy && <p className="shot-busy" role="status">Preparing and checking for faces…</p>}
        {error && <p className="problem" role="alert">{error}</p>}
        {canAdd && (
          <div className={hasMedia ? 'picks picks-more' : 'picks'}>
            <Picker label={hasMedia ? 'Take another' : 'Take a photo'} icon={Camera} camera big={!hasMedia} onFiles={onFiles}>
              {!hasMedia && (
                <span className="pick-hint">
                  Up to {MAX_PHOTOS} photos, or one video of {MAX_VIDEO_SECONDS} seconds<span className="drop-hint">. You can also drop them here</span>
                </span>
              )}
            </Picker>
            <Picker label={hasMedia ? 'Add from gallery' : 'Choose from gallery'} icon={Images} onFiles={onFiles} />
          </div>
        )}
      </div>
      {hasMedia ? (
        <StepFoot before={
          <div>
            <label className="check">
              <input ref={check} type="checkbox" checked={confirmed} aria-invalid={tried && !confirmed} aria-describedby="check-error" onChange={(e) => setConfirmed(e.target.checked)} />
              I checked: no faces, number plates or ID cards are readable
            </label>
            <FieldError id="check-error" message={tried && !confirmed ? 'Check the pictures, then tick this box to go on.' : undefined} />
          </div>
        }>
          <button type="button" className="primary" disabled={busy} onClick={goOn}>Next: choose the place</button>
        </StepFoot>
      ) : (
        <StepFoot before={<p className="hint">No photo? Power, Wi-Fi, lift, pest and mess problems can be reported without one.</p>}>
          <button type="button" disabled={busy} onClick={onNext}>Continue without a photo</button>
        </StepFoot>
      )}
    </>
  );
}
