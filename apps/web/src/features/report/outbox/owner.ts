/** Also how the other tabs hear about a sign-in or sign-out (auth/api). */
export const USER_KEY = 'hostel-last-user';

export const rememberUser = (id: string) => window.localStorage.setItem(USER_KEY, id);
export const lastUserId = () => window.localStorage.getItem(USER_KEY);
/** Sign-out must also forget who was here. */
export const forgetUser = () => window.localStorage.removeItem(USER_KEY);

let unreachable = false;
/** Whether the last session restore went without an answer (dead Wi-Fi that still reports "online"). */
export const markUnreachable = (value: boolean) => (unreachable = value);
export const serverUnreachable = () => unreachable || !navigator.onLine;
