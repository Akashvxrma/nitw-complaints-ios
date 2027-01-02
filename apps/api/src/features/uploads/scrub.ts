// NFR-03 defence in depth: blank EXIF/XMP/location blocks even if a client skips its own re-encode.
// Blocks are overwritten in place (same length), so offsets inside the file stay valid.
import type { MediaType } from '@complaints/shared';

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
const write = (b: Uint8Array, at: number, text: string) => [...text].forEach((ch, i) => (b[at + i] = ch.charCodeAt(0)));
const u32 = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset).getUint32(at);

/** Returns the picture up to its end marker: some phones append a second picture, with its own location, after it. */
function jpeg(b: Uint8Array): Uint8Array {
  for (let i = 2; i + 2 <= b.length && b[i] === 0xff; ) {
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i++; // a fill byte before the marker
      continue;
    }
    if (marker === 0xd9) return b.subarray(0, i + 2);
    if (i + 4 > b.length) return b;
    const length = (b[i + 2]! << 8) | b[i + 3]!;
    if (marker === 0xe1 || marker === 0xed) {
      b[i + 1] = 0xfe; // becomes an empty comment
      b.fill(0, i + 4, i + 2 + length);
    }
    i += 2 + length;
    // Compressed data follows a scan header; in it ff is always followed by 00 or a restart marker.
    // Jump from one ff to the next: this pass over megabytes is most of an upload's CPU time.
    if (marker === 0xda) {
      let at = b.indexOf(0xff, i);
      while (at >= 0 && (b[at + 1] === 0 || (b[at + 1]! >= 0xd0 && b[at + 1]! <= 0xd7))) at = b.indexOf(0xff, at + 1);
      i = at < 0 ? b.length : at;
    }
  }
  return b;
}

function webp(b: Uint8Array) {
  const view = new DataView(b.buffer, b.byteOffset);
  for (let i = 12; i + 8 <= b.length; ) {
    const type = ascii(b, i, i + 4);
    const size = view.getUint32(i + 4, true);
    if (type === 'EXIF' || type === 'XMP ') {
      write(b, i, 'JUNK');
      b.fill(0, i + 8, i + 8 + size);
    }
    i += 8 + size + (size % 2);
  }
}

/** PNG chunks carry checksums, so metadata chunks are cut out rather than blanked. */
function png(b: Uint8Array): Uint8Array {
  const keep = [b.subarray(0, 8)];
  for (let i = 8; i + 12 <= b.length; ) {
    const end = i + 12 + u32(b, i);
    if (!/^(eXIf|tEXt|zTXt|iTXt)$/.test(ascii(b, i + 4, i + 8))) keep.push(b.subarray(i, end));
    i = end;
  }
  const out = new Uint8Array(keep.reduce((sum, part) => sum + part.length, 0));
  keep.reduce((at, part) => (out.set(part, at), at + part.length), 0);
  return out;
}

/** Phones write GPS into moov/udta or moov/meta; those boxes become `free` padding. */
function mp4(b: Uint8Array, from = 0, to = b.length) {
  for (let i = from; i + 8 <= to; ) {
    let size = u32(b, i) || to - i;
    let header = 8;
    if (size === 1 && i + 16 <= to) {
      size = u32(b, i + 8) * 2 ** 32 + u32(b, i + 12); // 64-bit box length
      header = 16;
    }
    if (size < header || i + size > to) return; // malformed: leave it alone
    const type = ascii(b, i + 4, i + 8);
    if (type === 'udta' || type === 'meta' || type === 'uuid') {
      write(b, i + 4, 'free');
      b.fill(0, i + header, i + size);
    } else if (['moov', 'trak', 'mdia', 'moof', 'traf'].includes(type)) mp4(b, i + header, i + size);
    i += size;
  }
}

export function scrubMetadata(bytes: Uint8Array, type: MediaType): Uint8Array {
  if (type === 'image/png') return png(bytes);
  if (type === 'image/jpeg') return jpeg(bytes);
  if (type === 'image/webp') webp(bytes);
  if (type === 'video/mp4') mp4(bytes);
  return bytes;
}
