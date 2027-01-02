import type { MyReports, NotificationFrequency, NotificationList } from '@complaints/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { toApiError } from '../../lib/errors';
import { useSession } from '../../lib/session';

/** An update that was not there before says what changed elsewhere, so the pages about it are asked for again, and only then. */
export function followNews(client: QueryClient, before: NotificationList | undefined, now: NotificationList) {
  if (!before) return;
  const known = new Set(before.items.map((n) => n.id));
  const fresh = now.items.filter((n) => !known.has(n.id));
  if (!fresh.length) return;
  for (const id of new Set(fresh.map((n) => n.publicId))) if (id) void client.invalidateQueries({ queryKey: ['issue', id] });
  for (const key of ['my-reports', 'feed', 'live', 'triage']) void client.invalidateQueries({ queryKey: [key] });
}

/** Also drives the unread badge in the shell, so it polls. */
export function useInbox() {
  const { user } = useSession();
  const client = useQueryClient();
  const queryKey = ['notifications', user?.id ?? null];
  return useQuery({
    queryKey,
    enabled: !!user,
    queryFn: async (): Promise<NotificationList> => {
      const res = await api.api.notifications.$get();
      if (!res.ok) throw await toApiError(res);
      const now: NotificationList = await res.json();
      followNews(client, client.getQueryData<NotificationList>(queryKey), now);
      return now;
    },
    refetchInterval: 60_000,
  });
}

export function useMyReports() {
  const { user } = useSession();
  return useQuery({
    queryKey: ['my-reports', user?.id ?? null],
    enabled: !!user,
    queryFn: async (): Promise<MyReports> => {
      const res = await api.api['my-reports'].$get();
      if (!res.ok) throw await toApiError(res);
      return res.json();
    },
  });
}

function useInboxAction<T>(run: (input: T) => Promise<Response>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => {
      const res = await run(input);
      if (!res.ok) throw await toApiError(res);
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export const useMarkRead = () => useInboxAction<string>((id) => api.api.notifications[':id'].read.$patch({ param: { id } }));
export const useSetFrequency = () =>
  useInboxAction<NotificationFrequency>((frequency) => api.api.notifications.preferences.$patch({ json: { frequency } }));
