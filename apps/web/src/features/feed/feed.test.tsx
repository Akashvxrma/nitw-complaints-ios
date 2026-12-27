// @vitest-environment happy-dom
import type { FeedItem, FeedPage, IssueDetail } from '@complaints/shared';
import { QueryClient, skipToken, useQuery, type InfiniteData } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { click, render, settle } from '../../test-dom';
import { feedQuery, isFiltered, parseFeedSearch } from './search';
import { UpvoteButton } from './UpvoteButton';
import { toggled } from './votes';

const post = vi.hoisted(() => vi.fn());
const take = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api-client', () => ({ apiBaseUrl: 'http://api.test', api: { api: { issues: { ':publicId': { upvote: { $post: post, $delete: take } } } } } }));

const ID = 'NITW-K18-ABC123';
const item = { publicId: ID, title: 'Tap leaking', upvotes: 4, hasUpvoted: false } as FeedItem;
const FEED = ['feed', { hostel: 'K18' }];
const feed = (client: QueryClient) => client.getQueryData<InfiniteData<FeedPage>>(FEED)!.pages[0]!.items[0]!;

/** Reads its votes from the cache, as the list does. */
function Row() {
  const { data } = useQuery<InfiniteData<FeedPage>>({ queryKey: FEED, queryFn: skipToken });
  const now = data!.pages[0]!.items[0]!;
  return <UpvoteButton publicId={ID} title={now.title} upvotes={now.upvotes} hasUpvoted={now.hasUpvoted} canVote />;
}
async function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(FEED, { pages: [{ items: [item], nextCursor: null }], pageParams: [undefined] });
  client.setQueryData(['issue', ID], { publicId: ID, upvotes: 4, viewer: { hasUpvoted: false } } as IssueDetail);
  const { host } = await render(<Row />, client);
  return { client, press: () => click(host.querySelector('button')), state: () => [host.querySelector('button')!.getAttribute('aria-pressed'), host.querySelector('b')!.textContent] };
}

beforeEach(() => {
  post.mockReset();
  take.mockReset();
});

describe('upvoting', () => {
  it('shows at once, before the API answers, in the list and on the report', async () => {
    let answer!: (res: Response) => void;
    post.mockReturnValue(new Promise<Response>((done) => (answer = done)));
    const { client, press, state } = await setup();
    expect(state()).toEqual(['false', '4']);
    await press();
    expect(state()).toEqual(['true', '5']);
    expect(client.getQueryData<IssueDetail>(['issue', ID])).toMatchObject({ upvotes: 5, viewer: { hasUpvoted: true } });
    answer(Response.json({ upvotes: 7, hasUpvoted: true })); // others voted meanwhile
    await settle();
    await settle();
    expect(state()).toEqual(['true', '7']);
  });

  it('goes back when the API refuses', async () => {
    post.mockResolvedValue(Response.json({ error: { code: 'CONFLICT', message: 'This issue is archived', request_id: 'r' } }, { status: 409 }));
    const { client, press, state } = await setup();
    await press();
    await settle();
    await settle();
    expect(state()).toEqual(['false', '4']);
    expect(feed(client)).toMatchObject({ upvotes: 4, hasUpvoted: false });
  });

  it('is taken back with a second press', async () => {
    post.mockResolvedValue(Response.json({ upvotes: 5, hasUpvoted: true }));
    take.mockResolvedValue(Response.json({ upvotes: 4, hasUpvoted: false }));
    const { press, state } = await setup();
    await press();
    await settle();
    await press();
    await settle();
    expect(take).toHaveBeenCalledTimes(1);
    expect(state()).toEqual(['false', '4']);
  });

  it('never counts one person twice', () => {
    expect(toggled({ upvotes: 3, hasUpvoted: true }, true)).toEqual({ upvotes: 3, hasUpvoted: true });
    expect(toggled({ upvotes: 0, hasUpvoted: true }, false)).toEqual({ upvotes: 0, hasUpvoted: false });
  });
});

describe('feed filters', () => {
  it('ask for open complaints, hottest first, until something else is chosen', () => {
    expect(feedQuery({}, 'K18')).toEqual({ hostel: 'K18', state: 'open', sort: 'hot' });
    expect(feedQuery({ block: 'A', floor: 0, category: 'LIFT', state: 'fixed', sort: 'top' }, 'K18', 'c1'))
      .toEqual({ hostel: 'K18', block: 'A', floor: 0, category: 'LIFT', state: 'fixed', sort: 'top', cursor: 'c1' });
  });
  it('drop a part or floor the hostel does not have', () => {
    expect(feedQuery({ block: 'C', floor: 9 }, 'K18')).toEqual({ hostel: 'K18', floor: 9, state: 'open', sort: 'hot' });
    expect(feedQuery({ block: 'C', floor: 9 }, 'MEGA')).toEqual({ hostel: 'MEGA', block: 'C', state: 'open', sort: 'hot' });
  });
  it('keep only what a typed address may hold', () => {
    expect(parseFeedSearch({ hostel: 'BOYS', block: '<b>', floor: '-3', category: 'NOPE', state: 'open', sort: 'hot' })).toEqual({});
    expect(parseFeedSearch({ floor: '3', block: 'A', sort: 'new' })).toMatchObject({ floor: 3, block: 'A', sort: 'new' });
  });
  it('count as filters only when they narrow the list', () => {
    expect(isFiltered({ hostel: 'K18', sort: 'new' })).toBe(false);
    expect(isFiltered({ floor: 0 })).toBe(true);
  });
});
