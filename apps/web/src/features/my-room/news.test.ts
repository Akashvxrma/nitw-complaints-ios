import type { NotificationList } from '@complaints/shared';
import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { followNews } from './queries';

vi.mock('../../lib/api-client', () => ({ api: {} }));
const list = (...ids: string[]) => ({ items: ids.map((id) => ({ id, publicId: `NITW-${id}` })) }) as unknown as NotificationList;

it('asks again for what an update is about, and for nothing when there is none', () => {
  const client = new QueryClient();
  const asked = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  followNews(client, undefined, list('a'));
  followNews(client, list('a', 'b'), list('a'));
  expect(asked).not.toHaveBeenCalled();
  followNews(client, list('a'), list('b', 'a'));
  const keys = asked.mock.calls.map(([filter]) => filter?.queryKey);
  expect(keys).toContainEqual(['issue', 'NITW-b']);
  expect(keys).not.toContainEqual(['issue', 'NITW-a']);
  expect(keys).toContainEqual(['my-reports']);
});
