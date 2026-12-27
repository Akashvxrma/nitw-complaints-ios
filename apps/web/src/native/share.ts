import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './platform';

/** Android shares only from the cache, and the system may clear it. */
const FOLDER = { path: 'shared', directory: Directory.Cache };

/** Closing the sheet is a choice, not a failure. The plugin reports it only in words. */
async function openSheet(options: Parameters<typeof Share.share>[0]) {
  try {
    await Share.share(options);
  } catch (error) {
    if (!(error instanceof Error && /cancell?ed/i.test(error.message))) throw error;
  }
}

/** Opens the share sheet, or copies the link where there is none. `blocked`: neither worked, so show the link. */
export async function shareLink({ title, url }: { title: string; url: string }): Promise<'shared' | 'copied' | 'blocked'> {
  if (isNative) {
    await openSheet({ title, url });
    return 'shared';
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'blocked';
  }
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('The file could not be read'));
    reader.readAsDataURL(blob);
  });

function download(name: string, data: string | Blob) {
  const href = typeof data === 'string' ? data : URL.createObjectURL(data);
  Object.assign(document.createElement('a'), { href, download: name }).click();
  if (typeof data !== 'string') URL.revokeObjectURL(href);
}

/** Downloads a file (a data URL or a Blob). In the app, where downloads do not work, the share sheet offers to save or send it. */
export async function saveFile(name: string, data: string | Blob): Promise<void> {
  if (!isNative) return download(name, data);
  const url = typeof data === 'string' ? data : await toDataUrl(data);
  // The receiving app may read the file after the sheet has closed, so each one goes when the next is saved.
  await Filesystem.rmdir({ ...FOLDER, recursive: true }).catch(() => undefined);
  const { uri } = await Filesystem.writeFile({
    path: `${FOLDER.path}/${name.replace(/[^\w.-]/g, '_')}`,
    directory: FOLDER.directory,
    data: url.slice(url.indexOf(',') + 1),
    recursive: true,
  });
  await openSheet({ title: name, files: [uri] });
}
