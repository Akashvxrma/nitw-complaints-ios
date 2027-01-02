// In-memory stand-in for the R2 calls the API makes: put, head, get (with an { offset, length } range), list, delete.
import type { R2Bucket } from '@cloudflare/workers-types';

type Stored = { bytes: Uint8Array; uploaded?: Date; httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> };

export function memoryBucket() {
  const objects = new Map<string, Stored>();
  const describe = (key: string) => {
    const o = objects.get(key);
    return o && { key, size: o.bytes.length, uploaded: o.uploaded ?? new Date(), httpEtag: `"${key}"`, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata };
  };
  const bucket = {
    objects,
    async put(key: string, value: ArrayBuffer | Uint8Array, { onlyIf, ...options }: Omit<Stored, 'bytes'> & { onlyIf?: unknown } = {}) {
      // The one condition the API uses: If-None-Match: *.
      if (onlyIf && objects.has(key)) return null;
      objects.set(key, { bytes: new Uint8Array(value as ArrayBuffer).slice(), ...options });
      return describe(key);
    },
    async head(key: string) {
      return describe(key) ?? null;
    },
    async get(key: string, options?: { range?: { offset: number; length: number } }) {
      const meta = describe(key);
      if (!meta) return null;
      const all = objects.get(key)!.bytes;
      const { offset = 0, length = all.length } = options?.range ?? {};
      return { ...meta, range: options?.range, body: new Blob([all.slice(offset, offset + length) as BlobPart]).stream() };
    },
    async list({ startAfter = '', limit = 1000 }: { startAfter?: string; limit?: number } = {}) {
      const after = [...objects.keys()].sort().filter((k) => k > startAfter);
      return { objects: after.slice(0, limit).map((k) => describe(k)!), truncated: after.length > limit };
    },
    async delete(keys: string | string[]) {
      for (const key of [keys].flat()) objects.delete(key);
    },
  };
  return bucket as typeof bucket & R2Bucket;
}
