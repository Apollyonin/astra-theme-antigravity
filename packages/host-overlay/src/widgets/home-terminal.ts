import { NASALIZATION_RHINE_OS_SVG, type PhasePreset } from '@ad-astra/design-tokens';
import { findHomeTerminal } from '../dom-adapters/host-tagger';

let mounted: { anchor: HTMLElement; header: HTMLElement; cli: HTMLElement; phase: string } | undefined;
let tags = new Map<HTMLElement, Record<string, string>>();

function rail(id: string, markup: string): HTMLElement {
  const node = document.createElement('div');
  node.id = id;
  node.className = 'notranslate adastra-home-rail';
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = markup;
  return node;
}

export function syncHomeTerminal(enabled: boolean, preset?: PhasePreset): void {
  const home = enabled && preset ? findHomeTerminal() : undefined;
  const next = new Map<HTMLElement, Record<string, string>>();
  const mark = (el: HTMLElement, name: string, value = '1') => {
    const attrs = next.get(el) ?? {};
    attrs['data-astra-home-' + name] = value;
    next.set(el, attrs);
  };

  if (home) {
    mark(home.stage, 'stage');
    mark(home.greeting, 'greeting');
    if (home.prompts) {
      const [group, items] = home.prompts;
      mark(group, 'prompts');
      items.forEach((item, i) => {
        mark(item, 'prompt-item');
        mark(item, 'command', String(i + 1).padStart(2, '0'));
      });
    }
  }
  // Retain references so even a detached React subtree loses its decoration.
  for (const [el, attrs] of tags) {
    for (const name of Object.keys(attrs)) if (!next.get(el)?.[name]) el.removeAttribute(name);
  }
  for (const [el, attrs] of next) {
    for (const [name, value] of Object.entries(attrs)) {
      if (el.getAttribute(name) !== value) el.setAttribute(name, value);
    }
  }
  tags = next;

  const anchor = home?.greeting;
  if (mounted && (anchor !== mounted.anchor || !mounted.header.isConnected || !mounted.cli.isConnected)) {
    mounted.header.remove();
    mounted.cli.remove();
    mounted = undefined;
  }
  if (!anchor || !preset) return;
  if (!mounted) {
    const header = rail('adastra-home-clearance', `
      <span class="rh-node">${NASALIZATION_RHINE_OS_SVG} RHINE LAB // LONE TRAIL WORKING GROUP</span>
      <span class="rh-phase"></span>
      <span class="rh-auth">莱茵生命 · 孤星工作组 // 终端权限已核验</span>
      <span class="rh-auth">CLEARANCE: LEVEL-4 · TRIMOUNT NODE</span>`);
    const cli = rail('adastra-home-cli', `
      <span>RL-OS://TRIMOUNT/TERMINAL &gt; READY_FOR_DIRECTIVE<i></i></span>
      <span class="rh-live">● SESSION LIVE</span><span class="rh-quote"></span>`);
    // Leave React's heading, icon and command children untouched.
    const parent = anchor.parentElement!;
    const row = parent !== home.stage && parent.matches('.flex:not(.flex-col), .inline-flex:not(.flex-col)')
      && !parent.querySelector('button, .surface-composer') ? parent : anchor;
    row.before(header);
    row.after(cli);
    mounted = { anchor, header, cli, phase: '' };
  }
  if (mounted.phase !== preset.id) {
    mounted.phase = preset.id;
    mounted.header.querySelector('.rh-phase')!.textContent = `${preset.code} // ${preset.english}`;
    mounted.cli.querySelector('.rh-quote')!.textContent = `「${preset.epigraph}」`;
  }
}
