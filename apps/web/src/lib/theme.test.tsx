// @vitest-environment happy-dom
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { render } from '../test-dom';

const { setColor, setStyle } = vi.hoisted(() => ({ setColor: vi.fn(() => Promise.resolve()), setStyle: vi.fn(() => Promise.resolve()) }));
vi.mock('../native/platform', () => ({ isNative: true }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isPluginAvailable: (name: string) => name === 'Backdrop' },
  registerPlugin: () => ({ setColor }),
  SystemBars: { setStyle },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT' },
}));
const { ThemeProvider, useTheme } = await import('./theme');

it('colours the strip behind the clock to match the theme chosen in the app', async () => {
  localStorage.clear();
  const Toggle = () => <button onClick={useTheme().toggle}>theme</button>;
  const { host } = await render(<ThemeProvider><Toggle /></ThemeProvider>);
  expect(setColor).toHaveBeenLastCalledWith({ color: '#ffffff' });
  await act(async () => host.querySelector('button')!.click());
  expect(setColor).toHaveBeenLastCalledWith({ color: '#131517' });
  expect(setStyle).toHaveBeenLastCalledWith({ style: 'DARK' });
});
