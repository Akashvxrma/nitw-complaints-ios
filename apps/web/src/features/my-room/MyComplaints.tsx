import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { useDrafts } from '../report/outbox';
import { DeviceTab } from './DeviceTab';
import { Inbox } from './Inbox';
import { IssueList } from './IssueList';
import { useInbox, useMyReports } from './queries';
import { Tabs } from './Tabs';

type Tab = 'reported' | 'watching' | 'device' | 'notifications';

/** Said once, under the tabs, so nobody has to guess what a tab holds. */
const ABOUT: Record<Tab, string> = {
  reported: 'Problems you reported with your name.',
  watching: 'Problems others reported that you upvoted or added to.',
  device: 'Kept only in this browser: anonymous reports, and any still waiting to be sent.',
  notifications: 'Changes to complaints you made or follow.',
};

export function MyComplaints() {
  const { user } = useSession();
  const drafts = useDrafts().length;
  const [picked, setPicked] = useState<Tab | null>(null);
  const reports = useMyReports();
  const unread = useInbox().data?.unread ?? 0;
  // Without a connection this browser is the only place with anything to show.
  const tab = picked ?? (user ? 'reported' : 'device');

  const content = () => {
    if (tab === 'device') return <DeviceTab />;
    if (!user) return <EmptyState title="You are offline">This list comes back when you are online again.</EmptyState>;
    if (tab === 'notifications') return <Inbox />;
    if (reports.error) {
      return (
        <div className="empty queue-empty" role="alert">
          <h3>Your complaints could not load</h3>
          <p className="problem">{userMessage(reports.error)}</p>
          <button type="button" onClick={() => void reports.refetch()}>Try again</button>
        </div>
      );
    }
    if (!reports.data) return <Skeleton height={112} label="Loading your complaints…" />;
    if (reports.data[tab].length) return <IssueList issues={reports.data[tab]} />;
    return tab === 'reported'
      ? <EmptyState title="You have not reported anything">Send a report and you can follow it here until it is fixed. Anonymous ones are under This device.</EmptyState>
      : <EmptyState title="You are not following anything" action={<Link to="/" className="button">See the complaints</Link>}>Upvote a complaint and you can follow it here.</EmptyState>;
  };

  return (
    <section className="stack" aria-labelledby="mine-title">
      <h2 id="mine-title">My complaints</h2>
      <Tabs<Tab> current={tab} onChange={setPicked} items={[
        { id: 'reported', label: 'Reported', count: reports.data?.reported.length },
        { id: 'watching', label: 'Following', count: reports.data?.watching.length },
        { id: 'notifications', label: 'Updates', count: unread, news: true },
        { id: 'device', label: 'This device', count: drafts },
      ]}>
        <p className="hint">{ABOUT[tab]}</p>
        {content()}
      </Tabs>
    </section>
  );
}
