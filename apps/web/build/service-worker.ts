// Emits sw.js with the list of built files to keep for offline use. Hostel models (public/models), Draco and
// MediaPipe are left out on purpose: they are large, and the worker keeps each one after its first use.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { isNativeBuild } from './native-build.ts';

/** The font's alphabets this app does not write in. A browser that meets one still fetches it. */
const OTHER_SCRIPTS = /onest-(?!latin)[\w-]+\.woff2$/;

export function serviceWorker(): Plugin {
  let native = false;
  return {
    name: 'service-worker',
    enforce: 'post',
    configResolved(config) {
      native = isNativeBuild(config);
    },
    generateBundle(_options, bundle) {
      if (native) return; // the app is installed whole, and a worker would keep old files after an update
      // three.js is for /building alone, so it is not fetched ahead for people who never open that page.
      const isScene = (name: string) => {
        const file = bundle[name];
        return file?.type === 'chunk' && file.moduleIds.some((id) => id.includes('/node_modules/three/'));
      };
      const built = Object.keys(bundle).filter((name) => !name.endsWith('.map') && name !== 'index.html' && !isScene(name) && !OTHER_SCRIPTS.test(name));
      const version = createHash('sha256').update(built.join()).digest('hex').slice(0, 12);
      const precache = ['/', '/manifest.webmanifest', '/icon.svg', ...built.map((name) => `/${name}`)];
      const worker = readFileSync(resolve(import.meta.dirname, '../src/pwa/sw.js'), 'utf8')
        .replace('__VERSION__', version)
        .replace("['__PRECACHE__']", JSON.stringify(precache));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker });
    },
  };
}
