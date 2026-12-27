import type { BulkAcknowledgeResult, StatusChangeInput, TicketInput, ReassignInput, TriageList, TriageQuery } from '@complaints/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { toApiError } from '../../lib/errors';
import { useSession } from '../../lib/session';

export function useQueue(filter: TriageQuery, enabled: boolean) {
  const { user } = useSession();
  return useQuery({
    queryKey: ['triage', user?.id ?? null, filter],
    enabled,
    queryFn: async (): Promise<TriageList> => {
      const res = await api.api.triage.$get({ query: filter });
      if (!res.ok) throw await toApiError(res);
      return res.json();
    },
    refetchInterval: 60_000,
  });
}

export type Action =
  | { kind: 'acknowledge'; publicIds: string[] }
  | { kind: 'status'; publicId: string; input: StatusChangeInput }
  | { kind: 'ticket'; publicId: string; input: TicketInput }
  | { kind: 'reassign'; publicId: string; input: ReassignInput };

function send(action: Action): Promise<Response> {
  if (action.kind === 'acknowledge') return api.api.triage['bulk-acknowledge'].$post({ json: { publicIds: action.publicIds } });
  const param = { publicId: action.publicId };
  if (action.kind === 'status') return api.api.issues[':publicId'].status.$patch({ param, json: action.input });
  if (action.kind === 'ticket') return api.api.triage[':publicId'].ticket.$patch({ param, json: action.input });
  return api.api.triage[':publicId'].reassign.$patch({ param, json: action.input });
}

/** The bulk answer says which reports had already moved on; the other writes have nothing to add. */
export type Done = BulkAcknowledgeResult | null;

export function useTriageAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: Action): Promise<Done> => {
      const res = await send(action);
      if (!res.ok) throw await toApiError(res);
      return action.kind === 'acknowledge' ? ((await res.json()) as BulkAcknowledgeResult) : null;
    },
    // Waits for the queue, so a row stays busy until it shows its new state and cannot be pressed twice.
    onSettled: () => {
      for (const key of ['issue', 'feed', 'live', 'metrics', 'notifications']) void client.invalidateQueries({ queryKey: [key] });
      return client.invalidateQueries({ queryKey: ['triage'] });
    },
  });
}
