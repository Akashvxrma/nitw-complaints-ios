import type { HostelCode } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { userMessage } from '../../lib/errors';
import { FeedRow } from './FeedRow';
import { useFeed } from './queries';
import { isFiltered, type FeedSearch } from './search';

export function FeedList({ hostel, search, canVote }: { hostel: HostelCode; search: FeedSearch; canVote: boolean }) {
  const feed = useFeed(hostel, search);
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];

  if (feed.isPending) return <Skeleton rows={5} height={104} label="Loading complaints…" />;
  if (feed.isError && !items.length) {
    return (
      <div className="empty queue-empty" role="alert">
        <h2>The complaints did not load</h2>
        <p>{userMessage(feed.error)}</p>
        <button type="button" onClick={() => void feed.refetch()}>Try again</button>
      </div>
    );
  }
  if (!items.length) {
    return isFiltered(search)
      ? <EmptyState title="Nothing matches these filters">Try another floor or kind, or clear the filters.</EmptyState>
      : <EmptyState title="Nothing is waiting to be fixed" action={canVote ? <Link to="/report" className="button primary">Report a problem</Link> : undefined}>If something in the building is broken, be the first to say so.</EmptyState>;
  }
  return (
    <>
      <ol className="feed-list" aria-busy={feed.isPlaceholderData}>
        {items.map((item) => <FeedRow key={item.publicId} item={item} canVote={canVote} />)}
      </ol>
      {feed.isError && <p className="problem" role="alert">{userMessage(feed.error)}</p>}
      {feed.hasNextPage && <button type="button" className="feed-more" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>{feed.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
    </>
  );
}
