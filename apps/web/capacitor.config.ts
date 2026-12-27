import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';
import type {} from '@capacitor/splash-screen';

const CANVAS = '#ffffff'; // --bg-canvas of the light theme, which is the default

const config: CapacitorConfig = {
  appId: 'io.github.akashvxrma.nitwcomplaints',
  appName: 'Hostel Complaints',
  webDir: 'dist',
  // Logs include plugin calls, so tokens. 'debug' prints them in Debug builds only.
  loggingBehavior: 'debug',
  ios: {
    // The page draws under the notch and home indicator and pads itself with env(safe-area-inset-*).
    contentInset: 'never',
    backgroundColor: CANVAS,
  },
  plugins: {
    // startShell() hides the splash when the page is ready. The timer is only the fallback.
    SplashScreen: { launchAutoHide: true, launchShowDuration: 5000, launchFadeOutDuration: 200, backgroundColor: CANVAS, showSpinner: false },
    // Dark icons on the light theme until ThemeProvider applies the saved theme.
    SystemBars: { style: 'LIGHT', hidden: false, animation: 'FADE' },
    Keyboard: { resize: KeyboardResize.Native, autoBackdropColor: 'dom' },
    // Providers set to false are left out of the build. The Facebook SDK in particular must never ship.
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false }, logLevel: 1 },
  },
};

export default config;
