import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearWatchlist, readWatchlist, unwatch, watch } from './watchlist';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
  });
});

describe('anonymous watchlist', () => {
  it('keeps one entry per issue, newest first, and can be cleared', () => {
    watch({ publicId: 'A', title: 'first', kind: 'reported' });
    watch({ publicId: 'B', title: 'second', kind: 'observed' });
    watch({ publicId: 'A', title: 'first again', kind: 'reported' });
    expect(readWatchlist().map((w) => w.publicId)).toEqual(['A', 'B']);
    unwatch('A');
    expect(readWatchlist().map((w) => w.publicId)).toEqual(['B']);
    clearWatchlist();
    expect(readWatchlist()).toEqual([]);
  });

  it('treats a damaged value as empty', () => {
    store.set('hostel-anon-watch', '{not json');
    expect(readWatchlist()).toEqual([]);
  });
});
