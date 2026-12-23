#!/usr/bin/env node
// 올릴 폴더(_site)에 앱이 쓰는 파일이 빠지지 않았는지 확인한다.
//   사용법: node .github/scripts/check_site.js <저장소 폴더> <올릴 폴더>
//   쓰는 곳: .github/scripts/build_site.sh (배포 직전) · tests/site_build.test.js
//
// 규칙 — 올라가는 화면(html)·서비스 워커(sw.js)·매니페스트가 가리키는 파일이 저장소에는 있는데
//        올릴 폴더에는 없으면 오류로 본다(= 빼는 목록이 앱에 필요한 파일을 뺐다는 뜻).
//        저장소에도 없는 주소(원래 없던 링크)는 이 확인의 대상이 아니다.
// 참고 — js 안의 글자(경로처럼 보이는 문자열)는 주석·안내문일 수 있어 오류로 보지 않고 '참고'로만 적는다.
'use strict';
const fs = require('fs');
const path = require('path');

function walk(dir, out, base) {
  base = base || dir; out = out || [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out, base); else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}
function isLocalRef(u) {
  if (!u) return false;
  if (/['"+$`{}<>\s]/.test(u)) return false;                 // 코드로 조립하는 주소
  if (u[0] === '#' || u[0] === '/' ) return false;           // 같은 화면 안 · 절대 경로
  if (/^[a-z][a-z0-9+.\-]*:/i.test(u)) return false;         // http: · data: · mailto: · javascript: …
  return true;
}
function clean(u) { u = u.replace(/[?#].*$/, ''); try { u = decodeURIComponent(u); } catch (e) {} return u; }
function resolveRef(fromFile, u) {
  let p = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), clean(u)));
  if (p === '.' || p === './') p = '';
  if (p === '' || p.endsWith('/')) p += 'index.html';
  return p;
}
const FILE_RE = /\.(html?|js|mjs|css|png|jpe?g|gif|svg|webp|ico|json|webmanifest|woff2?|ttf|mp3|wav|mp4|wasm|tflite|task|binarypb|data|md|sql|pdf|txt)$/i;

function check(root, site) {
  const errors = [], notes = [];
  const exists = (base, rel) => { try { return fs.statSync(path.join(base, rel)).isFile(); } catch (e) { return false; } };
  const seen = new Set();
  const need = (from, u, kind) => {
    if (!isLocalRef(u)) return;
    const rel = resolveRef(from, u);
    if (rel.startsWith('../')) return;                       // 앱 주소 밖
    const key = kind + '|' + rel;
    if (seen.has(key)) return; seen.add(key);
    if (exists(root, rel) && !exists(site, rel)) {
      if (kind === 'js') notes.push(`${from} 안의 글자 "${u}" → ${rel} 는 저장소에만 있고 올리지 않음`);
      else errors.push(`${from} 이(가) 쓰는 ${rel} 이 올릴 폴더에 없음`);
    }
  };
  const files = walk(site).filter(f => !f.startsWith('vendor/'));
  for (const f of files) {
    const full = path.join(site, f);
    if (/\.html?$/i.test(f)) {
      const s = fs.readFileSync(full, 'utf8');
      const re = /\b(?:src|href|poster|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
      let m; while ((m = re.exec(s))) need(f, m[1] != null ? m[1] : m[2], 'html');
    } else if (/(^|\/)sw\.js$/.test(f)) {
      const s = fs.readFileSync(full, 'utf8');
      const re = /'([^'\n\\]+)'|"([^"\n\\]+)"/g;
      let m; while ((m = re.exec(s))) { const u = m[1] != null ? m[1] : m[2]; if (FILE_RE.test(clean(u)) || u === './') need(f, u, 'sw'); }
    } else if (/\.(webmanifest)$/i.test(f) || /(^|\/)manifest\.json$/.test(f)) {
      try {
        const j = JSON.parse(fs.readFileSync(full, 'utf8'));
        (j.icons || []).forEach(i => i && i.src && need(f, i.src, 'manifest'));
        (j.screenshots || []).forEach(i => i && i.src && need(f, i.src, 'manifest'));
        if (j.start_url) need(f, j.start_url, 'manifest');
      } catch (e) { errors.push(`${f} 를 읽지 못함(JSON 오류): ${e.message}`); }
    } else if (/\.js$/i.test(f)) {
      const s = fs.readFileSync(full, 'utf8');
      const re = /'([^'\n\\]{3,200})'|"([^"\n\\]{3,200})"/g;
      let m; while ((m = re.exec(s))) { const u = m[1] != null ? m[1] : m[2]; if (FILE_RE.test(clean(u))) { need(f, u, 'js'); need('index.html', u, 'js'); } }
    }
  }
  return { errors, notes, files: files.length };
}
module.exports = { check };

if (require.main === module) {
  const root = path.resolve(process.argv[2] || '.');
  const site = path.resolve(process.argv[3] || '_site');
  const r = check(root, site);
  r.notes.forEach(n => console.log('[check_site] 참고: ' + n));
  if (r.errors.length) { r.errors.forEach(e => console.error('[check_site] 오류: ' + e)); process.exit(1); }
  console.log(`[check_site] ok — 화면·서비스 워커·매니페스트가 쓰는 파일이 모두 있음 (${r.files} 개 확인)`);
}
