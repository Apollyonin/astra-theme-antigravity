import { copyFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateStudioTokensCss, generateTokensCss, PRESETS } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '..');
const distDir = resolve(rootDir, 'dist');

writeFileSync(resolve(distDir, 'tokens.css'), generateTokensCss(), 'utf8');
writeFileSync(resolve(distDir, 'studio-tokens.css'), generateStudioTokensCss(), 'utf8');
copyFileSync(resolve(rootDir, 'src', 'fonts.css'), resolve(distDir, 'fonts.css'));
copyFileSync(resolve(rootDir, 'src', 'hud-fonts.css'), resolve(distDir, 'hud-fonts.css'));
writeFileSync(resolve(distDir, 'presets.json'), JSON.stringify(PRESETS, null, 2) + '\n', 'utf8');

console.log('[design-tokens] emitted tokens.css, studio-tokens.css, fonts.css, presets.json');
