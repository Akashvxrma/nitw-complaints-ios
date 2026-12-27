import { Capacitor } from '@capacitor/core';

/** True inside the installed app; false in a browser and in tests. */
export const isNative = Capacitor.isNativePlatform();
