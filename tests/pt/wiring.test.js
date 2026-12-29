#!/usr/bin/env node
/* PT 앱 배선 검사 — 브라우저 없이 1초 안에 끝난다.   node tests/pt/wiring.test.js
 *  1) pt/js/*.js 의 화면 글(HTML)에 나오는 data-act / data-inp 이름마다 NG.A.<이름> / NG.I.<이름> 처리기가 있다
 *  2) pt/js 어디서든 부르는 NG.V / NG.L / NG.AI / NG.Rec / NG.M … 의 함수가 실제로 만들어져 있다
 *  3) index.html · report.html · log.html 의 script·css 파일이 저장소에 있고 sw.js 의 CORE 목록에도 있다
 *  4) 버전 표시가 모두 같고 WANT_VER 와 같다. 파일마다 맨 끝에 제 판을 적는다
 * 테스트를 일부러 고장 낸 사본으로 확인하려면 PT_DIR=/다른/pt 를 준다.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WANT_VER = '2.2.1';
const PT = path.resolve(process.env.PT_DIR || path.join(__dirname, '../../pt'));
const JS = path.join(PT, 'js');
let failed = 0, total = 0;
function check(name, problems) {
  total++;
  if (!problems.length) { console.log('ok   ' + name); return; }
  failed++;
  console.log('FAIL ' + name);
  problems.forEach((p) => console.log('       ' + p));
}
const files = fs.readdirSync(JS).filter((f) => /\.js$/.test(f)).sort();
const raw = {};
files.forEach((f) => { raw[f] = fs.readFileSync(path.join(JS, f), 'utf8'); });

// 주석을 같은 길이의 빈칸으로 바꾼다(줄 번호 유지). 문자열·정규식 안의 // 는 건드리지 않는다.
function stripComments(src) {
  let out = '', i = 0, prev = '';
  const n = src.length, blank = (s) => s.replace(/[^\n]/g, ' ');
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; out += blank(src.slice(i, j)); i = j; continue; }
    if (c === '/' && d === '*') { let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; out += blank(src.slice(i, j)); i = j; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1; while (j < n && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; prev = c; continue;
    }
    if (c === '/' && (!prev || /[(,=:\[!&|?{};+\-*%~^<>]/.test(prev) || /(^|[^\w$.])(return|typeof|case|in|of)\s*$/.test(out.slice(-12)))) {
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n' && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      out += src.slice(i, j + 1); i = j + 1; prev = '/'; continue;
    }
    out += c; if (!/\s/.test(c)) prev = c; i++;
  }
  return out;
}
const src = {};
files.forEach((f) => { src[f] = stripComments(raw[f]); });
const lineAt = (s, idx) => s.slice(0, idx).split('\n').length;
function each(re, fn) { files.forEach((f) => { let m; const r = new RegExp(re.source, 'g'); while ((m = r.exec(src[f]))) fn(m, f, lineAt(src[f], m.index)); }); }

// ---------- 0. 문법 ----------
{
  const bad = [];
  files.forEach((f) => { try { new vm.Script(raw[f], { filename: f }); } catch (e) { bad.push(f + ': ' + String(e && e.stack || e).split('\n').slice(0, 1).join('') + ' ' + e.message); } });
  check('pt/js 의 모든 파일이 문법 오류 없이 읽힌다 (' + files.length + '개)', bad);
}
// 파일 전체가 쓰는 이름(즉시 실행 함수 바로 안쪽)을 두 번 선언하면 문법 오류 없이 한쪽이 조용히 사라진다: var 로 다시 선언한 이름의 함수는 부를 때에야 터진다
{
  const dup = [];
  files.forEach((f) => {
    const seen = {};
    src[f].split('\n').forEach((line, i) => {
      let names = [], m = /^  (?:async )?function (\w+)\(/.exec(line);
      if (m) names = [m[1]];
      else if ((m = /^  var (.*)$/.exec(line))) {
        let deep = 0, out = '', q = '';   // 괄호와 따옴표 안을 걷어 낸 뒤 쉼표로 가른다
        for (let k = 0; k < m[1].length; k++) {
          const c = m[1][k];
          if (q) { if (c === '\\') k++; else if (c === q) q = ''; } else if (c === "'" || c === '"') q = c;
          else if ('([{'.includes(c)) deep++; else if (')]}'.includes(c)) deep--;
          else if (!deep) { if (c === ';') break; out += c; }
        }
        names = out.split(',').map((x) => (/^\s*(\w+)\s*(?:=|$)/.exec(x) || [])[1]).filter(Boolean);
      }
      names.forEach((n) => { if (seen[n]) dup.push(f + ':' + (i + 1) + ' ' + n + ' (앞서 ' + seen[n] + '줄)'); else seen[n] = i + 1; });
    });
    if (f === 'app.js' && Object.keys(seen).length < 300) dup.push(f + ': 이름을 ' + Object.keys(seen).length + '개밖에 읽지 못했다');
  });
  check('파일 전체가 쓰는 이름은 한 번씩만 선언한다', dup);
}

// ---------- 1. data-act / data-inp ----------
const handlers = { A: {}, I: {} };
each(/(?<![\w$.])(?:NG\.)?([AI])\.([A-Za-z_$][\w$]*)\s*=(?!=)/, (m, f) => { if (f !== 'logic.js') handlers[m[1]][m[2]] = f; });
// 이름을 변수로 끼워 넣는 자리는 셋뿐이고, 그 자리에 들어가는 이름은 아래에서 모은다.
const DYN = {
  'views.js:data-act:act': () => collectArg(/pickList\s*\(/, 0, []),                  // V.memberListHtml(q, act, dir) ← app.js pickList(act)
  'app.js:data-act:shareAct': () => collectArg(/previewSheet\s*\(/, 1, []),            // previewSheet(url, shareAct, …)
  "app.js:data-inp:set' + k": () => ['setw', 'setr']
};
function argsAt(s, open) {   // open = '(' 의 자리. 맨 바깥 쉼표로 나눈 인자들
  const out = []; let depth = 0, cur = '', i = open;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === "'" || c === '"') { let j = i + 1; while (s[j] !== c) j += s[j] === '\\' ? 2 : 1; cur += s.slice(i, j + 1); i = j; continue; }
    if ('([{'.indexOf(c) >= 0) { depth++; if (depth === 1) continue; }
    if (')]}'.indexOf(c) >= 0) { depth--; if (!depth) { out.push(cur.trim()); return out; } }
    if (c === ',' && depth === 1) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  return out;
}
function collectArg(re, n, extra) {
  const names = extra.slice();
  each(re, (m, f) => { if (/function\s+$/.test(src[f].slice(Math.max(0, m.index - 10), m.index))) return; const a = argsAt(src[f], m.index + m[0].length - 1)[n]; const k = a && /^'([\w$]*)'$/.exec(a); if (k && k[1]) names.push(k[1]); });
  return names;
}
const used = { act: {}, inp: {} }, dynBad = [];
function use(kind, name, where) { (used[kind][name] = used[kind][name] || []).push(where); }
each(/data-(act|inp)="([A-Za-z_$][\w$]*)"/, (m, f, ln) => use(m[1], m[2], f + ':' + ln));
each(/data-(act|inp)="([A-Za-z_$][\w$]*)?'\s*\+\s*([\w$]+)/, (m, f, ln) => {
  const key = f + ':data-' + m[1] + ':' + (m[2] ? m[2] + "' + " + m[3] : m[3]);
  if (!DYN[key]) { dynBad.push(f + ':' + ln + ' — 이름을 변수로 만드는 새 자리입니다(' + key + '). 이 테스트의 DYN 에 어떤 이름이 들어가는지 적으십시오.'); return; }
  DYN[key]().forEach((nm) => use(m[1], nm, f + ':' + ln));
});
check('data-act / data-inp 이름을 모두 읽었다', dynBad);
// log.js(회원 화면)는 app.js 없이 돌고, 제 처리기를 따로 갖는다: data-g 만 쓰고 data-act 는 쓰지 않는다
const missing = (kind, set) => Object.keys(used[kind]).filter((n) => !set[n]).map((n) => 'data-' + kind + '="' + n + '" 의 처리기 NG.' + (kind === 'act' ? 'A' : 'I') + '.' + n + ' 가 없습니다 — ' + used[kind][n].slice(0, 4).join(', '));
check('data-act ' + Object.keys(used.act).length + '가지에 모두 NG.A 처리기가 있다', missing('act', handlers.A));
check('data-inp ' + Object.keys(used.inp).length + '가지에 모두 NG.I 처리기가 있다', missing('inp', handlers.I));

// ---------- 2. 부르는 함수가 있는가 ----------
// 파일을 index.html 순서로 실제로 읽어 들여(가짜 화면) 만들어진 이름을 센다.
function loadAll() {
  const el = () => { const e = { style: {}, dataset: {}, classList: { add() { }, remove() { }, toggle() { }, contains() { return false; } }, setAttribute() { }, getAttribute() { return null; }, appendChild() { }, addEventListener() { }, querySelector() { return null; }, querySelectorAll() { return []; }, getBoundingClientRect() { return { top: 0, bottom: 0, width: 0, height: 0 }; }, innerHTML: '', textContent: '', value: '' }; return e; };
  const store = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
  const doc = Object.assign(el(), { readyState: 'loading', hidden: false, visibilityState: 'visible', body: el(), documentElement: el(), head: el(), getElementById: () => el(), createElement: () => el(), title: '' });
  const box = { console, setTimeout: () => 0, clearTimeout() { }, setInterval: () => 0, clearInterval() { }, Promise, URL, TextDecoder, TextEncoder, Uint8Array, Uint16Array, Math, Date, JSON, Blob: function () { }, document: doc,
    location: { hash: '', href: 'http://127.0.0.1/pt/', origin: 'http://127.0.0.1', pathname: '/pt/', protocol: 'http:', search: '', replace() { }, reload() { } }, navigator: { userAgent: 'node' }, localStorage: store(), sessionStorage: store(),
    fetch: () => Promise.reject(new TypeError('no network')), addEventListener() { }, matchMedia: () => ({ matches: false, addEventListener() { } }), innerHeight: 800, scrollTo() { }, APP_CONFIG: { R2_WORKER_URL: 'https://storage.example', AI_WORKER_URL: 'https://ai.example', R2_API_KEY: 'test-key' } };
  box.window = box; box.globalThis = box; box.self = box;
  vm.createContext(box);
  const html = fs.readFileSync(path.join(PT, 'index.html'), 'utf8'), order = [];
  html.replace(/<script src="js\/([\w.]+\.js)/g, (_, f) => order.push(f));
  const bad = [];
  order.forEach((f) => { try { vm.runInContext(raw[f] || '', box, { filename: f }); } catch (e) { bad.push(f + ' 를 읽다가 멈춤: ' + (e && e.message)); } });
  return { NG: box.NG || {}, bad: bad };
}
const loaded = loadAll(), NG = loaded.NG;
check('index.html 순서대로 읽어도 멈추지 않는다', loaded.bad);
const NS = ['V', 'L', 'AI', 'Rec', 'M', 'U', 'DB', 'Auth', 'Live', 'CRM', 'IB', 'Media', 'Alert', 'XI', 'A', 'I'];
// 화면이 하나도 없는 가짜 창에서도 만들어지는 이름 + 실행 중에 붙는 이름(소스의 대입문)
const assigned = {};
each(/(?<![\w$.])(?:NG\.)?(V|L|AI|Rec|M|U|DB|Auth|Live|CRM|IB|Media|Alert|XI|A|I)\.([A-Za-z_$][\w$]*)\s*=(?!=)/, (m) => { (assigned[m[1]] = assigned[m[1]] || {})[m[2]] = 1; });
function aliasOk(f, ns) {   // 짧은 이름(L, M …)이 그 파일에서 정말 NG.<같은 이름> 인가
  return new RegExp('(?<![\\w$.])' + ns + '\\s*=\\s*(?:g\\.)?NG\\.' + ns + '\\b').test(src[f]);
}
const calls = {}, undef = [];
function want(ns, name, where, how) {
  const k = ns + '.' + name; (calls[k] = calls[k] || []).push(where);
  if (!NG[ns]) { undef.push('NG.' + ns + ' 가 없습니다 (' + where + ')'); return; }
  const v = NG[ns][name];
  if (typeof v === 'function') return;
  if (v === null && assigned[ns] && assigned[ns][name]) return;   // null 로 비워 두고 app.js 가 채우는 알림 함수(onChange 등)
  if (calls[k].length === 1) undef.push('NG.' + k + (v === undefined ? ' 가 없습니다' : ' 는 함수가 아닙니다(' + typeof v + ')') + ' — ' + how + ' ' + where);
}
each(/(?<![\w$])(NG\.)?(V|L|AI|Rec|M|U|DB|Auth|Live|CRM|IB|Media|Alert|XI|A|I)\.([A-Za-z_$][\w$]*)\s*\(/, (m, f, ln) => {
  const before = src[f][m.index - 1];
  if (before === '.' ) return;
  if (!m[1] && !aliasOk(f, m[2])) return;
  want(m[2], m[3], f + ':' + ln, 'call');
});
// has(L, 'x') ? L.x() : … 처럼 '있으면 부른다'고 적은 이름과, views.js 의 rc('x') = NG.Rec.x() 도 실제로 있어야 한다
each(/(?<![\w$.])has\(\s*(V|L|AI|Rec|M)\s*,\s*'([\w$]+)'\s*\)/, (m, f, ln) => want(m[1], m[2], f + ':' + ln, 'has()'));
each(/(?<![\w$.])rc\(\s*'([\w$]+)'/, (m, f, ln) => { if (f === 'views.js') want('Rec', m[1], f + ':' + ln, 'rc()'); });
each(/(?<![\w$.])al\(\s*'([\w$]+)'/, (m, f, ln) => { if (f === 'views.js' || f === 'app.js') want('Alert', m[1], f + ':' + ln, 'al()'); });   // 녹음 끊김 알림. 없는 이름이어도 조용히 지나가므로 여기서 본다
check('부르는 이름 ' + Object.keys(calls).length + '가지가 모두 만들어져 있다(V·L·AI·Rec·M 등)', undef);
// 명세가 이름으로 약속한 것들
const CONTRACT = {
  AI: ['stt', 'sttTrouble', 'sttTold', 'onTrouble', 'organize', 'plan', 'caps', 'capsLoad', 'modelKey', 'setModelKey', 'modelUse', 'modelOk', 'checkStt', 'checkAi', 'checkAi2', 'periodSummary', 'available', 'info', 'loadBudget', 'usage', 'left', 'capMsg', 'putLog', 'delLog', 'probe', 'claude'],
  L: ['cleanStt', 'dedupeTx', 'turnsText', 'evNorm', 'evFind', 'isNameList', 'aiSchema', 'gateAi', 'composeAi', 'performed', 'entryFb', 'reportReady', 'segmentsOf', 'txQuality', 'prevSets', 'memberStats', 'planInput', 'normalizePlan', 'normalizeAi'],
  Alert: ['can', 'on', 'off', 'test', 'later', 'begin', 'end', 'boot', 'sync', 'homeCard', 'barLine', 'setCard', 'draw'],
  Rec: ['start', 'stop', 'isOn', 'error', 'level', 'levelInfo', 'inputInfo', 'needTap', 'heal', 'gapMs', 'log', 'test', 'testInfo', 'check', 'clipStart', 'clipStop', 'clipOn', 'setPref', 'pref', 'devices', 'onDevices', 'probeStart', 'probeStop'],
  M: ['addTx', 'sttNewOk', 'sttMaiOk', 'sttEng', 'sttGain', 'consentOld', 'reportPayload', 'livePayload'],
  V: ['recBar', 'aiCardHtml', 'aiStateHtml', 'entriesHtml', 'entryCard', 'undoneHtml', 'planEditHtml', 'txCardHtml', 'confirmCardHtml', 'review', 'settings', 'help', 'consent'],
  A: ['aiOk', 'aiNo', 'aiOkAll', 'susAdd', 'susDrop', 'recap', 'reopen', 'planAi', 'aiModel', 'recHeal', 'txSheet', 'micCheck', 'finalize', 'share', 'preview'], I: ['efb', 'sfield']
};
const cbad = [];
Object.keys(CONTRACT).forEach((ns) => CONTRACT[ns].forEach((n) => { if (!NG[ns] || typeof NG[ns][n] !== 'function') cbad.push('NG.' + ns + '.' + n + ' 가 없습니다'); }));
if (!NG.AI || !Array.isArray(NG.AI.MODELS) || !NG.AI.MODELS.length) cbad.push('NG.AI.MODELS 가 없습니다');
if (!NG.L || NG.L.CONSENT_VER !== 5) cbad.push('NG.L.CONSENT_VER 가 5 가 아닙니다');
check('명세에 적힌 함수가 모두 있다', cbad);

// ---------- 3. 파일과 CORE ----------
const swSrc = fs.readFileSync(path.join(PT, 'sw.js'), 'utf8');
const swVer = (/var VER\s*=\s*'([^']+)'/.exec(swSrc) || [])[1];
const core = vm.runInNewContext('var VER=' + JSON.stringify(swVer || '') + ';' + ((/var CORE\s*=\s*\[[\s\S]*?\];/.exec(swSrc) || ['var CORE=[];'])[0]) + 'CORE;');
const inCore = {}; Array.from(core).forEach((u) => { inCore[u] = 1; });
const pages = ['index.html', 'report.html', 'log.html'], tagBad = [], vers = [];
let tags = 0;
pages.forEach((pg) => {
  const h = fs.readFileSync(path.join(PT, pg), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const urls = [];
  h.replace(/<script[^>]*\ssrc="([^"]+)"/g, (_, u) => urls.push(u));
  h.replace(/<link[^>]*rel="(?:stylesheet|manifest|icon|apple-touch-icon)"[^>]*href="([^"]+)"/g, (_, u) => urls.push(u));
  h.replace(/<link[^>]*href="([^"]+)"[^>]*rel="(?:stylesheet|manifest)"/g, (_, u) => urls.push(u));
  urls.forEach((u) => {
    tags++;
    const file = path.join(PT, u.split('?')[0]);
    if (!fs.existsSync(file)) tagBad.push(pg + ': ' + u + ' 파일이 없습니다');
    if (!inCore[u]) tagBad.push(pg + ': ' + u + ' 가 sw.js CORE 에 없습니다');
    const v = /\?v=([^&"]+)/.exec(u); if (v) vers.push([pg + ' ' + u, v[1]]);
    else if (/^(js|css)\//.test(u)) tagBad.push(pg + ': ' + u + ' 에 ?v= 가 없습니다');
  });
});
Array.from(core).forEach((u) => { const f = path.join(PT, u.split('?')[0]); if (!fs.existsSync(f)) tagBad.push('sw.js CORE 의 ' + u + ' 파일이 없습니다'); });
check('화면 파일의 script·css ' + tags + '개가 모두 있고 CORE(' + core.length + '개)에 들어 있다', tagBad);
const orphan = files.filter((f) => !inCore['js/' + f + '?v=' + swVer]).map((f) => 'js/' + f + ' 가 CORE 에 없습니다');
check('pt/js 의 파일이 모두 CORE 에 있다', orphan);

// ---------- 4. 버전 ----------
vers.push(['sw.js VER', swVer], ['util.js NG.VER', NG.VER], ['util.js 소스', (/NG\.VER\s*=\s*'([^']+)'/.exec(raw['util.js']) || [])[1]]);
check('버전 표시 ' + vers.length + '곳이 모두 ' + WANT_VER, vers.filter((v) => v[1] !== WANT_VER).map((v) => v[0] + ' = ' + v[1]));

// 파일마다 맨 끝에 적은 판(NG.F). index.html 이 위 주소의 판 번호와 견주고, 하나라도 다르면 앱을 시작하지 않는다
const html = fs.readFileSync(path.join(PT, 'index.html'), 'utf8'), markBad = [], names = [];
html.replace(/<script src="js\/([\w.]+)\.js\?v=/g, (_, n) => names.push(n));
names.forEach((n) => {
  if (!NG.F || NG.F[n] !== WANT_VER) markBad.push(n + '.js 의 NG.F.' + n + ' = ' + (NG.F && NG.F[n]));
  const all = (src[n + '.js'] || '').match(/\.F\.\w+\s*=(?!=)/g) || [], after = (src[n + '.js'] || '').split(new RegExp("\\.F\\." + n + "\\s*=\\s*'[^']*';"))[1];
  if (all.length !== 1) markBad.push(n + '.js 에 판을 적은 줄이 ' + all.length + '개입니다');
  const rest = String(after).replace(/\s+/g, '');
  if (!(n === 'app' ? /^if\(document\.readyState==='loading'\).*?;elseboot\(\);\}\)\(/ : /^\}\)\(/).test(rest)) markBad.push(n + '.js 의 판을 적은 줄이 파일의 마지막 문장이 아닙니다');
});
if (Object.keys(NG.F || {}).length !== names.length) markBad.push('index.html 의 파일 수와 판을 적은 파일 수가 다릅니다');
if ((/--ngpt-ver:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(PT, 'css/app.css'), 'utf8').trim().split('\n').pop()) || [])[1] !== WANT_VER) markBad.push('css/app.css 의 맨 끝 줄에 --ngpt-ver 가 없거나 다릅니다');
if (!/js\/app\.js\?v=[^"]+"><\/script>\s*<script>[\s\S]*NG\.F/.test(html)) markBad.push('index.html: app.js 바로 뒤에 판을 견주는 스크립트가 없습니다');
check('파일 ' + names.length + '개와 app.css 가 맨 끝에 제 판을 적는다', markBad);

console.log('\n' + total + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
