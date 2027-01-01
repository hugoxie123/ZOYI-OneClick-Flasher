'use strict';

/**
 * Comprehensive Real Chrome Playwright E2E + Visual Screenshot Suite
 * for ZOYI-OneClick-Flasher.
 *
 * Strictly operates only on loopback servers, --mock-drive temp dir,
 * and in-page browser API test doubles. Never touches physical devices.
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

function loadPlaywright() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_CORE_PATH) {
    candidates.push(process.env.PLAYWRIGHT_CORE_PATH);
  }
  candidates.push('playwright-core');
  for (const cand of candidates) {
    try {
      return require(cand);
    } catch (_e) {
      // try next
    }
  }
  throw new Error('Could not locate playwright-core. Install it or set NODE_PATH / PLAYWRIGHT_CORE_PATH.');
}

const { chromium } = loadPlaywright();

const ROOT = path.resolve(__dirname, '..');
const SITE_DIR = path.join(ROOT, 'dist', 'site');
const SINGLE_HTML = path.join(ROOT, 'dist', 'ZOYI一键刷机中心_离线单文件版.html');
const SHOTS_DIR = path.join(ROOT, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

let assertions = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  assertions++;
}
function eq(a, b, msg) {
  assert.deepEqual(a, b, msg);
  assertions++;
}
const log = (msg) => console.log('  [PASS]', msg);

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function startStaticServer() {
  const mimeMap = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.json': 'application/json'
  };
  const srv = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    if (cleanUrl.startsWith('/api/')) {
      res.writeHead(404).end();
      return;
    }
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const fp = path.join(SITE_DIR, rel);
    if (!fp.startsWith(SITE_DIR) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
      res.writeHead(404).end();
      return;
    }
    const ext = path.extname(fp);
    res.setHeader('Content-Type', (mimeMap[ext] || 'application/octet-stream') + '; charset=utf-8');
    res.end(fs.readFileSync(fp));
  });
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => {
      resolve({
        server: srv,
        url: `http://127.0.0.1:${srv.address().port}`
      });
    });
  });
}

function startLocalPythonServer(mockDriveDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn('python3', [path.join(ROOT, 'server.py'), '--port', '0', '--no-browser', '--mock-drive', mockDriveDir], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let settled = false;
    let buf = '';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill();
        reject(new Error('Timeout waiting for server.py READY'));
      }
    }, 10000);
    proc.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      for (const line of buf.split('\n')) {
        if (line.startsWith('READY ')) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ proc, url: line.slice(6).trim().replace(/\/$/, '') });
          }
        }
      }
    });
    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error('server.py exited early with code ' + code));
      }
    });
  });
}

async function checkZeroHorizontalOverflow(page, label) {
  const offenders = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const bad = [];
    if (docOverflow) bad.push(`HTML(${document.documentElement.scrollWidth}>${document.documentElement.clientWidth})`);
    for (const el of document.querySelectorAll('.step-card, .hero-banner, .model-card, .topbar-inner, .flash-console, .eco-nav, .footer-eco-grid')) {
      if (el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2) {
        bad.push((el.id || el.className) + `(${el.scrollWidth}>${el.clientWidth})`);
      }
    }
    return bad;
  });
  eq(offenders, [], `Zero horizontal overflow (${label})`);
}

async function main() {
  const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'zoyi_e2e_mock_'));
  const diskDir = path.join(mockRoot, 'DISK');
  const xt1Dir = path.join(mockRoot, 'TesterMeter');
  fs.mkdirSync(diskDir, { recursive: true });
  fs.mkdirSync(xt1Dir, { recursive: true });
  fs.writeFileSync(path.join(diskDir, '.zoyi-volume-label'), 'DISK');
  fs.writeFileSync(path.join(xt1Dir, '.zoyi-volume-label'), 'TesterMeter');

  const localSrv = await startLocalPythonServer(mockRoot);
  const staticSrv = await startStaticServer();
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--disable-background-networking']
  });

  const consoleErrors = [];
  const pageErrors = [];
  const externalReqs = [];

  function attachGuards(page, allowedOrigins) {
    page.setDefaultTimeout(8000);
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        // Ignore expected 404 when static server intentionally lacks /api/health
        if (!txt.includes('404 (Not Found)')) consoleErrors.push(txt);
      }
    });
    page.on('request', (req) => {
      const u = req.url();
      const allowed = allowedOrigins.some((o) => u.startsWith(o)) || u.startsWith('data:') || u.startsWith('blob:') || u.startsWith('file:');
      if (!allowed) externalReqs.push(u);
    });
  }

  try {
    console.log('Chrome version:', browser.version());

    // =========================================================================
    // PART A: LOCAL DIRECT-WRITE ENGINE E2E (1440x900 Desktop)
    // =========================================================================
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    attachGuards(p, [localSrv.url]);
    await p.addInitScript(() => { window.__ZOYI_DEMO_FAST__ = true; });
    await p.goto(localSrv.url + '/');

    // 1. Environment status capsule -> Local green engine
    await p.waitForFunction(() => document.querySelector('#envCapsule').getAttribute('data-channel') === 'local');
    ok((await p.innerText('#envCapsuleText')).includes('本地直写引擎已连接'), 'Green local engine status capsule shown');

    // 2. Home hall: 17 models in exact order + screenshot 01
    const allCardIds = await p.locator('.model-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-model-id')));
    eq(allCardIds.length, 17, 'Home renders all 17 models');
    eq(allCardIds.slice(0, 9), ['706S', '703S', 'XT1', 'R02', '701', '702S', 'R01', 'XC1', 'XR1'], 'Top 9 featured order exact');
    await checkZeroHorizontalOverflow(p, 'desktop-home');
    await p.screenshot({ path: path.join(SHOTS_DIR, '01_home_desktop.png'), animations: 'disabled' });
    log('17 models rendered in featured order + 01_home_desktop.png');

    // Search & alias checks
    for (const [query, expectedId] of [['706S', '706S'], ['AOS02', '702S'], ['XE-702S', '702S'], ['XT1', 'XT1'], ['701', '701'], ['N1 Pro', 'N1Pro']]) {
      await p.fill('#searchInput', query);
      const ids = await p.locator('.model-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-model-id')));
      ok(ids.includes(expectedId) && ids.length >= 1, `Search "${query}" finds ${expectedId}`);
    }
    await p.click('#searchClearBtn');
    eq(await p.locator('.model-card').count(), 17, 'Search clear restores 17 models');

    // Category filter checks
    for (const [cat, expectedMin] of [['scope', 5], ['thermal', 2], ['lcr', 7], ['power', 3], ['ready', 11], ['upcoming', 6], ['all', 17]]) {
      await p.click(`.cat-pill[data-cat="${cat}"]`);
      eq(await p.locator('.model-card').count(), expectedMin, `Category "${cat}" shows ${expectedMin} models`);
    }
    log('Search aliases & all 7 category pills verified');

    // 4-site ecosystem bar & Community Submission drawer check
    eq(await p.locator('#ecoNavLinks .eco-pill').count(), 4, 'Top ecosystem nav renders 4 links');
    eq(await p.locator('#footerEcoGrid .footer-eco-card').count(), 4, 'Footer ecosystem matrix renders 4 cards');
    await p.click('#submitModalBtn');
    await p.waitForSelector('#submitDrawer:not([hidden])');
    await p.selectOption('#subModelSelect', 'XT1');
    await p.fill('#subHighlights', 'LVGL 10000 frames tested');
    const draftMd = await p.inputValue('#subMarkdownPreview');
    ok(draftMd.includes('ZT-XT1') && draftMd.includes('LVGL 10000 frames tested'), 'Submission drawer generates Markdown preview');
    const issueHref = await p.getAttribute('#subIssueLink', 'href');
    ok(issueHref.startsWith('https://github.com/hugoxie123/ZOYI-OneClick-Flasher/issues/new?'), 'Submission drawer generates valid GitHub Issue URL');
    await p.click('#closeSubmitBtn');
    log('4-site ecosystem links & community submission drawer verified');

    // 3. Visit 7 distinct panel-type models and assert SVG panel, pulse highlights, keys & target path
    const panelExpectations = [
      { id: '706S', panelType: 'scope2', highlights: 3, keyText: 'F1', vol: 'DISK', screen: 'DISK 存储模式' },
      { id: 'XT1', panelType: 'tester', highlights: 3, keyText: 'RANGE', vol: 'TesterMeter', screen: 'USB-Boot' },
      { id: 'R02', panelType: 'thermal', highlights: 3, keyText: 'IR/DMM', vol: 'DISK', screen: 'DISK 存储模式', pathHint: 'firmware' },
      { id: '701', panelType: 'scope1', highlights: 3, keyText: '菜单第 3 页', vol: 'DISK', screen: 'USB 存储模式', pathHint: 'V1025' },
      { id: 'MD2', panelType: 'tweezer', highlights: 3, keyText: 'KEY4', vol: 'Bootloader', screen: 'Bootloader' },
      { id: 'N1Pro', panelType: 'iron', highlights: 3, keyText: 'OK', vol: 'BootLoader', screen: 'BootLoader 0%' },
      { id: 'DY365', panelType: 'supply', highlights: 0, keyText: '升级按键/通道待核实', vol: '待核实', screen: '升级按键/通道待核实' }
    ];

    for (const exp of panelExpectations) {
      await p.click(`.model-card[data-model-id="${exp.id}"]`);
      await p.waitForSelector('#workbenchView:not([hidden])');
      const svg = p.locator('#svgPanelContainer svg');
      eq(await svg.getAttribute('data-panel-type'), exp.panelType, `${exp.id} SVG panelType is ${exp.panelType}`);
      eq(await p.locator('#svgPanelContainer .svg-highlight-node').count(), exp.highlights, `${exp.id} highlight nodes == ${exp.highlights}`);
      eq(await p.locator('#svgPanelContainer .svg-pulse-ring').count(), exp.highlights, `${exp.id} pulse rings == ${exp.highlights}`);
      ok((await p.innerText('#keycapsRow')).includes(exp.keyText), `${exp.id} keycaps include ${exp.keyText}`);
      ok((await p.innerText('#volumeLabelText')).includes(exp.vol), `${exp.id} volumeLabel includes ${exp.vol}`);
      ok((await p.innerText('#screenPreviewText')).includes(exp.screen), `${exp.id} screenPreview includes ${exp.screen}`);
      if (exp.pathHint) {
        ok((await p.innerText('#step1Card')).includes(exp.pathHint), `${exp.id} Step 1 includes ${exp.pathHint}`);
      }
      if (exp.id === 'XT1') {
        ok((await p.innerText('#modelExtraTip')).includes('macOS'), 'XT1 highlights macOS warning');
        await checkZeroHorizontalOverflow(p, 'desktop-xt1');
        await p.screenshot({ path: path.join(SHOTS_DIR, '02_xt1_keyguide_step1.png'), animations: 'disabled' });
      }
      await p.click('#backToHallBtn');
    }
    log('All 7 distinct panel types verified + 02_xt1_keyguide_step1.png');

    // 4. Local file validation (positive + negative Board ID & extension checks on ZT-706S)
    await p.click('.model-card[data-model-id="706S"]');
    await p.waitForFunction(() => document.querySelector('#driveIndicator').getAttribute('data-state') === 'ready');

    // Negative 1: wrong extension
    await p.setInputFiles('#firmwareFileInput', {
      name: 'wrong.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not-a-firmware')
    });
    await p.waitForSelector('#fileInspectBox.blocked');
    ok((await p.innerText('#inspectAlerts')).includes('扩展名不匹配'), 'Wrong extension blocked in red');
    eq(await p.isDisabled('#primaryFlashBtn'), true, 'Flash button disabled on wrong extension');

    // Negative 2: 703S Board ID uploaded to 706S
    const bad703sBuf = Buffer.concat([Buffer.from('OPENOSC_HDR_'), Buffer.from('37303353', 'hex'), Buffer.from('_BODY')]);
    await p.setInputFiles('#firmwareFileInput', {
      name: 'ZT-706S-F1.OSC',
      mimeType: 'application/octet-stream',
      buffer: bad703sBuf
    });
    await p.waitForSelector('#fileInspectBox.blocked');
    ok((await p.innerText('#inspectAlerts')).includes('0x37303353'), '703S Board ID blocked when flashing 706S');
    eq(await p.isDisabled('#primaryFlashBtn'), true, 'Flash button disabled on cross-model Board ID');

    // Positive: valid 706S firmware with 0x37303653 Board ID
    const valid706sBuf = Buffer.concat([Buffer.from('OPENOSC_V4_'), Buffer.from('37303653', 'hex'), Buffer.alloc(4096, 0x5a)]);
    const valid706sSha = sha256Hex(valid706sBuf);
    await p.setInputFiles('#firmwareFileInput', {
      name: 'ZT-706S-V4-F1.OSC',
      mimeType: 'application/octet-stream',
      buffer: valid706sBuf
    });
    await p.waitForFunction((sha) => document.querySelector('#inspectSha256').textContent.trim() === sha, valid706sSha);
    ok(!(await p.locator('#fileInspectBox').evaluate((el) => el.classList.contains('blocked'))), 'Valid 706S firmware passes inspection');
    eq(await p.isDisabled('#primaryFlashBtn'), false, 'Primary flash button enabled when file & drive ready');

    // Capture 03_706s_flash_ready.png centered on Step 2 + Step 3
    await p.locator('#step2Card').scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(SHOTS_DIR, '03_706s_flash_ready.png'), animations: 'disabled' });
    log('Local file validation (SHA-256 + Board ID guard) verified + 03_706s_flash_ready.png');

    // 5. Real Local Direct-Write Engine E2E -> POST /api/flash writes to mock DISK on disk!
    await p.click('#primaryFlashBtn');
    await p.waitForSelector('#outcomeCard:not([hidden])');
    ok((await p.innerText('#outcomeModePill')).includes('[真实磁盘写入 · SHA-256 已核验]'), 'Real flash outcome pill shown');
    eq(await p.innerText('#consolePercentText'), '100%', 'Progress bar reaches 100%');
    const writtenPath = path.join(diskDir, 'ZT-706S-V4-F1.OSC');
    ok(fs.existsSync(writtenPath), 'Actual file written to mock drive via POST /api/flash');
    eq(sha256Hex(fs.readFileSync(writtenPath)), valid706sSha, 'Disk file SHA-256 matches browser upload 100%');
    await p.locator('#step3Card').scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(SHOTS_DIR, '04_flash_success_local.png'), animations: 'disabled' });
    log('Real Local Engine E2E write & disk SHA-256 verified + 04_flash_success_local.png');

    // 6. Interactive Demo Mode E2E + screenshot 05_demo_mode.png
    await p.click('#startDemoBtn');
    await p.waitForFunction(() => {
      const card = document.querySelector('#outcomeCard');
      return card && !card.hidden && card.getAttribute('data-mode') === 'demo';
    });
    ok((await p.innerText('#consoleModeBadge')).includes('[演示模拟 · 未写入真实设备]'), 'Demo banner clearly marked');
    ok((await p.innerText('#outcomeModePill')).includes('[演示模拟 · 未写入真实设备]'), 'Demo outcome pill clearly marked');
    ok((await p.innerText('#outcomeNextGuide')).includes('拔掉 USB'), 'Demo completion shows unplug/boot guide');
    await p.locator('#step3Card').scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(SHOTS_DIR, '05_demo_mode.png'), animations: 'disabled' });
    log('Interactive Demo Mode verified + 05_demo_mode.png');

    // Rescue drawer + Light theme toggle + screenshot 08_light_theme.png
    await p.click('#rescueDrawerBtn');
    await p.waitForSelector('#rescueDrawer:not([hidden])');
    ok((await p.innerText('#rescueDrawer')).includes('原厂救砖'), 'Rescue drawer opens cleanly');
    await p.click('#closeRescueBtn');

    await p.click('#backToHallBtn');
    await p.click('#themeToggleBtn');
    eq(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light', 'Light theme active');
    await checkZeroHorizontalOverflow(p, 'desktop-light');
    await p.screenshot({ path: path.join(SHOTS_DIR, '08_light_theme.png'), animations: 'disabled' });
    await p.click('#themeToggleBtn');
    eq(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark', 'Back to dark theme');
    log('Rescue drawer & light/dark theme toggle verified + 08_light_theme.png');
    await p.close();

    // =========================================================================
    // PART B: PURE BROWSER DIRECT-WRITE API MOCK E2E (Chrome/Edge without server.py)
    // =========================================================================
    const webPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    attachGuards(webPage, [staticSrv.url]);
    await webPage.addInitScript(() => {
      window.__MOCK_LOG__ = [];
      window.__MOCK_WRITTEN__ = {};
      window.__MOCK_MODE__ = 'subdir_ok'; // 'subdir_ok' | 'security_fallback' | 'reboot_disconnect'

      function makeWritable(fileKey, throwOnClose) {
        const chunks = [];
        return {
          async write(chunk) {
            chunks.push(new Uint8Array(chunk));
          },
          async close() {
            const total = chunks.reduce((s, c) => s + c.length, 0);
            const merged = new Uint8Array(total);
            let off = 0;
            for (const c of chunks) { merged.set(c, off); off += c.length; }
            window.__MOCK_WRITTEN__[fileKey] = Array.from(merged);
            if (throwOnClose) {
              throw new DOMException('Drive disconnected on reboot', 'NotFoundError');
            }
          }
        };
      }

      window.showDirectoryPicker = async (opts) => {
        window.__MOCK_LOG__.push({ api: 'showDirectoryPicker', opts });
        if (window.__MOCK_MODE__ === 'security_fallback') {
          throw new DOMException('Can\'t open this folder because it contains system files.', 'SecurityError');
        }
        return {
          name: 'DISK',
          kind: 'directory',
          async getDirectoryHandle(subName, subOpts) {
            window.__MOCK_LOG__.push({ api: 'getDirectoryHandle', subName, subOpts });
            return {
              name: subName,
              kind: 'directory',
              async getFileHandle(fileName, fOpts) {
                window.__MOCK_LOG__.push({ api: 'getFileHandle', fileName, fOpts });
                const key = `${subName}/${fileName}`;
                const shouldThrow = window.__MOCK_MODE__ === 'reboot_disconnect';
                return {
                  name: fileName,
                  async createWritable() { return makeWritable(key, shouldThrow); },
                  async getFile() {
                    if (shouldThrow) throw new DOMException('Gone', 'NotFoundError');
                    const data = new Uint8Array(window.__MOCK_WRITTEN__[key] || []);
                    return { async arrayBuffer() { return data.buffer; } };
                  }
                };
              }
            };
          }
        };
      };

      window.showSaveFilePicker = async (opts) => {
        window.__MOCK_LOG__.push({ api: 'showSaveFilePicker', opts });
        const key = 'SAVE/' + opts.suggestedName;
        const shouldThrow = window.__MOCK_MODE__ === 'reboot_disconnect';
        return {
          name: opts.suggestedName,
          async createWritable() { return makeWritable(key, shouldThrow); },
          async getFile() {
            if (shouldThrow) throw new DOMException('Gone', 'NotFoundError');
            const data = new Uint8Array(window.__MOCK_WRITTEN__[key] || []);
            return { async arrayBuffer() { return data.buffer; } };
          }
        };
      };
    });

    await webPage.goto(staticSrv.url + '/');
    await webPage.waitForFunction(() => document.querySelector('#envCapsule').getAttribute('data-channel') === 'web');
    ok((await webPage.innerText('#envCapsuleText')).includes('浏览器极速直写就绪'), 'Blue browser direct-write capsule active');

    // B1: Subdirectory branch (ZT-R02 OpenR track -> DISK/firmware/R02_OpenR.ZTK)
    await webPage.click('.model-card[data-model-id="R02"]');
    await webPage.click('.track-card[data-track-id="r02-openr"]');
    const r02Buf = Buffer.from('R02-OPENR-BROWSER-WRITE-TEST-PAYLOAD-1234567890');
    await webPage.setInputFiles('#firmwareFileInput', { name: 'R02_OpenR.ZTK', mimeType: 'application/octet-stream', buffer: r02Buf });
    await webPage.waitForFunction(() => !document.querySelector('#primaryFlashBtn').disabled);
    await webPage.click('#primaryFlashBtn');
    await webPage.waitForSelector('#outcomeCard:not([hidden])');
    ok((await webPage.innerText('#outcomeModePill')).includes('[真实磁盘写入 · SHA-256 已核验]'), 'Web showDirectoryPicker subdir write verified');
    const dirLog = await webPage.evaluate(() => window.__MOCK_LOG__);
    ok(dirLog.some((e) => e.api === 'showDirectoryPicker' && e.opts.mode === 'readwrite'), 'showDirectoryPicker called with readwrite');
    ok(dirLog.some((e) => e.api === 'getDirectoryHandle' && e.subName === 'firmware'), 'Created/opened firmware/ subdirectory');
    eq(await webPage.evaluate(() => window.__MOCK_WRITTEN__['firmware/R02_OpenR.ZTK']), Array.from(r02Buf), 'Subdir bytes match 100%');

    // B2: Windows Chrome root-drive SecurityError -> auto fallback to showSaveFilePicker({ suggestedName })
    await webPage.evaluate(() => { window.__MOCK_LOG__ = []; window.__MOCK_MODE__ = 'security_fallback'; });
    await webPage.click('#primaryFlashBtn');
    await webPage.waitForSelector('#outcomeCard:not([hidden])');
    const fbLog = await webPage.evaluate(() => window.__MOCK_LOG__);
    ok(fbLog.some((e) => e.api === 'showDirectoryPicker') && fbLog.some((e) => e.api === 'showSaveFilePicker' && e.opts.suggestedName === 'R02_OpenR.ZTK'),
      'SecurityError on showDirectoryPicker seamlessly falls back to showSaveFilePicker');
    ok((await webPage.innerText('#outcomeDetails')).includes('直存文件通道'), 'Fallback explanation shown to user');
    eq(await webPage.evaluate(() => window.__MOCK_WRITTEN__['SAVE/R02_OpenR.ZTK']), Array.from(r02Buf), 'Fallback save bytes match 100%');

    // B3: Post-write drive disconnect (NotFoundError) handled gracefully
    await webPage.evaluate(() => { window.__MOCK_LOG__ = []; window.__MOCK_MODE__ = 'reboot_disconnect'; });
    await webPage.click('#primaryFlashBtn');
    await webPage.waitForSelector('#outcomeCard:not([hidden])');
    ok((await webPage.innerText('#outcomeModePill')).includes('仪表已自动断盘重启'), 'NotFoundError after write gracefully reports reboot');
    log('Pure Browser Direct-Write API (subdir + SecurityError fallback + NotFoundError reboot) verified');
    await webPage.close();

    // =========================================================================
    // PART C: OFFLINE SINGLE-FILE HTML CHECK (file://)
    // =========================================================================
    const offPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    attachGuards(offPage, ['file://']);
    await offPage.context().setOffline(true);
    await offPage.goto(pathToFileURL(SINGLE_HTML).href);
    eq(await offPage.locator('.model-card').count(), 17, 'Offline single-file HTML renders all 17 models');
    await offPage.waitForFunction(() => document.querySelector('#envCapsule').getAttribute('data-channel') === 'offline');
    ok((await offPage.innerText('#envCapsuleText')).includes('离线预览模式'), 'Offline single-file HTML shows yellow offline capsule');
    await offPage.close();
    log('Standalone offline single-file HTML verified');

    // =========================================================================
    // PART D: MOBILE VIEWPORT (390x844) ZERO OVERFLOW + SCREENSHOTS 06 & 07
    // =========================================================================
    const mob = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36'
    });
    attachGuards(mob, [staticSrv.url]);
    await mob.goto(staticSrv.url + '/');
    eq(await mob.locator('.model-card').count(), 17, 'Mobile home renders 17 models');
    await checkZeroHorizontalOverflow(mob, 'mobile-home-390');
    await mob.screenshot({ path: path.join(SHOTS_DIR, '06_mobile_home.png'), animations: 'disabled' });

    await mob.click('.model-card[data-model-id="XT1"]');
    await mob.waitForSelector('#workbenchView:not([hidden])');
    await checkZeroHorizontalOverflow(mob, 'mobile-xt1-390');
    await mob.screenshot({ path: path.join(SHOTS_DIR, '07_mobile_step_guide.png'), animations: 'disabled' });
    log('Mobile 390x844 zero overflow + 06_mobile_home.png & 07_mobile_step_guide.png');
    await mob.close();

    // Final global hygiene assertions
    eq(consoleErrors, [], '0 console errors across all pages');
    eq(pageErrors, [], '0 uncaught page errors across all pages');
    eq(externalReqs, [], '0 unauthorized external network requests');

    console.log(`\nALL PLAYWRIGHT E2E TESTS PASSED: ${assertions} assertions. 0 console errors. 0 page errors. 0 external requests.`);
  } finally {
    await browser.close();
    staticSrv.server.close();
    localSrv.proc.kill();
    fs.rmSync(mockRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('E2E FAILURE:', err);
  process.exitCode = 1;
});
