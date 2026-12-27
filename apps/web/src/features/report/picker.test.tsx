// @vitest-environment happy-dom
import { Camera } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '../../test-dom';

vi.mock('../../native/platform', () => ({ isNative: true }));
import { addFiles, NO_MEDIA } from './media/capture';
import { Picker } from './Picker';

describe('Picker in the app', () => {
  it('asks for exactly image/* with the camera, and still names the types for the gallery', async () => {
    const { host } = await render(<><Picker label="Take" icon={Camera} camera onFiles={() => {}} /><Picker label="Choose" icon={Camera} onFiles={() => {}} /></>);
    const [camera, gallery] = [...host.querySelectorAll('input')];
    expect(camera!.accept).toBe('image/*');
    expect(gallery!.accept).toContain('image/jpeg,image/png');
  });
  it('leaves refusing other files to the media step', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('The source image could not be decoded.', 'InvalidStateError')));
    await expect(addFiles(NO_MEDIA, [new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })])).rejects.toThrow('decoded');
    await expect(addFiles(NO_MEDIA, [new File(['x'], 'a.mov', { type: 'video/quicktime' })])).rejects.toThrow();
    vi.unstubAllGlobals();
  });
});
