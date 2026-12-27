// FR-11 on /report: look for the same fault at this place before filing, and offer an upvote instead.
import type { Category, DuplicateCandidate, UpvoteResult } from '@complaints/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { unwrap } from '../../lib/errors';

type Where = { placeId: string | null; category: Category | null };

export function useDuplicates({ placeId, category }: Where) {
  return useQuery({
    queryKey: ['duplicates', placeId, category],
    enabled: !!placeId && !!category && navigator.onLine,
    queryFn: async () => (await unwrap<{ candidates: DuplicateCandidate[] }>(api.api.issues.duplicates.$get({ query: { placeId: placeId!, category: category! } }))).candidates,
    staleTime: 60_000,
    // A failed check must never block a report: treat it as "no duplicates".
    retry: false,
  });
}

export const upvoteExisting = (publicId: string) => unwrap<UpvoteResult>(api.api.issues[':publicId'].upvote.$post({ param: { publicId } }));
