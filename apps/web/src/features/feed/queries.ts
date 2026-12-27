import type { FeedPage, HostelCode, UpvoteResult } from '@complaints/shared';
import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { unwrap, userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { feedQuery, type FeedSearch } from './search';
import { toggled, writeVotes } from './votes';

export function useFeed(hostel: HostelCode, search: FeedSearch) {
  const query = feedQuery(search, hostel);
  return useInfiniteQuery({
    queryKey: ['feed', query],
    queryFn: ({ pageParam }) => unwrap<FeedPage>(api.api.feed.$get({ query: feedQuery(search, hostel, pageParam) })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** Presses take effect at once and are sent in order, so pressing twice ends where it began. */
export function useUpvote(publicId: string) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: `upvote-${publicId}` },
    mutationFn: (on: boolean) => {
      const { upvote } = api.api.issues[':publicId'];
      return unwrap<UpvoteResult>(on ? upvote.$post({ param: { publicId } }) : upvote.$delete({ param: { publicId } }));
    },
    onMutate: async (on) => {
      // A list on its way back from the server would undo the press.
      await Promise.all([client.cancelQueries({ queryKey: ['feed'] }), client.cancelQueries({ queryKey: ['issue', publicId] })]);
      writeVotes(client, publicId, (now) => toggled(now, on));
    },
    onSuccess: (result) => writeVotes(client, publicId, () => result),
    onError: (error, on) => {
      writeVotes(client, publicId, (now) => toggled(now, !on));
      toast(`Your upvote was not saved. ${userMessage(error)}`, true);
    },
  });
}
