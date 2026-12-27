import { ChevronUp } from 'lucide-react';
import { useUpvote } from './queries';

type Props = { publicId: string; title: string; upvotes: number; hasUpvoted: boolean; /** False: the count alone, for staff, and once it is fixed. */ canVote: boolean; wide?: boolean };

const people = (n: number) => `${n} upvote${n === 1 ? '' : 's'}`;

/** "This affects me too." Press again to take it back. */
export function UpvoteButton({ publicId, title, upvotes, hasUpvoted, canVote, wide = false }: Props) {
  const vote = useUpvote(publicId);
  if (!canVote) return <p className="upvote" data-static="true" data-wide={wide}><ChevronUp size={20} aria-hidden="true" /><b className="mono">{upvotes}</b><span>{upvotes === 1 ? 'upvote' : 'upvotes'}</span></p>;
  return (
    <button type="button" className="upvote" data-wide={wide} aria-pressed={hasUpvoted} aria-label={`Upvote ${title}, ${people(upvotes)}`} onClick={() => vote.mutate(!hasUpvoted)}>
      <ChevronUp size={20} aria-hidden="true" /><b className="mono">{upvotes}</b><span>{hasUpvoted ? (wide ? 'You upvoted this' : 'Upvoted') : 'Upvote'}</span>
    </button>
  );
}
