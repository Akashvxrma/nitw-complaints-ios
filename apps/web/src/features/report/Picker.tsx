import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { isNative } from '../../native/platform';

const EVIDENCE = 'image/jpeg,image/png,image/webp,image/heic,video/mp4,video/webm';
/** The Android app opens the camera only for exactly this. What comes back is checked by media/capture either way. */
const CAMERA = isNative ? 'image/*' : EVIDENCE;

type Props = { label: string; icon: LucideIcon; camera?: boolean; big?: boolean; children?: ReactNode; onFiles: (f: File[]) => void };

/** A file input that looks like a button, or like the big camera target when it is the only thing to do. */
export function Picker({ label, icon: Icon, camera, big, children, onFiles }: Props) {
  return (
    <label className={big ? 'pick pick-target' : 'button pick'}>
      <span className="pick-icon"><Icon size={big ? 40 : 18} /></span>
      <span className="pick-label">{label}</span>
      {children}
      <input
        type="file"
        className="visually-hidden"
        accept={camera ? CAMERA : EVIDENCE}
        capture={camera ? 'environment' : undefined}
        multiple={!camera}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // drops the browser's hold on the originals
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}
