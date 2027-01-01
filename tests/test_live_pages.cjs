'use strict';

/**
 * Live Public GitHub Pages Chrome Verification Suite
 * Targets https://hugoxie123.github.io/ZOYI-OneClick-Flasher/ and smoke-tests
 * the three existing ecosystem sites (zero modifications, read-only checks).
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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
const SHOTS_DIR = path.join(ROOT, 'shots_live');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const PORTAL_URL = 'https://hugoxie123.github.io/ZOYI-OneClick-Flasher/';
const SIBLING_SITES = [
  { name: 'ZOYI-MemeDMM-AllSeries', url: 'https://hugoxie123.github.io/ZOYI-MemeDMM-AllSeries/', keyword: 'ZT-XT1' },
  { name: 'OpenOSC-MemeDMM', url: 'https://hugoxie123.github.io/OpenOSC-MemeDMM/', keyword: 'OpenOSC' },
  { name: 'ZOYI-Lab', url: 'https://hugoxie123.github.io/ZOYI-Lab/', keyword: 'ZOYI' }
];
const ALL_ECO_URLS = [PORTAL_URL, ...SIBLING_SITES.map((s) => s.url)];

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

async function checkZeroHorizontalOverflow(page, label) {
  const offenders = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const bad = [];
    if (docOverflow) bad.push(`HTML(${document.documentElement.scrollWidth}>${document.documentElement.clientWidth})`);
    for (const el of document.querySelectorAll('.step-card, .hero-banner, .model-card, .topbar-inner, .eco-nav, .wb-eco-strip, .footer-eco-grid, .flash-console')) {
      if (el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2) {
        bad.push((el.id || el.className) + `(${el.scrollWidth}>${el.clientWidth})`);
      }
    }
    return bad;
  });
  eq(offenders, [], `Zero horizontal overflow (${label})`);
}

async function main() {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--disable-background-networking']
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const apiRequests = [];
  const subpathStatuses = {};

  function attachPortalGuards(page) {
    page.setDefaultTimeout(15000);
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('request', (req) => {
      const u = req.url();
      if (u.includes('/api/')) apiRequests.push(u);
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.url()} :: ${req.failure() ? req.failure().errorText : 'failed'}`);
    });
    page.on('response', (resp) => {
      const u = resp.url();
      const status = resp.status();
      if (status >= 400) badResponses.push(`${status} ${u}`);
      for (const asset of ['styles.css', 'svg-panels.js', 'flasher-engine.js', 'app.js', 'catalog.json']) {
        if (u.includes(`/ZOYI-OneClick-Flasher/${asset}`)) {
          subpathStatuses[asset] = status;
        }
      }
    });
  }

  try {
    console.log('Chrome version:', browser.version());

    // =========================================================================
    // 1. LIVE DESKTOP (1440x900)
    // =========================================================================
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    attachPortalGuards(p);
    await p.addInitScript(() => { window.__ZOYI_DEMO_FAST__ = true; });

    const navResp = await p.goto(PORTAL_URL, { waitUntil: 'networkidle' });
    eq(navResp.status(), 200, 'Live portal main HTML returns HTTP 200');

    // Assert subpath static assets all 200
    for (const asset of ['styles.css', 'svg-panels.js', 'flasher-engine.js', 'app.js', 'catalog.json']) {
      eq(subpathStatuses[asset], 200, `Subpath asset /ZOYI-OneClick-Flasher/${asset} HTTP 200`);
    }
    log('All subpath assets loaded HTTP 200 with zero /api/ requests');

    // Assert HTTPS browser direct-write channel ready
    await p.waitForFunction(() => document.querySelector('#envCapsule').getAttribute('data-channel') === 'web');
    ok((await p.innerText('#envCapsuleText')).includes('浏览器极速直写就绪'), 'HTTPS live desktop reports web direct-write ready');

    // Assert 17 models, search, filters, theme, zero overflow
    const ids = await p.locator('.model-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-model-id')));
    eq(ids.length, 17, 'Live home renders all 17 models');
    await checkZeroHorizontalOverflow(p, 'live-desktop-home');
    await p.screenshot({ path: path.join(SHOTS_DIR, '01_live_home_desktop.png'), animations: 'disabled' });

    // 4-site nav & footer URL assertions
    const navHrefs = await p.locator('#ecoNavLinks a').evaluateAll((els) => els.map((e) => e.href));
    const footHrefs = await p.locator('#footerEcoGrid a').evaluateAll((els) => els.map((e) => e.href));
    for (const u of ALL_ECO_URLS) {
      ok(navHrefs.includes(u), `Top eco nav contains ${u}`);
      ok(footHrefs.includes(u), `Footer eco matrix contains ${u}`);
    }
    log('4-site top nav & footer matrix verified');

    // Search & filter checks
    await p.fill('#searchInput', 'AOS02');
    ok((await p.locator('.model-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-model-id')))).includes('702S'), 'Search AOS02 finds 702S');
    await p.fill('#searchInput', 'XT1');
    ok((await p.locator('.model-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-model-id')))).includes('XT1'), 'Search XT1 finds XT1');
    await p.click('#searchClearBtn');

    for (const [cat, count] of [['ready', 11], ['upcoming', 6], ['all', 17]]) {
      await p.click(`.cat-pill[data-cat="${cat}"]`);
      eq(await p.locator('.model-card').count(), count, `Live category ${cat} == ${count}`);
    }

    // Light / dark theme toggle
    await p.click('#themeToggleBtn');
    eq(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light', 'Light theme toggles on live page');
    await checkZeroHorizontalOverflow(p, 'live-desktop-light');
    await p.click('#themeToggleBtn');
    eq(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark', 'Dark theme restores on live page');
    log('Search, category counts (11/6/17), and theme toggle verified');

    // 7 distinct panel-type models + honest verification wording + precision links
    const checks = [
      { id: '706S', panelType: 'scope2', highlights: 3, text: '历史实机启动记录', linkPart: 'OpenOSC-MemeDMM' },
      { id: 'XT1', panelType: 'tester', highlights: 3, text: '170 项宿主检查', linkPart: 'v0.1.0-preview' },
      { id: '701', panelType: 'scope1', highlights: 3, text: '76 组非万用表', linkPart: 'zt-701' },
      { id: 'R02', panelType: 'thermal', highlights: 3, text: '28,120 项宿主检查', linkPart: 'ZOYI-Lab' },
      { id: 'XC1', panelType: 'lcr', highlights: 3, text: '30 组非 DMM 向量', linkPart: 'zt-xc1-xr1' },
      { id: 'MD2', panelType: 'tweezer', highlights: 3, text: '无完整万用表功能', linkPart: null },
      { id: 'DY365', panelType: 'supply', highlights: 0, text: '升级按键/通道待核实', linkPart: null }
    ];

    for (const c of checks) {
      await p.click(`.model-card[data-model-id="${c.id}"]`);
      await p.waitForSelector('#workbenchView:not([hidden])');
      eq(await p.locator('#svgPanelContainer svg').getAttribute('data-panel-type'), c.panelType, `${c.id} panelType == ${c.panelType}`);
      eq(await p.locator('#svgPanelContainer .svg-highlight-node').count(), c.highlights, `${c.id} highlights == ${c.highlights}`);
      ok((await p.innerText('#workbenchView')).includes(c.text), `${c.id} includes updated wording: ${c.text}`);
      if (c.linkPart) {
        const wbHrefs = await p.locator('#wbEcoLinks a').evaluateAll((els) => els.map((e) => e.href));
        ok(wbHrefs.some((h) => h.includes(c.linkPart)), `${c.id} workbench links include ${c.linkPart}`);
      }
      if (c.id === 'XT1') {
        ok(!(await p.locator('#localEngineSourceBar').isHidden()), 'Local engine GitHub source bar visible on live HTTPS');
        await checkZeroHorizontalOverflow(p, 'live-desktop-xt1');
        await p.screenshot({ path: path.join(SHOTS_DIR, '02_live_xt1_portal.png'), animations: 'disabled' });
      }
      await p.click('#backToHallBtn');
    }
    log('7 distinct panel types, honest boundaries & precision links verified + 02_live_xt1_portal.png');

    // Community submission drawer + live Markdown + Issue URL + screenshot 03
    await p.click('#submitModalBtn');
    await p.waitForSelector('#submitDrawer:not([hidden])');
    await p.selectOption('#subModelSelect', 'XT1');
    await p.selectOption('#subTypeSelect', '纯开源固件');
    await p.selectOption('#subLicenseSelect', 'MIT');
    await p.selectOption('#subVerifySelect', '软件仿真 / 编译过检');
    await p.fill('#subRepoUrl', 'https://github.com/hugoxie123/ZOYI-MemeDMM-AllSeries');
    await p.fill('#subHighlights', 'V1.2 passed 170 host checks and 10000 LVGL frames; pending physical bench re-test.');
    const md = await p.inputValue('#subMarkdownPreview');
    ok(md.includes('ZT-XT1') && md.includes('MIT') && md.includes('170 host checks'), 'Live submission Markdown reflects user inputs');
    const issueHref = await p.getAttribute('#subIssueLink', 'href');
    ok(issueHref.startsWith('https://github.com/hugoxie123/ZOYI-OneClick-Flasher/issues/new?title='), 'Generated GitHub Issue URL is valid');
    const contribHref = await p.getAttribute('#subContribLink', 'href');
    ok(contribHref.endsWith('/CONTRIBUTING.md'), 'CONTRIBUTING.md link present in submission modal');
    await p.screenshot({ path: path.join(SHOTS_DIR, '03_live_submit_modal.png'), animations: 'disabled' });
    await p.click('#closeSubmitBtn');
    log('Community submission modal verified + 03_live_submit_modal.png');

    await p.close();

    // =========================================================================
    // 2. LIVE HTTPS BROWSER API MOCK (SecurityError fallback + Demo Mode)
    // =========================================================================
    const mockPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    attachPortalGuards(mockPage);
    await mockPage.addInitScript(() => {
      window.__ZOYI_DEMO_FAST__ = true;
      window.__LIVE_MOCK_LOG__ = [];
      window.__LIVE_MOCK_WRITTEN__ = {};
      window.showDirectoryPicker = async () => {
        window.__LIVE_MOCK_LOG__.push('showDirectoryPicker');
        throw new DOMException('Root contains system files', 'SecurityError');
      };
      window.showSaveFilePicker = async (opts) => {
        window.__LIVE_MOCK_LOG__.push('showSaveFilePicker:' + opts.suggestedName);
        return {
          name: opts.suggestedName,
          async createWritable() {
            const chunks = [];
            return {
              async write(c) { chunks.push(new Uint8Array(c)); },
              async close() {
                const len = chunks.reduce((s, x) => s + x.length, 0);
                const merged = new Uint8Array(len);
                let off = 0;
                for (const c of chunks) { merged.set(c, off); off += c.length; }
                window.__LIVE_MOCK_WRITTEN__[opts.suggestedName] = merged.length;
              }
            };
          },
          async getFile() {
            const buf = new TextEncoder().encode('LIVE-R02-OPENR-FALLBACK-PAYLOAD');
            return { async arrayBuffer() { return buf.buffer; } };
          }
        };
      };
    });
    await mockPage.goto(PORTAL_URL, { waitUntil: 'networkidle' });
    await mockPage.click('.model-card[data-model-id="R02"]');
    await mockPage.click('.track-card[data-track-id="r02-openr"]');
    await mockPage.setInputFiles('#firmwareFileInput', {
      name: 'R02_OpenR.ZTK',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('LIVE-R02-OPENR-FALLBACK-PAYLOAD')
    });
    await mockPage.waitForFunction(() => !document.querySelector('#primaryFlashBtn').disabled);
    await mockPage.click('#primaryFlashBtn');
    await mockPage.waitForSelector('#outcomeCard:not([hidden])');
    const mockLog = await mockPage.evaluate(() => window.__LIVE_MOCK_LOG__);
    eq(mockLog, ['showDirectoryPicker', 'showSaveFilePicker:R02_OpenR.ZTK'], 'Live HTTPS SecurityError falls back to showSaveFilePicker');
    ok((await mockPage.innerText('#outcomeDetails')).includes('直存文件通道'), 'Live fallback note shown');

    await mockPage.click('#startDemoBtn');
    await mockPage.waitForFunction(() => {
      const card = document.querySelector('#outcomeCard');
      return card && !card.hidden && card.getAttribute('data-mode') === 'demo';
    });
    ok((await mockPage.innerText('#outcomeModePill')).includes('[演示模拟 · 未写入真实设备]'), 'Live Demo Mode completes cleanly');
    await mockPage.close();
    log('Live HTTPS direct-write fallback & Demo Mode verified');

    // =========================================================================
    // 3. LIVE MOBILE (390x844)
    // =========================================================================
    const mob = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36'
    });
    attachPortalGuards(mob);
    await mob.goto(PORTAL_URL, { waitUntil: 'networkidle' });
    eq(await mob.locator('.model-card').count(), 17, 'Live mobile renders all 17 models');
    await checkZeroHorizontalOverflow(mob, 'live-mobile-home-390');
    await mob.screenshot({ path: path.join(SHOTS_DIR, '04_live_mobile.png'), animations: 'disabled' });
    await mob.click('.model-card[data-model-id="XT1"]');
    await mob.waitForSelector('#workbenchView:not([hidden])');
    await checkZeroHorizontalOverflow(mob, 'live-mobile-xt1-390');
    await mob.close();
    log('Live mobile 390x844 zero overflow verified + 04_live_mobile.png');

    // =========================================================================
    // 4. SMOKE CHECK 3 EXISTING ECOSYSTEM SITES (ZERO REGRESSION)
    // =========================================================================
    const siblingReport = [];
    for (const site of SIBLING_SITES) {
      const sp = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const sConsoleErrs = [];
      const sPageErrs = [];
      const sBadAssets = [];
      const sCdp = await sp.context().newCDPSession(sp);
      await sCdp.send('Network.enable');
      sCdp.on('Network.responseReceived', (ev) => {
        if (ev.response.status >= 400 && !ev.response.url.endsWith('/favicon.ico')) {
          sBadAssets.push(`${ev.response.status} ${ev.response.url}`);
        }
      });
      sp.setDefaultTimeout(15000);
      sp.on('console', (m) => { if (m.type() === 'error') sConsoleErrs.push(m.text()); });
      sp.on('pageerror', (e) => sPageErrs.push(e.message));
      const resp = await sp.goto(site.url, { waitUntil: 'networkidle' });
      const text = await sp.evaluate(() => document.body.innerText || '');
      eq(resp.status(), 200, `Sibling ${site.name} HTTP 200`);
      eq(sBadAssets, [], `Sibling ${site.name} 0 non-favicon HTTP>=400 assets`);
      eq(sPageErrs, [], `Sibling ${site.name} 0 page errors`);
      ok(text.includes(site.keyword), `Sibling ${site.name} contains core keyword "${site.keyword}"`);
      const non404ConsoleErrs = sConsoleErrs.filter((t) => !t.includes('status of 404'));
      eq(non404ConsoleErrs, [], `Sibling ${site.name} 0 non-404 console errors`);
      const note = sConsoleErrs.length > 0 ? `(${sConsoleErrs.length} pre-existing root favicon.ico 404)` : '0err';
      siblingReport.push(`${site.name}=HTTP200/${note}`);
      await sp.close();
    }
    log(`All 3 existing ecosystem sites smoke-tested: ${siblingReport.join(', ')}`);

    // Global hygiene assertions for main portal
    eq(apiRequests, [], '0 /api/ requests on live public GitHub Pages');
    eq(failedRequests, [], '0 failed requests on live public GitHub Pages');
    eq(badResponses, [], '0 HTTP >= 400 responses on live public GitHub Pages');
    eq(consoleErrors, [], '0 console errors on live public GitHub Pages');
    eq(pageErrors, [], '0 page errors on live public GitHub Pages');

    console.log(`\nALL LIVE PAGES TESTS PASSED: ${assertions} assertions. 0 console errors. 0 page errors. 0 HTTP>=400. 0 /api/ requests.`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('LIVE PAGES TEST FAILURE:', err);
  process.exitCode = 1;
});
