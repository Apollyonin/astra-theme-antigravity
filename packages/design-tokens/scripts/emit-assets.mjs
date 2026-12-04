import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateStudioTokensCss, generateTokensCss, PRESETS } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(here, '..', 'dist');

writeFileSync(resolve(distDir, 'tokens.css'), generateTokensCss(), 'utf8');
writeFileSync(resolve(distDir, 'studio-tokens.css'), generateStudioTokensCss(), 'utf8');
writeFileSync(resolve(distDir, 'presets.json'), JSON.stringify(PRESETS, null, 2) + '\n', 'utf8');

console.log('[design-tokens] emitted tokens.css, studio-tokens.css, presets.json');
