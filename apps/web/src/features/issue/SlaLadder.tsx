// FR-24: the four-tier ladder and the contact card for whoever holds it now.
import { SLA, type IssueDetail } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { useMutation } from '@tanstack/react-query';
import { Check, Megaphone } from 'lucide-react';
import { ContactCard } from '../../components/ContactCard';
import { api } from '../../lib/api-client';
import { toApiError, userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { toast } from '../../lib/toast';
import { Fold } from './Fold';

export function SlaLadder({ issue }: { issue: IssueDetail }) {
  const { user } = useSession();
  const current = issue.ladder.find((c) => c.tier === issue.escalationTier) ?? issue.ladder[0];
  const open = issue.status !== 'Resolved' && issue.status !== 'Archived';
  const tap = useMutation({
    mutationFn: async () => {
      const res = await api.api.issues[':publicId'].escalate.$post({ param: { publicId: issue.publicId }, json: { channel: 'EMAIL' } });
      if (!res.ok) throw await toApiError(res);
    },
    onSuccess: () => toast('Escalation recorded'),
  });

  return (
    <Fold title="Who is responsible" summary={current ? `Now with the ${current.roleTitle}` : 'Contacts and escalation'}>
      <ol className="rungs" aria-label="Escalation tiers">
        {issue.ladder.map((c) => (
          <li key={c.tier} data-reached={c.tier <= issue.escalationTier} aria-current={c.tier === issue.escalationTier ? 'step' : undefined}>
            <b>Tier {c.tier}</b> {c.roleTitle}
          </li>
        ))}
      </ol>
      <p className="hint">Tier 2 is alerted at {SLA.escalateAt[2] * 100}% of the time allowed, Tier 3 at {SLA.escalateAt[3] * 100}%.</p>
      {current && <ContactCard contact={current} heading={HOSTELS[issue.place.hostelCode].shortName} />}
      {user && open && current && (
        <button type="button" disabled={tap.isPending || tap.isSuccess} onClick={() => tap.mutate()}>
          {tap.isSuccess ? <Check size={18} /> : <Megaphone size={18} />}
          {tap.isSuccess ? 'Escalation recorded' : 'Record that I escalated this'}
        </button>
      )}
      {tap.error && <p className="problem" role="alert">{userMessage(tap.error)}</p>}
    </Fold>
  );
}
