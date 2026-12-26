// Drives a real Chrome over its DevTools connection, with nothing to install.
// The site comes from scripts/serve.js, in a folder as on GitHub Pages, and any request to another address is reported.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'node:http';
import { HOST } from '../../src/counter.js';
import { server as course } from '../../scripts/serve.js';

const CHROME = [
  process.env.CHROME,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((f) => f && existsSync(f));

export async function launch() {
  if (!CHROME) throw new Error('Chrome was not found. Set CHROME to its path.');
  const server = createServer((request, response) => {
    if (!request.url.startsWith('/learn-rattle/')) { response.writeHead(404).end(); return; }
    request.url = request.url.slice('/learn-rattle'.length);
    course.emit('request', request, response);
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const site = `http://127.0.0.1:${server.address().port}/learn-rattle/`;
  // The address of the published course, which leads to this computer here. Nothing ever reaches the visit counter.
  const live = site.replace('127.0.0.1', HOST);
  const profile = mkdtempSync(path.join(tmpdir(), 'rattle-course-chrome-'));
  const child = spawn(CHROME, [
    '--headless=new', `--host-resolver-rules=MAP ${HOST} 127.0.0.1, MAP *.goatcounter.com ~NOTFOUND`, '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--window-size=1280,900',
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((resolve, reject) => {
    let text = '';
    child.stderr.on('data', (d) => {
      text += d;
      const m = text.match(/DevTools listening on (ws:\S+)/);
      if (m) resolve(m[1]);
    });
    child.on('error', reject);
    child.on('exit', () => reject(new Error(`Chrome stopped:\n${text}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let lastId = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return listeners.get(m.sessionId)?.(m.method, m.params);
    const { resolve, reject, method } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(`${method}: ${m.error.message}`)); else resolve(m.result);
  };
  // Without this, a Chrome that crashed would leave the tests waiting for ever.
  const gone = () => new Error('Chrome stopped while it was being tested');
  socket.onclose = () => { for (const { reject } of pending.values()) reject(gone()); pending.clear(); };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (socket.readyState !== WebSocket.OPEN) { reject(gone()); return; }
    pending.set(++lastId, { resolve, reject, method });
    socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
  });

  return {
    live,
    /** A new page with its own empty storage. */
    async open({ url = site, width = 1280, height = 900, expectErrors = false } = {}) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const tell = (method, params) => send(method, params, sessionId);
      const page = { problems: [], expectErrors };
      listeners.set(sessionId, (method, p) => {
        if (method === 'Network.requestWillBeSent' && url === live && /\.goatcounter\.com\//.test(p.request.url)) (page.counted ??= []).push(new URL(p.request.url).searchParams.get('p'));
        else if (method === 'Network.requestWillBeSent' && !p.request.url.startsWith(url) && !/^(blob|data|about):/.test(p.request.url)) page.problems.push(`Unexpected request: ${p.request.url}`);
        if (method === 'Page.fileChooserOpened') tell('DOM.setFileInputFiles', { files: [page.file], backendNodeId: p.backendNodeId }).catch((e) => page.problems.push(String(e)));
        if (method === 'Runtime.exceptionThrown') page.problems.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
        if (method === 'Log.entryAdded' && p.entry.level === 'error' && !page.expectErrors) page.problems.push(p.entry.text);
      });

      Object.assign(page, {
        /** Run a function in the page and get its result. */
        async evaluate(fn, ...args) {
          const { result, exceptionDetails } = await tell('Runtime.evaluate', {
            expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true,
          });
          if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
          return result.value;
        },
        /** Wait until the function gives something true, and return it. */
        async until(fn, ...args) {
          const end = Date.now() + 60_000;
          for (;;) {
            const value = await page.evaluate(fn, ...args);
            if (value) return value;
            if (Date.now() > end) throw new Error(`Waited too long for ${fn}`);
            await sleep(25);
          }
        },
        text: (selector) => page.evaluate((s) => document.querySelector(s)?.innerText ?? null, selector),
        code: () => page.evaluate(() => document.getElementById('code').value),
        /** A real mouse click in the middle of the element, which must be visible and not covered. */
        async click(selector) {
          const at = await page.until((s) => {
            const el = document.querySelector(s);
            if (!el) return null;
            el.scrollIntoView({ block: 'nearest' });
            const r = el.getClientRects()[0];
            if (!r) return null;
            const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
            const top = document.elementFromPoint(x, y);
            return top && (el.contains(top) || top.contains(el)) ? { x, y } : null;
          }, selector);
          for (const type of ['mousePressed', 'mouseReleased']) await tell('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
        },
        /** Real key presses. `keys` are names such as Enter, or single characters. */
        async press(...keys) {
          for (const key of keys) {
            const parts = key.length > 1 ? key.split('+') : [key];
            const name = parts.pop() || '+';
            const modifiers = parts.reduce((n, m) => n | { Alt: 1, Control: 2, Meta: 4, Shift: 8 }[m], 0);
            const codes = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowLeft: 37 };
            const typed = modifiers & 6 ? undefined : name === 'Enter' ? '\r' : name.length === 1 ? name : undefined;
            const event = { key: name, modifiers, windowsVirtualKeyCode: codes[name] ?? 0, text: typed };
            await tell('Input.dispatchKeyEvent', { type: typed ? 'keyDown' : 'rawKeyDown', ...event });
            await tell('Input.dispatchKeyEvent', { type: 'keyUp', ...event, text: undefined });
          }
        },
        type: (text) => page.press(...[...text].map((c) => (c === '\n' ? 'Enter' : c))),
        /** Replace the code in the editor, as a paste would. */
        async write(code) {
          await page.evaluate(() => { const c = document.getElementById('code'); c.focus(); c.select(); });
          await tell('Input.insertText', { text: code });
        },
        /** Press Check and wait for the answer. */
        async check() {
          await page.click('#check');
          await page.until(() => !document.getElementById('check').hasAttribute('aria-disabled'));
        },
        /** Press a button that downloads a file. Returns the file's path. */
        async download(selector) {
          const downloadPath = mkdtempSync(path.join(profile, 'download-'));
          await send('Browser.setDownloadBehavior', { behavior: 'allow', browserContextId, downloadPath });
          await page.click(selector);
          for (const end = Date.now() + 10_000; Date.now() < end; await sleep(25)) {
            const [name] = readdirSync(downloadPath).filter((f) => f.endsWith('.json'));
            if (name) return path.join(downloadPath, name);
          }
          throw new Error('Nothing was downloaded');
        },
        /** Press a button that asks for a file, and choose this one. */
        async choose(selector, file) {
          page.file = file;
          await tell('Page.setInterceptFileChooserDialog', { enabled: true });
          await page.click(selector);
        },
        async visit(hash) {
          await page.evaluate((h) => { location.hash = h; }, hash);
          await page.until((h) => decodeURI(location.hash) === h && document.querySelector('h1'), hash);
          await page.evaluate(() => new Promise((r) => { setTimeout(r); }));
        },
        async reload(address = url) {
          await tell('Page.navigate', { url: 'about:blank' });
          await page.load(address);
        },
        async load(address) {
          await tell('Page.navigate', { url: address });
          await page.until(() => document.readyState === 'complete' && location.href !== 'about:blank' && document.querySelector('h1'));
        },
        resize: (w, h) => tell('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }),
        async close() {
          listeners.delete(sessionId);
          await send('Target.disposeBrowserContext', { browserContextId });
          return page.problems;
        },
      });

      for (const domain of ['Page', 'Runtime', 'Log', 'Network']) await tell(`${domain}.enable`);
      page.screenshot = async (file) => writeFileSync(file, Buffer.from((await tell('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      /** Makes requests whose address has this text fail, or none. */
      page.block = (...urls) => tell('Network.setBlockedURLs', { urls: urls.map((u) => `*${u}*`) });
      page.dark = () => tell('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
      await page.resize(width, height);
      await page.load(url);
      return page;
    },
    async close() {
      socket.close();
      server.close();
      const ended = child.exitCode ?? child.signalCode ? null : new Promise((r) => { child.once('exit', r); });
      child.kill();
      await Promise.race([ended, sleep(5000)]);
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}
