// @vitest-environment happy-dom
import { focusManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { retryDelay, shouldRetry, watchAttention } from './query-client';

describe('asking again after a failure', () => {
  it('never repeats a refusal, and a fault or lost connection only twice', () => {
    for (const status of [401, 403, 404, 409, 429]) expect(shouldRetry(0, new ApiError(status)), String(status)).toBe(false);
    for (const error of [new ApiError(503), new TypeError('Failed to fetch')]) {
      expect(shouldRetry(1, error)).toBe(true);
      expect(shouldRetry(2, error)).toBe(false);
    }
  });
  it('waits longer the second time', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect([retryDelay(0), retryDelay(1)]).toEqual([1000, 2000]);
    vi.restoreAllMocks();
  });
});

describe('polling only while someone looks', () => {
  afterEach(() => vi.useRealTimers());
  const show = (state: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('stops in a hidden tab and on a page nobody touches, and starts again at once', () => {
    vi.useFakeTimers();
    const looked = vi.fn();
    watchAttention(1000);
    const stop = focusManager.subscribe((focused) => focused && looked());
    show('hidden');
    expect(focusManager.isFocused()).toBe(false);
    show('visible');
    expect(focusManager.isFocused()).toBe(true);

    vi.advanceTimersByTime(900);
    window.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(900);
    expect(focusManager.isFocused()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(focusManager.isFocused()).toBe(false);

    looked.mockClear();
    window.dispatchEvent(new Event('pointerdown'));
    expect(focusManager.isFocused()).toBe(true);
    expect(looked).toHaveBeenCalledTimes(1); // what is stale is asked for now
    vi.advanceTimersByTime(1000);
    expect(focusManager.isFocused()).toBe(false);
    stop();
  });
});
