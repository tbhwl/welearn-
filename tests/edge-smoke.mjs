import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../WE-Learn-Helper');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'wl-edge-test-'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const edge=spawn(process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 ['--headless=new','--no-first-run','--no-default-browser-check','--disable-sync','--disable-background-networking','--disable-component-update','--disable-features=msEdgeFirstRunExperience','--host-resolver-rules=MAP * ~NOTFOUND','--user-data-dir='+profile,'--remote-debugging-port=0','--disable-extensions-except='+dir,'--load-extension='+dir,'about:blank'],{windowsHide:true,stdio:'ignore'});
let ws,seq=0,ctx=[],pending=new Map(),errors=[];
const page=process.argv.includes('--lowercase')?'studycourse.aspx':'StudyCourse.aspx';
const url='https://welearn.sflep.com/student/'+page+'?fixture=1';
const frame='https://centercourseware.sflep.com/fixture/index.html';
const outer='<style>body{margin:0}</style><iframe id="contentFrame" style="border:0;width:95%;height:580px" src="'+frame+'"></iframe>';
const inner=`<style>h3,.reset{counter-reset:b}et-choice{display:block;counter-increment:b}et-choice:before{content:counter(b) "."}li:before{content:"option "}</style><et-item></et-item><script>
const db=new WeakMap();window.angular={element:e=>({data:k=>k==='$etChoiceController'?db.get(e):undefined})};
window.actions=0;document.onclick=()=>actions++;
window.make=(n,key,multi=false,len=4)=>{
 const e=document.createElement('et-choice');e.setAttribute('et-index',n);
 e.innerHTML='<div class="wrapper"><ol>'+Array.from({length:len},(_,i)=>'<li>'+(len===2?['True','False'][i]:'Option '+i)+'</li>').join('')+'</ol></div>';
 db.set(e,{key,hasKey:!!key,multiple:multi,optionLength:len,value:[],multipleScoreMode:multi?'exact':undefined});return e
};
let n=0;
for(const groups of [[10,5],[2,4,4]]){
 let part=document.createElement('et-sub-item');part.innerHTML='<h3>Part</h3>';document.querySelector('et-item').append(part);
 for(let size of groups){
 let title=document.createElement('h4');if(size===5)title.className='reset';part.append(title);
 if(groups.length===3)part.append(document.createElement('audio'));
 for(let i=0;i<size;i++){n++;part.append(make(n,[i%(size===5?2:4)],false,size===5?2:4))}
 }}
window.db=db;
</script>`;
function call(method,params={}){return new Promise((resolve,reject)=>{let id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})}
async function ev(expression,contextId){let r=await call('Runtime.evaluate',{expression,contextId,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'evaluation failed');return r.result.value}
async function until(fn,label){for(let i=0;i<60;i++){try{if(await fn())return}catch{}await wait(125)}throw Error('timeout '+label+' '+JSON.stringify(ctx.map(c=>[c.id,c.origin,c.name]))+' '+errors.join(' '))}
const f=()=>ctx.findLast(c=>c.origin==='https://centercourseware.sflep.com'&&c.auxData.isDefault)?.id;
const ext=()=>ctx.findLast(c=>c.origin.startsWith('chrome-extension://'))?.id;
const read=s=>ev(s,f());
const labels="Array.from(document.querySelectorAll('[data-wlh-correct]'),e=>e.dataset.wlhCorrect)";
try{
 const file=path.join(profile,'DevToolsActivePort');await until(()=>fs.existsSync(file),'start');
 const port=fs.readFileSync(file,'utf8').split(/\r?\n/)[0];
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>ws.onopen=r);
 ws.onmessage=({data})=>{let {id,result,error,method,params:p}=JSON.parse(data);
 if(id){let h=pending.get(id);pending.delete(id);if(!h)return;error?h.reject(Error(error.message)):h.resolve(result);return}
 if(method==='Runtime.executionContextsCleared')ctx=[];
 if(method==='Runtime.executionContextCreated')ctx.push(p.context);
 if(method==='Runtime.executionContextDestroyed')ctx=ctx.filter(c=>c.id!==p.executionContextId);
 if(method==='Runtime.exceptionThrown')errors.push(p.exceptionDetails.exception?.description||'runtime error');
 if(method==='Fetch.requestPaused'){
 let html=p.request.url===url?outer:p.request.url===frame?inner:'';
 call('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:html?200:404,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'}],body:Buffer.from(html).toString('base64')});
 }};
 await call('Runtime.enable');await call('Page.enable');await call('Fetch.enable',{patterns:[{urlPattern:'https://*'}]});
 await call('Page.navigate',{url});
 await until(async()=>f()&&(await read(labels)).length===25,'automatic injection');
 console.log('PASS Edge unpacked MV3, 25 matches');
 const a=await read(labels);
 assert.deepEqual(a.slice(15).map(s=>Number(s.match(/第(\d+)题/)[1])),[1,2,3,4,5,6,7,8,9,10]);
 assert.match(a[10],/第1题/);
 assert.equal(await read("Array.from(document.querySelectorAll('et-choice')).every(e=>e.querySelectorAll('li')[db.get(e).key[0]].hasAttribute('data-wlh-correct'))"),true);
 assert.match(await read("getComputedStyle(document.querySelector('[data-wlh-correct]'),'::after').content"),/第1题/);
 assert.equal(await read("getComputedStyle(document.querySelector('[data-wlh-correct]'),'::after').color"),'rgb(7, 84, 49)');
 assert.ok(await ev("parseFloat(getComputedStyle(document.querySelector('iframe')).borderTopWidth)>20"));
 console.log('PASS numbering, 3 audio groups, labels, green CSS, reserved panel space');
 const tree=(await call('DOM.getDocument',{depth:-1,pierce:true})).root;
 function walk(n){return [n,...[...(n.children||[]),...(n.shadowRoots||[])].flatMap(walk)]}
 const nodes=walk(tree);
 async function click(name){
   const node=nodes.find(n=>n.nodeName===name);
   const {object}=await call('DOM.resolveNode',{nodeId:node.nodeId});
   await call('Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:'function(){this.click()}'});
 }
 const height=()=>ev("parseFloat(getComputedStyle(document.querySelector('iframe')).borderTopWidth)");
 const before=await height();
 await click('BUTTON');await until(async()=>await height()>before,'expand debug');
 await click('INPUT');await until(async()=>(await read(labels)).length===0,'panel hide');
 await click('INPUT');await until(async()=>(await read(labels)).length===25,'panel show');
 console.log('PASS panel switch and expanding debug area');
 const popup=await ev("chrome.runtime.getURL('popup.html')",ext());
 const {targetId}=await call('Target.createTarget',{url:popup,background:true});
 const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 function popupEval(expression){return new Promise((resolve,reject)=>{
   const id=++seq;pending.set(id,{resolve:r=>resolve(r.result.value),reject});
   ws.send(JSON.stringify({id,sessionId,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
 })}
 await until(async()=>String(await popupEval("document.body?.innerText")).includes('匹配 25 题'),'popup status');
 await popupEval("document.querySelector('input').click()");
 await until(async()=>(await read(labels)).length===0,'popup hide');
 await popupEval("document.querySelector('input').click()");
 await until(async()=>(await read(labels)).length===25,'popup show');
 await call('Target.closeTarget',{targetId});
 console.log('PASS popup status and switch');
 await read("document.querySelector('et-item').replaceChildren(make(1,[0,2],true),make(2,[1],false,2),make(3,null),make(4,[4]),make(5,[1,1],true))");
 await until(async()=>(await read(labels)).length===3,'switch');
 assert.deepEqual(await read(labels),['✓ 第1题 · A、C','✓ 第1题 · A、C','✓ 第2题 · B']);
 assert.equal(await read("actions===0&&Array.from(document.querySelectorAll('et-choice')).every(e=>db.get(e).value.length===0)"),true);
 await read("db.get(document.querySelector('et-choice')).key=[1,3]");
 await until(async()=>(await read(labels))[0].endsWith('B、D'),'controller update');
 console.log('PASS dynamic switch, multiple, binary, missing and malformed keys, delayed changes, no answer actions');
 await ev('chrome.storage.local.set({enabled:false})',ext());
 await until(async()=>(await read(labels)).length===0,'hide');
 await call('Page.reload');
 await until(async()=>ext()&&f()&&await read("document.querySelectorAll('et-choice').length===25")&&await ev("parseFloat(getComputedStyle(document.querySelector('iframe')).borderTopWidth)>20"),'reload');
 await wait(400);assert.equal((await read(labels)).length,0);
 await ev('chrome.storage.local.set({enabled:true})',ext());
 await until(async()=>(await read(labels)).length===25,'show');
 await ev("document.querySelector('iframe').replaceWith(document.querySelector('iframe').cloneNode())");
 await until(async()=>(await read(labels)).length===25,'new iframe');
 await call('Page.reload');await wait(500);
 await until(async()=>(await read(labels)).length===25,'visible reload');
 console.log('PASS hide/show, persistence, iframe replacement, visible reload');
 assert.deepEqual(errors,[]);
}finally{
 if(ws?.readyState===1){ws.send(JSON.stringify({id:++seq,method:'Browser.close'}));await wait(600);ws.close()}
 if(edge.exitCode===null)edge.kill();
 await wait(500);
 try{
   const actual=fs.realpathSync(profile);
   if(path.dirname(actual)!==fs.realpathSync(os.tmpdir()) || !/^wl-edge-test-[a-zA-Z0-9]{6}$/.test(path.basename(actual))) throw Error('unexpected directory');
   fs.rmSync(actual,{recursive:true,force:true,maxRetries:3});
 }catch{console.warn('Temporary test profile remains',profile)}
}
