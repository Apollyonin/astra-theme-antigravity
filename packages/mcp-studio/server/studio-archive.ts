import { gunzipSync } from 'node:zlib';

const BLOCK = 512;
const invalid = (reason: string): never => { throw new Error('Invalid Studio tar: ' + reason); };

// pack-release.mjs emits short ASCII paths under a single versioned wrapper.
// Extract regular files into memory only. Never interpret links or extended paths.
export function extractStudio(archive: Buffer, version: string): Map<string, Buffer> {
  const tar = gunzipSync(archive, { maxOutputLength: 64 * 1024 * 1024 });
  const root = 'ad-astra-studio-' + version + '/';
  const files = new Map<string, Buffer>();
  if (tar.length % BLOCK) invalid('partial block');
  for (let offset = 0; offset < tar.length;) {
    const header = tar.subarray(offset, offset + BLOCK);
    if (header.every(byte => byte === 0)) {
      if (tar.length - offset < 2 * BLOCK || tar.subarray(offset).some(Boolean)) invalid('end marker');
      return files;
    }
    const field = (start: number, size: number) =>
      header.toString('latin1', start, start + size).replace(/\0+$/, '');
    const octal = (start: number, size: number) => {
      const value = field(start, size).trim().replace(/\0$/, '');
      if (!/^[0-7]+$/.test(value)) invalid('numeric field');
      return parseInt(value, 8);
    };
    const sum = header.reduce((n, b, i) => n + (i >= 148 && i < 156 ? 32 : b), 0);
    if (sum !== octal(148, 8)) invalid('header checksum');
    const name = field(0, 100);
    const type = header[156];
    const size = octal(124, 12);
    offset += BLOCK;
    if (!name.startsWith(root) || field(345, 155) || !/^[a-zA-Z0-9._/-]+$/.test(name)
      || name.split('/').some(part => part === '.' || part === '..') || name.includes('//')) {
      invalid('unsafe path ' + name);
    }
    if (type === 53 && size === 0) continue;
    const rel = name.slice(root.length);
    if ((type !== 48 && type !== 0) || !rel || rel.endsWith('/') || files.has(rel)
      || offset + size > tar.length) invalid('unsupported or truncated entry ' + name);
    files.set(rel, tar.subarray(offset, offset + size));
    offset += Math.ceil(size / BLOCK) * BLOCK;
  }
  return invalid('missing end marker');
}
