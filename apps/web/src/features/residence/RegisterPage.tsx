import { floorName, HOSTEL_CODES, type HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { refreshSession } from '../../lib/api-client';
import { ApiError } from '../../lib/errors';
import { sessionStore, useSession } from '../../lib/session';
import { toast } from '../../lib/toast';
import { useStepFocus } from '../report/useStepFocus';
import { Choices } from './Choices';
import { ConfirmStep } from './ConfirmStep';
import { useRegisterRoom } from './queries';
import type { RoomChoice } from './RoomPicker';
import { RoomStep } from './RoomStep';
import '../../styles/register.css';

type Step = 'hostel' | 'block' | 'floor' | 'room' | 'confirm';

/** A new student's first page: one question at a time, then what registering commits them to. */
export function RegisterPage() {
  const { user, movedOut } = useSession();
  const navigate = useNavigate();
  const register = useRegisterRoom();
  const [step, setStep] = useState<Step>('hostel');
  const [choice, setChoice] = useState<RoomChoice | null>(null);
  const root = useStepFocus(step);
  const [checking, setChecking] = useState(false);
  const checkAgain = () => {
    setChecking(true);
    refreshSession().catch(() => toast('No connection. Try again.', true)).finally(() => setChecking(false));
  };

  if (user?.role !== 'STUDENT' || (user.residence && !register.isPending && !register.isSuccess)) {
    return (
      <div className="page-state">
        <h1>{user?.residence ? `You live in room ${user.residence.roomLabel}` : 'Only students register a room'}</h1>
        <p>{user?.residence ? 'To move, open My room.' : 'Your account does not need one.'}</p>
        <button type="button" className="primary" onClick={() => void navigate({ to: user?.residence ? '/my-room' : '/' })}>{user?.residence ? 'Open My room' : 'Go on'}</button>
      </div>
    );
  }

  if (movedOut) {
    return (
      <div className="page-state">
        <h1>The hostel office must assign your room</h1>
        <p>You had a room here before and were moved out, so you cannot register again yourself. Ask your warden to give you a room, then check again.</p>
        <Link to="/directory" className="button primary">Who to call</Link>
        <button type="button" disabled={checking} onClick={checkAgain}>{checking ? 'Checking…' : 'Check again'}</button>
      </div>
    );
  }

  const next = (to: RoomChoice, then: Step) => {
    setChoice(to);
    setStep(then);
  };
  const confirm = () => {
    if (!choice?.placeId) return;
    register.mutate(choice.placeId, {
      onSuccess: ({ residence }) => {
        toast(`Room ${residence.roomLabel} is yours`);
        void navigate({ to: '/', replace: true });
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'ROOM_CHANGE_USED') sessionStore.update({ movedOut: true });
        // Perhaps registered a moment ago on another device: the session then brings the room, and this page says so.
        if (error instanceof ApiError && error.code === 'CONFLICT') void refreshSession().catch(() => undefined);
        // The bed is gone, so the choice is too.
        if (error instanceof ApiError && error.code === 'ROOM_FULL') {
          setChoice({ ...choice, placeId: null });
          setStep('room');
        }
      },
    });
  };

  return (
    <div ref={root} className="register">
      {step === 'hostel' && <Choices title="Which hostel do you live in?" lead="You see and report only what is broken in your own hostel." value={choice?.hostel}
        options={HOSTEL_CODES.map((code) => ({ value: code, label: HOSTELS[code].shortName }))}
        onPick={(code) => next({ hostel: code as HostelCode, placeId: null }, 'block')} />}
      {step === 'block' && choice && <Choices title={`Which ${HOSTELS[choice.hostel].partWord.toLowerCase()}?`} value={choice.block} onBack={() => setStep('hostel')}
        options={HOSTELS[choice.hostel].parts.map((part) => ({ value: part.code, label: part.name }))}
        onPick={(block) => next({ hostel: choice.hostel, block, placeId: null }, 'floor')} />}
      {step === 'floor' && choice?.block && <Choices title="Which floor?" size="small" value={choice.floor === undefined ? null : String(choice.floor)} onBack={() => setStep('block')}
        options={Array.from({ length: HOSTELS[choice.hostel].levels }, (_, floor) => ({ value: String(floor), label: floorName(floor) }))}
        onPick={(floor) => next({ ...choice, floor: Number(floor), placeId: null }, 'room')} />}
      {step === 'room' && choice?.block && choice.floor !== undefined && <RoomStep hostel={choice.hostel} block={choice.block} floor={choice.floor} value={choice.placeId} onBack={() => setStep('floor')}
        taken={register.error instanceof ApiError && register.error.code === 'ROOM_FULL'} onPick={(placeId) => { register.reset(); next({ ...choice, placeId }, 'confirm'); }} />}
      {step === 'confirm' && choice?.placeId && <ConfirmStep choice={choice} placeId={choice.placeId} busy={register.isPending} error={register.error} onBack={() => { register.reset(); setStep('room'); }} onConfirm={confirm} />}
    </div>
  );
}
