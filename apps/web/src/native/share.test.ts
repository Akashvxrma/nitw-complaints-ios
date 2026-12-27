// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ isNative: true }));
const share = vi.hoisted(() => vi.fn());
const files = vi.hoisted(() => ({ rmdir: vi.fn(), writeFile: vi.fn() }));
vi.mock('./platform', () => platform);
vi.mock('@capacitor/share', () => ({ Share: { share } }));
vi.mock('@capacitor/filesystem', () => ({ Filesystem: files, Directory: { Cache: 'CACHE' } }));
import { saveFile, shareLink } from './share';

const link = { title: 'Broken tap', url: 'https://hostel.example.org/i/NITW-K18-ABC123' };
beforeEach(() => {
  platform.isNative = true;
  share.mockReset().mockResolvedValue({});
  files.rmdir.mockReset().mockResolvedValue(undefined);
  files.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/shared/tag.png' });
});
afterEach(() => vi.unstubAllGlobals());

describe('in the app', () => {
  it('shares a link, and takes a closed sheet for an answer', async () => {
    share.mockRejectedValue(new Error('Share canceled'));
    await expect(shareLink(link)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith(link);
  });
  it('passes on a real failure', async () => {
    share.mockRejectedValue(new Error('Unsupported url'));
    await expect(shareLink(link)).rejects.toThrow('Unsupported url');
  });
  it('clears the last file, writes to the cache only, and opens the sheet', async () => {
    files.rmdir.mockRejectedValue(new Error('Folder does not exist'));
    await saveFile('../k18 tag.png', 'data:image/png;base64,QUJD');
    expect(files.rmdir).toHaveBeenCalledWith({ path: 'shared', directory: 'CACHE', recursive: true });
    expect(files.writeFile).toHaveBeenCalledWith({ path: 'shared/.._k18_tag.png', directory: 'CACHE', data: 'QUJD', recursive: true });
    expect(share).toHaveBeenCalledWith({ title: '../k18 tag.png', files: ['file:///cache/shared/tag.png'] });
  });
  it('writes a Blob as base64', async () => {
    await saveFile('k18.csv', new Blob(['a,b'], { type: 'text/csv' }));
    expect(files.writeFile).toHaveBeenCalledWith(expect.objectContaining({ data: btoa('a,b') }));
  });
});

describe('in a browser', () => {
  beforeEach(() => void (platform.isNative = false));

  it('uses the browser’s sheet, where closing it copies nothing', async () => {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('', 'AbortError')), clipboard: { writeText } });
    await expect(shareLink(link)).resolves.toBe('shared');
    expect(writeText).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });
  it('copies the link where there is no sheet, and says when even that is refused', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(shareLink(link)).resolves.toBe('copied');
    writeText.mockRejectedValue(new Error('denied'));
    await expect(shareLink(link)).resolves.toBe('blocked');
  });
  it('downloads a file', async () => {
    const saved: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    await saveFile('tag.png', 'data:image/png;base64,QUJD');
    expect(saved).toEqual(['tag.png']);
    expect(files.writeFile).not.toHaveBeenCalled();
    click.mockRestore();
  });
});
