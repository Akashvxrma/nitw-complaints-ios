import { isPublicId } from '@complaints/shared';
import { useNavigate } from '@tanstack/react-router';
import { Camera, CameraOff, ImageUp, Search, Square } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { api } from '../../lib/api-client';
import { ApiError, toApiError, userMessage } from '../../lib/errors';
import '../../styles/issue.css';
import '../../styles/scan.css';
import { isNative } from '../../native/platform';
import { IssueNotFound } from '../issue/IssueNotFound';
import { decodeFile } from './decode';
import { scanTarget } from './target';
import { useCamera, type CameraProblem } from './useCamera';

const REFUSED: Record<CameraProblem, { title: string; help: string }> = {
  denied: { title: 'Camera access is blocked.', help: isNative ? 'Open this app in your phone’s settings, allow the camera, then try again.' : 'Open the site settings from the icon beside the web address, allow the camera, then try again.' },
  'in-use': { title: 'Another app is using the camera.', help: 'Close it, then try again.' },
  insecure: { title: 'The camera needs a secure address.', help: 'Open this site with https at the start of its address.' },
  unavailable: { title: 'No camera was found on this device.', help: 'Open the tag in one of the other ways on this page.' },
};
type Way = 'camera' | 'photo' | 'typed';

/** FR-10: camera scan, QR from a gallery photo, or a typed ID. */
export function ScanPage() {
  const navigate = useNavigate();
  const [manual, setManual] = useState('');
  // A failure is said beside the way that was tried.
  const [message, setMessage] = useState<{ way: Way; text: string } | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [busy, setBusy] = useState<Way | null>(null);

  /** Typed or scanned IDs are checked first, so an unknown one shows the not-found card in place. */
  async function open(text: string, way: Way) {
    setMessage(null);
    setMissing(null);
    const target = scanTarget(text);
    if (!target) {
      return setMessage({ way, text: way === 'typed' ? 'Type the whole number, like NITW-K18-7K4Q9M.' : 'That is not a hostel complaint or door tag.' });
    }
    if (target.kind === 'report') return void navigate({ to: '/report', search: target.search });
    setBusy(way);
    try {
      const res = await api.api.issues[':publicId'].$get({ param: { publicId: target.publicId } });
      if (!res.ok) throw await toApiError(res);
      void navigate({ to: '/i/$issueId', params: { issueId: target.publicId } });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) setMissing(target.publicId);
      else setMessage({ way, text: userMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  const camera = useCamera((text) => void open(text, 'camera'));
  const onPhoto = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = ''; // so the same photo can be chosen again
    setMessage(null);
    setBusy('photo');
    const text = await decodeFile(file).catch(() => null);
    setBusy(null);
    if (text) await open(text, 'photo');
    else setMessage({ way: 'photo', text: 'No QR code found in that photo. Try a closer, sharper shot.' });
  };

  const live = camera.state === 'scanning';
  const refused = camera.state in REFUSED ? REFUSED[camera.state as CameraProblem] : null;
  const starting = camera.state === 'starting';
  const errorFor = (way: Way) => message?.way === way && <p id={`scan-${way}-error`} className="problem" role="alert">{message.text}</p>;
  const looksWrong = manual.trim().length > 0 && !manual.includes('/') && !isPublicId(manual.trim().toUpperCase());

  return (
    <div className="ticket-page scan">
      <PageHeader title="Scan a tag" lead="The tag on a washroom or cooler door starts a report for that place. A tag at a repair opens its report." />
      <section className="scan-camera" aria-label="Camera">
        <div className="viewfinder" data-live={live}>
          <video ref={camera.video} className="scan-video" playsInline muted hidden={!live} />
          <span className="viewfinder-corners" aria-hidden="true"><i /><i /><i /><i /></span>
          {!live && (
            <div className="viewfinder-start">
              {refused && (
                <div className="scan-refused" role="alert">
                  <CameraOff size={28} aria-hidden="true" />
                  <p><strong>{refused.title}</strong> {refused.help}</p>
                </div>
              )}
              <button type="button" className="primary" onClick={() => void camera.start()} disabled={starting || busy === 'camera'}>
                <Camera size={20} />{busy === 'camera' ? 'Opening the tag…' : starting ? 'Starting the camera…' : refused ? 'Try the camera again' : 'Scan with camera'}
              </button>
              {!refused && <p className="hint">Your {isNative ? 'phone' : 'browser'} asks before it turns the camera on. Nothing is recorded.</p>}
            </div>
          )}
        </div>
        {live && <p className="scan-live"><span role="status">Hold the QR code inside the frame.</span><button type="button" onClick={camera.stop}><Square size={16} />Stop camera</button></p>}
        {errorFor('camera')}
      </section>
      <section className="scan-other" aria-labelledby="scan-other-title">
        <h2 id="scan-other-title">Other ways to open a tag</h2>
        <div className="scan-way">
          <label className="button">
            <ImageUp size={18} />{busy === 'photo' ? 'Reading the photo…' : 'Choose a photo of the tag'}
            <input type="file" accept="image/*" className="visually-hidden" disabled={busy !== null} onChange={(e) => void onPhoto(e.currentTarget)} />
          </label>
          {errorFor('photo')}
        </div>
        <form noValidate onSubmit={(e) => {
          e.preventDefault();
          void open(manual, 'typed');
        }}>
          <label>
            Type the report number
            <input className="mono" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="NITW-K18-7K4Q9M" autoCapitalize="characters" autoComplete="off" spellCheck={false}
              enterKeyHint="go" aria-invalid={message?.way === 'typed'} aria-describedby="scan-id-hint scan-typed-error" />
          </label>
          <p id="scan-id-hint" className="hint">{looksWrong ? 'Numbers look like NITW-MEGA-XXXXXX or NITW-K18-XXXXXX.' : 'It is printed under the QR code.'}</p>
          {errorFor('typed')}
          <button type="submit" disabled={busy !== null}><Search size={18} />{busy === 'typed' ? 'Opening…' : 'Open report'}</button>
        </form>
      </section>
      {missing && <div className="scan-missing"><IssueNotFound id={missing} inline /></div>}
    </div>
  );
}
