// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { render, settle } from '../../test-dom';
import { HostelScene } from './HostelScene';

vi.mock('./Canvas', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

it('keeps the drawing when the 3D code cannot be fetched', async () => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal('requestIdleCallback', (run: () => void) => setTimeout(run, 0));
  vi.stubGlobal('cancelIdleCallback', clearTimeout);
  const { host } = await render(<HostelScene url="/m.glb" paints={new Map()} frame={[]} isPlace={() => false} label="Model"><p>Drawing</p></HostelScene>);
  for (let i = 0; i < 20; i++) await settle();
  expect(host.textContent).toContain('Drawing');
  expect(host.querySelector('.scene-canvas')).toBeNull();
  expect(host.querySelector('button')).toBeNull(); // nothing is offered that cannot work
});
