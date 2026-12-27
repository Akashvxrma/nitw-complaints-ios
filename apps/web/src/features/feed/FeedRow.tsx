import { CATEGORY_LABELS, type FeedItem } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { MessageSquare, TriangleAlert } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { apiBaseUrl } from '../../lib/api-client';
import { ago } from '../../lib/time';
import { CATEGORY_ICONS } from '../report/category-icons';
import { UpvoteButton } from './UpvoteButton';

/** The place as the API words it: a bedroom stops at its floor for everyone but its resident and staff. */
export function FeedRow({ item, canVote }: { item: FeedItem; canVote: boolean }) {
  const Icon = CATEGORY_ICONS[item.category];
  return (
    <li className="feed-row">
      {item.thumbnailUrl
        ? <img className="feed-thumb" src={new URL(item.thumbnailUrl, apiBaseUrl).href} alt="" width={76} height={76} loading="lazy" />
        : <span className="feed-thumb"><Icon size={26} aria-hidden="true" /></span>}
      <div className="feed-main">
        <h3><Link to="/i/$issueId" params={{ issueId: item.publicId }}>{item.title}</Link></h3>
        <p className="feed-place">{item.place.label}</p>
        <p className="strip">
          <StatusBadge status={item.status} sla={item.sla} />
          {item.severity === 'high' && <span className="badge sev-high"><TriangleAlert size={15} aria-hidden="true" />High severity</span>}
          <span className="hint">{CATEGORY_LABELS[item.category]}, {ago(item.createdAt)}{item.isMine ? ', reported by you' : ''}</span>
          {item.detailCount > 0 && <span className="hint feed-details"><MessageSquare size={15} aria-hidden="true" />{item.detailCount} added detail{item.detailCount === 1 ? '' : 's'}</span>}
        </p>
      </div>
      <UpvoteButton publicId={item.publicId} title={item.title} upvotes={item.upvotes} hasUpvoted={item.hasUpvoted} canVote={canVote && item.status !== 'Resolved' && item.status !== 'Archived'} />
    </li>
  );
}
