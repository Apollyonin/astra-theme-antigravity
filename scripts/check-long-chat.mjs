import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { CdpConnection, readDevToolsActivePort, sleep } from '../packages/deployer/runtime_loader/astra-runtime-core.mjs';
import assert from 'node:assert/strict';

// Run against a built overlay. Count work rather than imposing hardware-specific time limits.
const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
const folder = mkdtempSync(join(tmpdir(), 'astra-long-chat-'));
const dist = resolve(process.env.OVERLAY_DIST || 'packages/host-overlay/dist');
let browser, connection;
try {
  const file = join(folder, 'index.html');
  const messages = Number(process.env.CHAT_LENGTH || 400);
  assert.ok(Number.isInteger(messages) && messages > 0);
  const item = '<article><div data-testid="user-message"><div class="rounded px-4">Question</div></div>' +
    '<div data-testid="planner-response-text" class="markdown-body"><p>Answer with <a href="#">reference</a></p><pre><code>example</code></pre>' +
    '<button aria-label="Copy">Copy</button><button>Retry</button></div></article>';
  writeFileSync(file, `<!doctype html><link rel="stylesheet" href="${pathToFileURL(join(dist,'overlay.css'))}">
    <style>#split{display:flex;height:100vh}main{height:80vh;overflow:auto}article:not(:nth-child(8n)) p{margin-top:0}#col{flex:1;min-width:540px}</style>
    <body><div id="split" data-testid="sidebar-split"><div style="width:240px;flex:none"><div role="navigation" class="bg-sidebar" style="width:240px;height:720px;flex:none">
    ${'<div data-testid="conversation-row-sidebar"><span>Conversation</span></div>'.repeat(60)}</div></div>
    <div id="col" class="agy-sheet"><main data-main-content-body>${item.repeat(messages)}</main></div></div>
    <script>window.__AD_ASTRA_BOOTSTRAP__={config:{enabled:true,motion:true,sound:false,bootOnStart:false}}</script>
    <script src="${pathToFileURL(join(dist,'overlay.js'))}"></script>
    <script>window.benchmark = ${measure.toString()}</script>`);
  browser = spawn(chrome, ['--headless', '--disable-extensions', '--no-first-run',
    '--user-data-dir=' + folder, '--window-size=1280,900', '--remote-debugging-port=0', 'about:blank'],
    { windowsHide:true, stdio:'ignore' });
  let endpoint;
  for (let i=0; i<150 && !endpoint; i++) {
    await sleep(80);
    try { endpoint = readDevToolsActivePort(join(folder,'DevToolsActivePort'), {uid:null}); }
    catch (e) { if (i===149) throw e; }
  }
  connection = await CdpConnection.connect(endpoint.wsUrl);
  const {targetId} = await connection.send('Target.createTarget', {url:pathToFileURL(file).href});
  const {sessionId} = await connection.send('Target.attachToTarget', {targetId,flatten:true});
  const evaluate = async expression => {
    const {result, exceptionDetails} = await connection.send('Runtime.evaluate',
      {expression,returnByValue:true,awaitPromise:true},sessionId,60000);
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  for (let i=0; i<100 && !await evaluate('!!window.benchmark && document.readyState==="complete"'); i++) await sleep(80);
  await sleep(800);
  if (!process.env.OVERLAY_DIST) {
    const aligned = await evaluate(`(async () => {
      const pane = document.querySelector('[data-astra-module="crt-monitor"]');
      const original = pane.style.cssText;
      document.querySelector('[data-testid="conversation-row-sidebar"]').click();
      const wipe = document.getElementById('adastra-crt-wipe');
      const results = [];
      for (const [left,width,height] of [[276,395,655],[276,880,600],[330,880,600]]) {
        pane.style.cssText = 'position:fixed!important;inset:auto!important;top:90px!important;left:'+left+
          'px!important;width:'+width+'px!important;height:'+height+'px!important;transition:none!important';
        await new Promise(requestAnimationFrame);
        const a = pane.getBoundingClientRect(), b = wipe.getBoundingClientRect();
        results.push(['left','top','width','height'].every(k => Math.abs(a[k]-b[k])<1) &&
          Math.abs(parseFloat(wipe.style.getPropertyValue('--crt-h'))-a.height)<1);
      }
      pane.style.cssText = original;
      return results;
    })()`);
    assert.deepEqual(aligned, [true,true,true]);
    await sleep(650);
    assert.ok(await evaluate('!document.getElementById("adastra-crt-wipe")'));
  }
  const report = await evaluate('benchmark()');
  console.log(JSON.stringify({messages,...report}));
  assert.ok(report.monitor && !report.errors);
  if (!process.env.OVERLAY_DIST) {
    assert.equal(report.chatReads, 0);
    assert.equal(report.scrollPaints, 0);
    assert.ok(report.resumed);
    assert.ok(report.pointerUpdated);
    assert.equal(report.messageSizes, 1);
    if (messages >= 100) assert.ok(report.distant > 0);
    assert.ok(report.liveTail && report.revealed);
    assert.equal(report.scrollDelta, 0);
    assert.equal(report.remaining, 0);
    assert.equal(report.heightDelta, 0);
  }
  assert.equal(report.bubbles, messages);
  assert.equal(report.phases, 6);
} finally {
  connection?.close();
  browser?.kill();
  rmSync(folder, {recursive:true,force:true,maxRetries:5});
}

async function measure() {
  const api = window.__AD_ASTRA__;
  const phases = ['rhine','stasis','monochrome','cathode','starfield','lunar'];
  const seen = new Set();
  const sizes = new Set();
  const sample = document.querySelector(".markdown-body");
  let geometry = 0, scans = 0, chatReads = 0;
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function() {
    geometry++;
    if (this.closest('article')) chatReads++;
    return rect.call(this);
  };
  const all = Document.prototype.querySelectorAll;
  Document.prototype.querySelectorAll = function(s) { scans++; return all.call(this,s); };
  // Instrument the warm-up only. Do not include probe overhead in the timings.
  const times = [];
  let rectCount = 0, scanCount = 0, chatCount = 0;
  for (let round=0; round<4; round++) {

    if (round === 1) {
      Element.prototype.getBoundingClientRect = rect;
      Document.prototype.querySelectorAll = all;
    }
    for (const phase of phases) {
      await new Promise(requestAnimationFrame);
      geometry = scans = chatReads = 0;
      const t = performance.now();
      api.setPreset(phase);
      void document.body.offsetHeight;
      if (round) {
        times.push(performance.now()-t);
      } else {
        rectCount += geometry;
        scanCount += scans;
        chatCount += chatReads;
      }
      seen.add(document.documentElement.dataset.astraPreset);
      if (!round) sizes.add(sample.offsetWidth + ':' + sample.offsetHeight);
    }
  }
  times.sort((a,b)=>a-b);
  const report = {
    errors: window.__AD_ASTRA_ERRORS__?.slice(-2),
    monitor: !!document.querySelector('[data-astra-module="crt-monitor"]'),
    phases: seen.size,
    messageSizes: sizes.size,
    reads:rectCount/phases.length, chatReads:chatCount/phases.length,
    scans:scanCount/phases.length, medianMs:(times[8]+times[9])/2, worstMs:times.at(-1),
    bubbles:document.querySelectorAll('[data-astra-user-bubble]').length };
  const pane = document.querySelector('main');
  const distant = () => document.querySelectorAll('[data-astra-distant]').length;
  const settle = () => new Promise(resolve => setTimeout(resolve, 240));
  await settle();
  report.distant = distant();
  const height = pane.scrollHeight;
  // Use the last visible turn as well as a distant item to check the live tail.
  report.liveTail = !document.querySelector('article:last-child [data-astra-distant]');
  const middle = document.querySelectorAll('article')[Math.floor(report.bubbles / 2)];
  middle.scrollIntoView({block:'center', behavior:'instant'});
  await settle();
  report.revealed = !middle.querySelector('[data-astra-distant]');
  report.scrollDelta = pane.scrollHeight - height;
  // A burst of mouse events must use the final position. While the pane is
  // moving the background should yield, then resume once scrolling settles.
  const stage = document.getElementById('adastra-stage-layer');
  for (let i = 0; i < 100; i++) {
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: i, clientY: 20 }));
  }
  await new Promise(requestAnimationFrame);
  report.pointerUpdated = stage.style.getPropertyValue('--astra-mx') === (198 / innerWidth - 1).toFixed(3);
  const ctx = document.getElementById('adastra-fx-canvas').getContext('2d');
  const clear = ctx.clearRect;
  let draws = 0;
  ctx.clearRect = function(...args) { draws++; return clear.apply(this, args); };
  for (let i = 0; i < 18; i++) {
    pane.dispatchEvent(new Event('scroll'));
    await new Promise(requestAnimationFrame);
  }
  report.scrollPaints = draws;
  await settle();
  report.resumed = draws > report.scrollPaints;
  ctx.clearRect = clear;
  window.__AD_ASTRA_DISPOSE__();
  report.remaining = distant();
  report.heightDelta = pane.scrollHeight - height;
  return report;
}
