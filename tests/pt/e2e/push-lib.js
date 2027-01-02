/* 휴대폰 회사의 알림 서버 자리(flow-hc, flow-zzb). 진짜 워커 코드가 그리로 거는 전화를 받아 서명을 확인하고, 폰의 열쇠로 풀어(서버와 다른 코드로) 나온 글을 적어 둔다.
 * 시험은 그 글(sent[i].text)을 그대로 폰에 넣는다(phone.js 의 deliver). */
'use strict';
const crypto = require('crypto');
const ua = crypto.createECDH('prime256v1'), secret = crypto.randomBytes(16); ua.generateKeys();   // 이 폰의 알림 열쇠
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
// 폰이 하듯이 푼다(RFC 8291 · 8188 aes128gcm)
function open(b) {
  const from = b.subarray(21, 21 + b[20]), data = b.subarray(21 + b[20]), hk = (key, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n));
  const ikm = hk(ua.computeSecret(from), secret, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), from]), 32), salt = b.subarray(0, 16);
  const d = crypto.createDecipheriv('aes-128-gcm', hk(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hk(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)); d.setAuthTag(data.subarray(-16));
  const p = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]); let i = p.length - 1; while (i > 0 && p[i] === 0) i--;
  if (p[i] !== 2) throw new Error('마지막 덩어리 표시가 없습니다'); return p.subarray(0, i).toString('utf8');
}
// 알림 서버가 하듯이 서명을 확인한다(RFC 8292). key 는 폰이 연결할 때 받은 서버 열쇠와 같아야 한다(다르면 진짜 알림 서버는 403 으로 거절한다)
function signer(h) {
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), ?k=([\w-]+)$/.exec(h || ''), k = Buffer.from(m[4], 'base64url'), xy = (a, z) => k.subarray(a, z).toString('base64url');
  const pub = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: xy(1, 33), y: xy(33, 65) } });
  return { ok: crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')), key: Array.from(k), jwt: JSON.parse(Buffer.from(m[2], 'base64url')) };
}
const sent = [], gone = [];   // gone = 끝났다고(410) 답할 연결의 이름
globalThis.fetch = async (input, init) => {   // 워커가 바깥으로 거는 전화
  const u = new URL(typeof input === 'string' ? input : input.url), h = new Headers(init.headers);
  if (u.hostname === 'api.groq.com') return J({ text: '벤치프레스 60킬로 10회 3세트', duration: 3, segments: [{ start: 0, end: 3, text: '벤치프레스 60킬로 10회 3세트', no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.2 }] });
  if (u.hostname !== 'fcm.googleapis.com') throw new Error('시험에서 정하지 않은 바깥 주소: ' + u.hostname);
  sent.push({ at: Date.now(), to: u.pathname.split('/').pop(), ttl: Number(h.get('ttl')), enc: h.get('content-encoding'), topic: h.get('topic') || '', by: signer(h.get('authorization')), text: open(Buffer.from(init.body)) });
  return new Response('', { status: gone.indexOf(sent[sent.length - 1].to) >= 0 ? 410 : 201 });
};
module.exports = { sent, gone, keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: secret.toString('base64url') } };
