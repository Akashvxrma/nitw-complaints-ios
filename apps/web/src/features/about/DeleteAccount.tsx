import type { SessionUser } from '@complaints/shared';
import { useMutation } from '@tanstack/react-query';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { InlineConfirm } from '../admin/InlineConfirm';
import { deleteAccount } from '../auth/api';

export function DeleteAccount({ user }: { user: SessionUser }) {
  const remove = useMutation({ mutationFn: deleteAccount, onSuccess: () => toast('Your account is deleted') });
  if (user.role !== 'STUDENT' && user.role !== 'STAFF') return <p>Your account can act for the hostel. Ask an admin to end your role first, then delete it here.</p>;
  return (
    <div className="stack">
      <InlineConfirm label="Delete my account" confirm="Delete my account" question={`This deletes the account of ${user.displayName}, and it cannot be undone.`} onConfirm={() => remove.mutateAsync()} />
      {remove.error && <p className="problem" role="alert">{userMessage(remove.error)}</p>}
    </div>
  );
}
