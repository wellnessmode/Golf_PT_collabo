#!/usr/bin/env node
/* PT 수업일지 — media.js 의 영상 녹화 검사(시계와 녹화기는 흉내).   node tests/pt/media.test.js
 *  폰에 따라 녹화기가 끝났다는 말(stop) 없이 멈춘다. 그때도 받은 데까지 남기고, 카메라 창이 “멈추기”에서 굳지 않아야 한다. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '../../pt/js/media.js'), 'utf8'), flushed = () => new Promise((r) => setImmediate(r));
// how: stop 을 부르면 어떻게 하는가. ok 마지막 조각과 stop · mute 아무 말도 없다 · late n ms 뒤에 말한다
function world(how, late) {
  const w = { t: 1e12, l: [], no: 0, stops: 0, ticks: [] };
  const timer = (every) => (f, ms) => { w.l.push({ id: ++w.no, at: w.t + ms, f, every: every ? ms : 0 }); return w.no; }, clear = (id) => { w.l = w.l.filter((x) => x.id !== id); };
  w.run = async (ms) => { const end = w.t + ms; for (;;) { await flushed(); const n = w.l.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!n) break; w.t = n.at; if (n.every) n.at += n.every; else clear(n.id); n.f(); } w.t = end; await flushed(); };
  class Rec {
    static isTypeSupported(x) { return /mp4/.test(x); }
    constructor(s, o) { this.state = 'inactive'; this.mimeType = o.mimeType; w.rec = this; }
    give(n) { if (this.ondataavailable) this.ondataavailable({ data: new Blob(['x'.repeat(n)]) }); }
    start(ms) { this.state = 'recording'; this.iv = timer(true)(() => this.give(10), ms); }
    stop() { if (this.state === 'inactive') throw new Error('InvalidStateError'); w.stops++; this.state = 'inactive'; clear(this.iv); if (how !== 'mute') timer(false)(() => { this.give(5); if (this.onstop) this.onstop(); }, late || 20); }
    die(word) { this.state = 'inactive'; clear(this.iv); if (word && this.onerror) this.onerror({ error: new Error('x') }); }
  }
  const track = { readyState: 'live', stop() { this.readyState = 'ended'; }, addEventListener() { } }, stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const nav = { mediaDevices: { getUserMedia: async () => stream } }, win = { NG: { L: { boxes: () => [] } }, navigator: nav, MediaRecorder: Rec, addEventListener() { } }, Clock = class extends Date { static now() { return w.t; } };
  new Function('window', 'navigator', 'MediaRecorder', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', SRC)(win, nav, Rec, timer(false), clear, timer(true), clear, Clock);
  w.M = win.NG.Media; w.left = () => w.l.length;
  w.film = async () => { await w.M.startCam(null); w.out = null; w.M.record((ms) => w.ticks.push(ms)).then((b) => { w.out = [b.size, b.ms]; }, (e) => { w.out = e.message; }); await flushed(); };
  return w;
}
const T = [], test = (n, f) => T.push([n, f]), eq = assert.deepStrictEqual;
test('10초가 되면 저절로 멈추고, 마지막 조각까지 담는다', async () => {
  const w = world('ok'); await w.film(); await w.run(9900); eq([w.out, w.rec.state], [null, 'recording']); await w.run(200); eq([w.out, w.stops, w.left()], [[205, 10020], 1, 0], '남은 타이머도 없다'); eq([w.ticks[0], w.ticks[w.ticks.length - 1]], [9800, 0], '남은 시간');
});
test('누르면 그때 멈춘다. 두 번 눌러도 마지막 조각을 기다린다', async () => {
  const w = world('ok', 1500); await w.film(); await w.run(3000); w.M.stopRecord(); w.M.stopRecord(); await w.run(1000); eq(w.out, null); w.M.stopRecord(); await w.run(600); eq([w.out, w.stops, w.left()], [[65, 4500], 1, 0]); w.M.stopRecord(); eq(w.left(), 0, '다 끝난 뒤에 눌러도 아무 일이 없다');
});
test('끝났다는 말이 오지 않는 폰: 4초를 기다리고 받은 데까지 남긴다', async () => {
  const w = world('mute'); await w.film(); await w.run(3100); w.M.stopRecord(); await w.run(3900); eq(w.out, null); await w.run(200); eq([w.out, w.left()], [[60, 7100], 0]);
  const x = world('mute'); await x.film(); await x.run(13900); eq(x.out, null); await x.run(200); eq([x.out, x.left()], [[200, 14000], 0], '10초를 다 찍었을 때도 같다');
});
test('찍다가 녹화기가 죽는다: 잘못됐다는 말이 있으면 바로, 아무 말도 없으면 10초가 되거나 누를 때 끝낸다', async () => {
  const a = world('ok'); await a.film(); await a.run(2100); a.rec.die(true); await a.run(600); eq([a.out, a.left()], [[40, 2600], 0]);
  const b = world('ok'); await b.film(); await b.run(2100); b.rec.die(false); await b.run(1000); eq(b.out, null); b.M.stopRecord(); await b.run(600); eq([b.out, b.stops], [[40, 3600], 0]);
  const c = world('ok'); await c.film(); await c.run(2100); c.rec.die(false); await c.run(8500); eq([c.out, c.left()], [[40, 10500], 0]);
  const d = world('ok'); await d.film(); await d.run(300); d.rec.die(true); await d.run(600); eq(d.out, '녹화된 내용이 없습니다.');
});
test('찍는 사이에 카메라를 끄면 거기까지 남기고, 다음에 다시 찍을 수 있다', async () => {
  const w = world('ok'); await w.film(); await w.run(2100); w.M.stopCam(); await w.run(100); eq([w.out, w.M.on(), w.left()], [[45, 2120], false, 0]);
  const x = world('mute'); await x.film(); await x.run(2100); x.M.stopCam(); await x.run(4100); eq(x.out, [40, 6100]);
});
(async () => {
  let bad = 0;
  for (const [n, f] of T) { try { await f(); console.log('통과 ' + n); } catch (e) { bad++; console.log('실패 ' + n + '\n     ' + String(e && e.message).split('\n').slice(0, 14).join('\n     ')); } }
  console.log('\n' + (bad ? '실패 ' + bad + '/' + T.length : '모두 통과 (' + T.length + ')')); process.exit(bad ? 1 : 0);
})();
