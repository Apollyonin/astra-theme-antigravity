import { NASALIZATION_RHINE_OS_SVG, RHINE_INFINITY_SVG, type HomeStyleId, type PhasePreset } from '@ad-astra/design-tokens';
import { findHomeTerminal } from '../dom-adapters/host-tagger';

let mounted: { anchor: HTMLElement; stage: HTMLElement; composer: HTMLElement; nodes: HTMLElement[]; resize: ResizeObserver; layout: () => void; phase: string } | undefined;
let tags = new Map<HTMLElement, Record<string, string>>();

function rail(id: string, markup: string): HTMLElement {
  const node = document.createElement('section');
  node.id = id;
  node.className = 'notranslate adastra-home-rail';
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = markup;
  return node;
}

export function syncHomeTerminal(enabled: boolean, preset?: PhasePreset, homeStyle: HomeStyleId = 'ad-astra'): void {
  const home = enabled && preset && homeStyle === 'ad-astra' ? findHomeTerminal() : undefined;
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

  if (mounted && (home?.greeting !== mounted.anchor || home?.stage !== mounted.stage
    || home?.composer !== mounted.composer || mounted.nodes.some(node => !node.isConnected))) {
    mounted.resize.disconnect();
    mounted.nodes.forEach(node => node.remove());
    mounted = undefined;
  }
  if (!home || !preset) return;
  if (!mounted) {
    const { stage, greeting: anchor, composer } = home;
    const mission = rail('adastra-home-mission-bar', `
      <strong>OP. LONE TRAIL // RL-OS 3.6</strong>
      <span class="rh-link">● TRIMOUNT DOME // LINK NOMINAL</span>
      <span class="rh-coord">31°14'N · 121°28'E · ALT 35,786 KM</span>
      <span class="rh-phase"></span><span class="rh-memory">MEM 64K // BUS SYNC</span>`);
    const frame = rail('adastra-home-frame', `
      <span>SEC-01</span><span>TRM-04</span><span>ARC-09</span><span>ORB-12</span>
      <i class="rh-reticle"></i>`);
    const header = rail('adastra-home-clearance', `
      <div class="rh-row">
        <span class="rh-node">${NASALIZATION_RHINE_OS_SVG}${RHINE_INFINITY_SVG}
          <b>RHINE LAB // LONE TRAIL WORKING GROUP</b></span>
        <span class="rh-phase"></span>
      </div>
      <div class="rh-row rh-auth">
        <span>莱茵生命 · 孤星工作组 // 终端权限已核验</span>
        <span class="rh-level">CLEARANCE: LV.4 · TRIMOUNT</span>
      </div>`);
    const cli = rail('adastra-home-cli', `
      <div class="rh-row">
        <span>RL-OS://TRIMOUNT/TERMINAL &gt; READY_FOR_DIRECTIVE<i></i></span>
        <span class="rh-live">● SESSION LIVE</span>
      </div>
      <span class="rh-diag"><b>AUTH: VERIFIED</b><b>OPTICS: ACTIVE</b>
        <b>CHANNEL: RHINE-01</b><b class="rh-mode"></b></span>
      <span class="rh-quote"></span>`);
    const footer = rail('adastra-home-footer', `
      <span>[ENTER] TRANSMIT · [@] REFERENCE · [/] COMMANDS</span>
      <span>RHINE LAB ARCHIVE TERMINAL</span>`);
    const parent = anchor.parentElement!;
    const row = !anchor.matches('[data-testid="home-greeting"]') && parent !== stage
      && parent.matches('.flex:not(.flex-col), .inline-flex:not(.flex-col)')
      && !parent.querySelector('button, .surface-composer') ? parent : anchor;
    row.before(header);
    row.after(cli);
    stage.append(mission, frame, footer);

    // Reserve the entire composer branch (including siblings such as the
    // workspace picker). Only paint in unused space, never move the dock.
    let dock = composer;
    while (dock.parentElement && stage.contains(dock.parentElement)
      && !dock.parentElement.contains(anchor)) dock = dock.parentElement;
    const layout = () => {
      const bounds = stage.getBoundingClientRect();
      const top = dock.getBoundingClientRect().top;
      const y = top - bounds.top + stage.scrollTop - 30;
      const occupied = [header, row, cli, ...stage.querySelectorAll<HTMLElement>('[data-astra-home-prompt-item]')]
        .map(el => el.getBoundingClientRect()).filter(r => r.height);
      const free = y > 72 && top <= bounds.bottom + 1 && !occupied.some(r => r.top < top && r.bottom > top - 34);
      footer.hidden = !free;
      if (free) footer.style.top = y + 'px';
      const update = [...stage.querySelectorAll<HTMLElement>('button, [role="button"]')]
        .find(el => /restart to update|重启以更新/i.test(el.textContent ?? ''));
      const rect = update?.getBoundingClientRect();
      const reserve = rect && rect.top < bounds.top + 66 && rect.bottom > bounds.top + 20
        ? Math.max(186, bounds.right - rect.left + 16) : 186;
      mission.style.right = reserve + 'px';
      mission.hidden = bounds.width - reserve < 410 || occupied.some(r => r.top < bounds.top + 66 && r.bottom > bounds.top + 20);
    };
    const resize = new ResizeObserver(layout);
    for (const el of [stage, dock, composer, header, cli, row]) resize.observe(el);
    mounted = { anchor, stage, composer, nodes: [mission, frame, header, cli, footer], resize, layout, phase: '' };
  }
  if (mounted.phase !== preset.id) {
    mounted.phase = preset.id;
    for (const pill of mounted.stage.querySelectorAll('.adastra-home-rail .rh-phase')) {
      pill.textContent = `${preset.code} // ${preset.english}`;
    }
    mounted.stage.querySelector('#adastra-home-cli .rh-mode')!.textContent = 'MODE: ' + preset.code;
  }
  const quote = mounted.stage.querySelector('#adastra-home-cli .rh-quote')!;
  const text = `「${preset.epigraph}」`;
  if (quote.textContent !== text) quote.textContent = text;
  mounted.layout();
}
