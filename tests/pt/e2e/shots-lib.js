/* 수업 중 사진·영상(flow-zzs, flow-zzt)이 함께 쓰는 것.
 * 흉내인 것: 카메라와 마이크(브라우저의 가짜 기기), 카메라를 켤 때 폰이 마이크를 끄는 일(__camHit: 'mute' 잠깐 막음 · 'end' 빼앗음), 마이크를 다시 열지 못함(__noMic), 화면이 꺼짐(__hide),
 * 어느 쪽 카메라가 켜지지 않음(__noCam: 'user' 앞 · 'environment' 뒤 · 'all'), 폰이 카메라를 가져감(__camEnd). __side = 마지막으로 켠 쪽.
 * 진짜 아이폰·갤럭시가 카메라를 켤 때 마이크를 막는지는 폰에서만 알 수 있다. 여기서는 막지 않을 때 녹음이 그대로 이어지는지와, 막더라도 다시 이어지는지를 본다. */
'use strict';
// 저장 서버의 사진 자리: 올린 것을 들고 있다가 그대로 돌려준다. ups·dels = 올린 키·지운 키
async function store(t) {
  const P = { ups: [], dels: [], has: {} };
  await t.ctx.route('**/ptm/**', (r) => {
    const q = r.request(), w = q.method(), k = new URL(q.url()).pathname.replace(/^.*\/ptm\//, 'ptm/');
    if (w === 'PUT') { P.has[k] = [q.headers()['content-type'], q.postDataBuffer()]; P.ups.push(k); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    if (w === 'DELETE') { delete P.has[k]; P.dels.push(k); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    const x = P.has[k]; return r.fulfill(x ? { status: 200, contentType: x[0], body: w === 'HEAD' ? '' : x[1] } : { status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  });
  return P;
}
// 폰: 열린 마이크·카메라와 담고 있는 녹음기를 센다. 앱을 열기 전에 부른다
const phone = (t) => t.ctx.addInitScript(() => {
  if (!navigator.mediaDevices) return;
  const m = navigator.mediaDevices, gum = m.getUserMedia.bind(m), mics = window.__mics = [], cams = window.__cams = [], recs = window.__recs = [], MR = window.MediaRecorder;
  window.__camHit = ''; window.__noMic = false; window.__asks = 0; window.__noCam = ''; window.__side = '';
  const shut = (x) => { let off = true; Object.defineProperty(x, 'muted', { configurable: true, get: () => off }); x.dispatchEvent(new Event('mute')); window.__open = () => { off = false; x.dispatchEvent(new Event('unmute')); }; };
  m.getUserMedia = async (c) => {
    if (c && c.audio) { window.__asks++; if (window.__noMic) throw new DOMException('no', 'NotAllowedError'); }
    const side = c && c.video && c.video.facingMode ? c.video.facingMode.ideal : '';
    if (side && (window.__noCam === 'all' || window.__noCam === side)) throw new DOMException('no', 'NotReadableError');
    const s = await gum(c); if (side) window.__side = side;
    s.getAudioTracks().forEach((x) => mics.push(x)); s.getVideoTracks().forEach((x) => cams.push(x));
    if (c && c.video && window.__camHit) mics.filter((x) => x.readyState === 'live').forEach((x) => { if (window.__camHit === 'mute') shut(x); else { x.stop(); x.dispatchEvent(new Event('ended')); } });
    return s;
  };
  window.__camEnd = () => cams.filter((x) => x.readyState === 'live').forEach((x) => { x.stop(); x.dispatchEvent(new Event('ended')); });
  window.MediaRecorder = class extends MR { constructor(...a) { super(...a); recs.push(this); } };
  // [열린 마이크, 켜진 카메라, 소리를 담는 녹음기, 화면을 담는 녹음기, 마이크를 연 횟수]
  window.__dev = () => [mics.filter((x) => x.readyState === 'live').length, cams.filter((x) => x.readyState === 'live').length].concat([0, 1].map((v) => recs.filter((r) => r.state === 'recording' && !!r.stream.getVideoTracks().length === !!v).length), window.__asks);
  window.__hide = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); };
});
module.exports = { store, phone };
