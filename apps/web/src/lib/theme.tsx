import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isNative } from '../native/platform';

type Theme = 'dark' | 'light';
/** Android only: the colour behind the clock, where older webviews do not draw. --bg-canvas in styles/base.css. */
const Backdrop = registerPlugin<{ setColor(options: { color: string }): Promise<void> }>('Backdrop');
const CANVAS: Record<Theme, string> = { light: '#ffffff', dark: '#131517' };
const STORAGE_KEY = 'hostel-theme';
const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'light', toggle: () => {} });

// Light unless the person chose dark here.
const initial = (): Theme => (window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light');

/** Sets the theme on <html>; every colour in the stylesheets follows from it. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    // The phone's status bar follows the page, not the phone's own setting.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg-surface').trim());
    // The clock and battery follow the app's theme, not the phone's.
    if (isNative) void SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
    if (Capacitor.isPluginAvailable('Backdrop')) void Backdrop.setColor({ color: CANVAS[theme] });
  }, [theme]);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem(STORAGE_KEY, next);
    setTheme(next);
  };

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
