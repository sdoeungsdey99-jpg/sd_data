#!/usr/bin/env node
/**
 * SD Dashboard (Production) Comprehensive Integrity, 5-Day Cycle & /desktop Lock Verifier
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const SD_DIR = path.resolve(__dirname, '..');

let failures = 0;
function check(cond, msg) {
  if (!cond) {
    console.error('  [FAIL]', msg);
    failures++;
  } else {
    console.log('  [PASS]', msg);
  }
}

function loadBostarCore(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  const sandbox = { window: {}, globalThis: {}, console };
  sandbox.self = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.BostarCore || sandbox.globalThis.BostarCore;
}

console.log('=== 1. SD Dashboard JS Syntax & Compiled Bundle Verification ===');
const jsFiles = [
  'app.js', 'app.min.js', 'dataService.js',
  'api/login.js', 'api/logout.js',
  'shared/bostarCore.js', 'shared/gynecologyBook.js',
  'desktop/js/app.js', 'desktop/js/dataService.js', 'desktop/js/state.js', 'desktop/js/unifiedPickers.js',
  'desktop/js/views/dashboard.js', 'desktop/js/views/analytics.js', 'desktop/js/views/stock2027.js', 'desktop/js/views/desktopActions.js',
  'desktop/js/views/learning.js', 'desktop/js/views/dailyReport.js',
  'desktop/js/views/honors.js', 'desktop/js/views/settings.js'
];
for (const rel of jsFiles) {
  const full = path.join(SD_DIR, rel);
  if (!fs.existsSync(full)) {
    check(false, `Missing file: ${rel}`);
    continue;
  }
  try {
    execFileSync(process.execPath, ['-c', full], { stdio: 'pipe' });
  } catch (e) {
    check(false, `Syntax error in ${rel}: ${e.message}`);
  }
}
check(failures === 0, `All ${jsFiles.length} SD Dashboard JS files passed node -c syntax check`);

const ver = JSON.parse(fs.readFileSync(path.join(SD_DIR, 'version.json'), 'utf8')).version;
const html = fs.readFileSync(path.join(SD_DIR, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(SD_DIR, 'app.js'), 'utf8');
const cssPath = path.join(SD_DIR, 'styles.tailwind.css');

check(fs.existsSync(cssPath) && fs.statSync(cssPath).size > 20000, 'styles.tailwind.css exists and is non-empty');
check(!html.includes('cdn.tailwindcss.com'), 'No runtime cdn.tailwindcss.com in index.html');
check(html.includes(`styles.tailwind.css?v=${ver}`), `index.html loads styles.tailwind.css?v=${ver}`);
check(html.includes(`app.min.js?v=${ver}`), `index.html loads app.min.js?v=${ver}`);
check(appJs.includes(`const CURRENT_APP_VERSION = '${ver}';`), `CURRENT_APP_VERSION matches ${ver}`);
check(appJs.includes("const DEFAULT_ACCOUNTING_TG_BOT_TOKEN = '';"), 'Unused Accounting Telegram Bot Token is empty');

// Runtime VM Execution Check on Mobile Bundle (initApp() + 5-day cycle inside app.min.js)
let appVmBounds1 = null;
let appVmBounds6 = null;
(function verifyMobileRuntimeBoot() {
  const noopEl = () => ({
    addEventListener() {}, removeEventListener() {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: { setProperty() {} },
    querySelector() { return null; }, querySelectorAll() { return []; },
    appendChild() {}, setAttribute() {}, getAttribute() { return null; }, remove() {}
  });
  const storage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
  const sb = {
    console: { log() {}, warn() {}, error() {}, info() {} },
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    requestAnimationFrame: () => 1, URL, URLSearchParams, encodeURIComponent, decodeURIComponent,
    parseInt, parseFloat, isNaN, isFinite, Math, Date, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, Promise,
    Uint8Array, ArrayBuffer, TextEncoder, TextDecoder,
    addEventListener() {}, removeEventListener() {}, scrollTo() {},
    innerWidth: 390, innerHeight: 844,
    localStorage: storage, sessionStorage: storage,
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', onLine: true },
    location: { href: 'https://sddata.vercel.app/', search: '', hash: '', pathname: '/', origin: 'https://sddata.vercel.app', reload() {}, replace() {} },
    history: { replaceState() {}, pushState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    fetch: async () => ({ ok: true, status: 200, headers: { get() { return null; } }, json: async () => ({}), text: async () => '' }),
    Headers: typeof Headers !== 'undefined' ? Headers : class {},
    Request: typeof Request !== 'undefined' ? Request : class {},
    Response: typeof Response !== 'undefined' ? Response : class {},
    WebSocket: class { close() {} send() {} },
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
    Event: class {}, CustomEvent: class {},
    IntersectionObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    alert() {}, confirm: () => true, prompt: () => null,
    document: {
      readyState: 'complete',
      documentElement: noopEl(), head: noopEl(), body: noopEl(),
      addEventListener() {}, removeEventListener() {},
      createElement: () => noopEl(),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  sb.window = sb; sb.globalThis = sb; sb.self = sb;
  vm.createContext(sb);
  const bootOrder = ['shared/bostarCore.js', 'shared/gynecologyBook.js', 'dataService.js', 'app.min.js'];
  let bootOk = true;
  for (const rel of bootOrder) {
    try {
      vm.runInContext(fs.readFileSync(path.join(SD_DIR, rel), 'utf8'), sb, { filename: rel });
    } catch (err) {
      bootOk = false;
      check(false, `Mobile runtime crash in ${rel}: ${err.message}`);
    }
  }
  check(bootOk && sb._appInitialized === true, 'Mobile bundle boots cleanly through initApp() (0 ReferenceError/TypeError)');
  if (typeof sb.get4DayCycleBoundsMethod1 === 'function') {
    appVmBounds1 = sb.get4DayCycleBoundsMethod1(2026, 12, 1);
    appVmBounds6 = sb.get4DayCycleBoundsMethod1(2026, 12, 6);
  }
})();

console.log('\n=== 2. SD Dashboard Smart Year-Aware Cycle Verification (<=2026: 5-Day/6-Cycle, >=2027: 4-Day/8-Cycle) ===');
const sdCore = loadBostarCore(path.join(SD_DIR, 'shared/bostarCore.js'));
check(Boolean(sdCore), 'SD Dashboard BostarCore loaded');
if (sdCore) {
  const c1_26 = sdCore.get4DayCycleBoundsMethod1(2026, 12, 1);
  const c5_26 = sdCore.get4DayCycleBoundsMethod1(2026, 12, 5);
  const c6_26 = sdCore.get4DayCycleBoundsMethod1(2026, 12, 6);
  const d25_26 = sdCore.getCurrentCycleDefaults(new Date(2026, 11, 25));
  const d26_26 = sdCore.getCurrentCycleDefaults(new Date(2026, 11, 26));
  const d31_26 = sdCore.getCurrentCycleDefaults(new Date(2026, 11, 31));
  check(c1_26.startDay === 1 && c1_26.endDay === 5, `2026 Cycle 1 = 01-05 (got ${c1_26.startDay}-${c1_26.endDay})`);
  check(c5_26.startDay === 21 && c5_26.endDay === 25, `2026 Cycle 5 = 21-25 (got ${c5_26.startDay}-${c5_26.endDay})`);
  check(c6_26.startDay === 26 && c6_26.endDay === 31, `2026 Cycle 6 = 26-31 (got ${c6_26.startDay}-${c6_26.endDay})`);
  check(d25_26.cycle === 5 && d26_26.cycle === 6 && d31_26.cycle === 6, `2026 Days 25/26/31 -> Cycles ${d25_26.cycle}/${d26_26.cycle}/${d31_26.cycle}`);

  const c1_27 = sdCore.get4DayCycleBoundsMethod1(2027, 1, 1);
  const c7_27 = sdCore.get4DayCycleBoundsMethod1(2027, 1, 7);
  const c8_27 = sdCore.get4DayCycleBoundsMethod1(2027, 1, 8);
  const d30_27 = sdCore.getCurrentCycleDefaults(new Date(2027, 0, 30));
  check(c1_27.startDay === 1 && c1_27.endDay === 4, `2027 Cycle 1 = 01-04 (got ${c1_27.startDay}-${c1_27.endDay})`);
  check(c7_27.startDay === 25 && c7_27.endDay === 28, `2027 Cycle 7 = 25-28 (got ${c7_27.startDay}-${c7_27.endDay})`);
  check(c8_27.startDay === 29 && c8_27.endDay === 31, `2027 Cycle 8 = 29-31 (got ${c8_27.startDay}-${c8_27.endDay})`);
  check(d30_27.cycle === 8, `2027 Day 30 -> Cycle 8 (got ${d30_27.cycle})`);
}
check(Boolean(appVmBounds1 && appVmBounds1.startDay === 1 && appVmBounds1.endDay === 5), 'app.min.js 2026 Cycle 1 = 01-05');
check(Boolean(appVmBounds6 && appVmBounds6.startDay === 26 && appVmBounds6.endDay === 31), 'app.min.js 2026 Cycle 6 = 26-31');
check(html.includes('វគ្គ ៤ ថ្ងៃ') && html.includes('វគ្គ 8 (29-31)'), 'index.html supports 2027 4-day / 8-cycle');
const desktopStock = fs.readFileSync(path.join(SD_DIR, 'desktop/js/views/stock2027.js'), 'utf8');
check(desktopStock.includes('វគ្គ ៤ ថ្ងៃ') && desktopStock.includes('វគ្គ ៥ ថ្ងៃ'), 'Desktop stock2027.js supports both 2026 (5-day) & 2027 (4-day)');

console.log('\n=== 3. Server-Side /desktop Password Lock Guard ===');
for (const lockFile of ['middleware.js', 'login.html', 'api/login.js', 'api/logout.js', 'vercel.json', 'package.json']) {
  check(fs.existsSync(path.join(SD_DIR, lockFile)), `${lockFile} exists`);
}
const mw = fs.readFileSync(path.join(SD_DIR, 'middleware.js'), 'utf8');
const vc = JSON.parse(fs.readFileSync(path.join(SD_DIR, 'vercel.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(SD_DIR, 'package.json'), 'utf8'));
check(mw.includes("matcher: ['/desktop', '/desktop/(.*)']") && mw.includes('DASHBOARD_PASSWORD'), 'middleware.js protects /desktop with DASHBOARD_PASSWORD');
check(!('outputDirectory' in vc), 'vercel.json has no outputDirectory override (api/ & middleware.js safe)');
check(!pkg.scripts || !('build' in pkg.scripts), 'package.json has no Vercel build override');

if (failures > 0) {
  console.error(`\nVERIFICATION FAILED (${failures} issue(s)).`);
  process.exit(1);
}
console.log('\nALL SD DASHBOARD VERIFICATION CHECKS PASSED (0 failures).');
