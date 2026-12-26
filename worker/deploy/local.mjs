// 서버 파일 하나를 이 컴퓨터에서 불러와, 공개 주소에 물을 요청들(ask.mjs)에 뭐라고 답하는지 잰다. server.mjs 가 따로 띄워 쓴다.
// 서비스를 바꾸기 전에 "지금 서버와 답이 달라질 요청"을 미리 알려고 한다. 밖으로 나가는 요청은 막고, 저장소(R2)는 빈 것으로 흉내 낸다.
// 받는 것: 파일 경로, 그리고 표준 입력으로 설정 [{name, type, text}] (키는 값을 모르므로 아무 글자나 넣는다). 내는 것: 잰 결과 한 줄. 서버 코드의 기록은 버린다.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { makeAsk } from './ask.mjs';

const env = {}, no = async () => { throw new Error('off'); };
JSON.parse(fs.readFileSync(0, 'utf8')).forEach((b) => {
  if (b.type === 'r2_bucket') env[b.name] = { get: async () => null, head: async () => null, list: async () => ({ objects: [], delimitedPrefixes: [], truncated: false }), put: no, delete: no };
  else if (/_text$/.test(b.type)) env[b.name] = typeof b.text === 'string' ? b.text : 'x';
});
['log', 'info', 'warn', 'error', 'debug'].forEach((k) => { console[k] = () => { }; });
globalThis.fetch = no;
const server = (await import(pathToFileURL(process.argv[2]).href)).default;
const ask = makeAsk({ fetch: async (url, o) => server.fetch(new Request(url, o), env, { waitUntil() { }, passThroughOnException() { } }), sleep: async () => { } });
fs.writeSync(1, JSON.stringify(await ask.measure('https://server.example')));
process.exit(0);
