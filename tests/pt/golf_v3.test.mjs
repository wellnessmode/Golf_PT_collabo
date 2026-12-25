// 골프 앱 받아쓰기 새 길(GOLF_STT_MODEL=large-v3) 테스트 — node tests/pt/golf_v3.test.mjs   (Groq 는 가짜, 열쇠도 지어낸 값)
import assert from 'node:assert/strict';
import { loadNew, fakeBucket, mockFetch, jsonRes, call } from './_worker_harness.mjs';
const seg=(text,ns,lp,cr)=>({text,no_speech_prob:ns,avg_logprob:lp,compression_ratio:cr,start:0,end:1});
let bad=0; const say=console.log;
async function run(replies, over={}, hdr={}){
  const w=await loadNew(); let i=0;
  const m=mockFetch([{match:'api.groq.com',reply:()=>{const r=replies[Math.min(i++,replies.length-1)]; if(r==='net') throw new TypeError('fetch failed'); return typeof r==='number'?new Response('x',{status:r}):jsonRes(r);}}]);
  try{ const r=await call(w,{APP_API_KEY:'k',GROQ_API_KEY:'g',BUCKET:fakeBucket(),GOLF_STT_MODEL:'large-v3',...over},'POST','/stt',{headers:{'X-API-Key':'k','Content-Type':'audio/mp4',...hdr},body:new Uint8Array(5000).fill(7)});
    return {r,models:m.calls.map(c=>c.form.model),prompts:m.calls.map(c=>c.form.prompt||'')}; } finally{m.restore();}
}
async function t(n,f){ try{await f(); say('ok '+n);}catch(e){bad++; say('NOT OK '+n+' '+e.message);} }
const good={text:'백스윙',segments:[seg('백스윙',0,-0.2,1.1)]};
const V='whisper-large-v3',T='whisper-large-v3-turbo';
await t('켜면 v3 한 번, 골프 힌트, 응답 {text}',async()=>{const x=await run([good]);assert.deepEqual(x.models,[V]);assert.ok(x.prompts[0].startsWith('골프 레슨입니다.'));assert.deepEqual(x.r.json,{text:'백스윙'});});
for(const f of [429,500,400,'net']) await t('v3 실패 '+f+' → turbo',async()=>{const x=await run([f,good]);assert.deepEqual(x.models,[V,T]);assert.equal(x.r.json.text,'백스윙');});
await t('둘 다 실패 → 502 (앱이 다시 시도하고 원본 보관)',async()=>{const x=await run([429,429]);assert.equal(x.r.status,502);});
await t('반복만 → 빈 글',async()=>{const x=await run([{text:'네. 네. 네.',segments:[seg('네. 네. 네.',0.1,-0.3,5)]}]);assert.equal(x.r.json.text,'');});
await t('신뢰도만 낮은 말 → 살림',async()=>{const x=await run([{text:'오른발',segments:[seg('오른발',0.1,-1.2,1.1),seg('네네네',0.1,-0.2,4)]}]);assert.equal(x.r.json.text,'오른발');});
await t('힌트 보내는 예전 PT 앱 → turbo 그대로',async()=>{const x=await run([good],{}, {'X-STT-Prompt':'PT'});assert.deepEqual(x.models,[T]);assert.equal(x.prompts[0],'PT');});
await t('스위치 없음 → turbo 그대로',async()=>{const x=await run([good],{GOLF_STT_MODEL:undefined});assert.deepEqual(x.models,[T]);});
say(bad?bad+' failed':'all passed'); process.exit(bad?1:0);
