'use strict';
const el=id=>document.getElementById(id);
const primary=el('primary'),codex=el('codex'),auto=el('auto');
let preferences=HJ.base,tab,pattern,scriptId,channel,ready=false,state={mode:'off'},busy=false;
const message=(hj,extra={})=>chrome.tabs.sendMessage(tab.id,{hj,...extra},{frameId:0});
const book='M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14';
const undo='M9 5 3 11l6 6M3 11h11c5 0 7 3 7 8';
function styleButtons(style){
  for(const b of document.querySelectorAll('[data-style]'))b.setAttribute('aria-pressed',String(b.dataset.style===style));
}
function display(s){
  state=s;
  const on=s.mode!=='off',cloud=s.mode==='codex';
  el('info').textContent=s.error||s.notice||'网页 · '+(preferences.localEngine==='ollama'?'Ollama 本机翻译':'Chrome 本地翻译');
  el('info').parentNode.className='status '+(s.error||s.blocked?'error':s.busy?'busy':on?'active':'');
  el('count').textContent=s.count&&!s.blocked?(s.local&&s.refined?s.refined+' 段精译 · '+s.local+' 段本地':s.count+' 段'):'';
  el('main-icon').setAttribute('d',on?undo:book);
  primary.querySelector('span').textContent=on?'还原网页原文':preferences.display==='zh'?'翻译网页 · 仅中文':'开启网页双语';
  primary.disabled=!ready||s.blocked&&!on;
  codex.disabled=!ready||s.blocked;
  const retry=cloud&&s.error, keep=cloud&&!s.error&&!s.more;
  codex.querySelector('span').textContent=retry?'重试 Codex 精译':keep?s.busy?'取消精译':'切换为本地翻译':s.more?'继续 Codex 精译':'Codex 精译正文';
  el('scope').textContent=keep?s.busy?'保留本地译文':'仅本地':'仅此页';
  el('privacy').textContent=keep?(s.busy?'可关闭面板继续阅读，精译完成后自动替换。':'本次使用了 Codex。其他页面仍默认使用本地翻译。'):'精译会将正文发送给 OpenAI，使用 Codex 额度。';
  if(s.style)styleButtons(s.style);
}
function warn(t){el('info').textContent=t;el('info').parentNode.className='status error'}
async function act(action){
  if(busy||!ready)return;
  busy=true;
  try{display(await message(action))}
  catch{warn('网页已切换，请重新打开行间')}
  finally{busy=false}
}
async function site(url){
  if(url.protocol!=='https:'||url.hostname.includes(':'))return;
  pattern='https://'+url.hostname+'/*';
  scriptId='hj-'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pattern)))).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,32);
  const [scripts,allowed]=await Promise.all([chrome.scripting.getRegisteredContentScripts({ids:[scriptId]}),chrome.permissions.contains({origins:[pattern]})]);
  auto.checked=!!scripts.length&&allowed;auto.disabled=false;
}
async function openPopup(){
  const [active]=await chrome.tabs.query({currentWindow:true,active:true});
  tab=active;
  if(!/^https?:/.test(tab?.url||''))return warn('请打开普通网页后使用');
  const url=new URL(tab.url);
  el('host').textContent=url.hostname;
  preferences=await HJ.read();
  startVideo(url).catch(()=>{});
  let first;
  try{
    try{first=await message('status')}
    catch{
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['config.js','reader.js']});
      first=await message('status');
    }
    ready=true;display(first);
    channel=chrome.tabs.connect(tab.id,{name:'hj-status',frameId:0});
    channel.onMessage.addListener(display);
    channel.onDisconnect.addListener(()=>{void chrome.runtime.lastError;ready=false;primary.disabled=codex.disabled=true;warn('网页已切换，请重新打开行间')});
    await site(url);
  }catch{warn(ready?'暂时无法更改站点权限':'此页不允许扩展读取正文')}
}
primary.onclick=()=>act(state.mode==='off'?'local':'stop');
codex.onclick=()=>act(state.mode==='codex'&&!state.more&&!state.error?'local':'codex');
for(const btn of document.querySelectorAll('[data-style]'))btn.onclick=async()=>{
  const value=btn.dataset.style;
  styleButtons(value);
  await chrome.storage.local.set({readingStyle:value});
};
auto.onchange=async()=>{
  const enabled=auto.checked;auto.disabled=true;
  try{
    if(enabled&&!await chrome.permissions.request({origins:[pattern]})){auto.checked=false;return}
    const scripts=await chrome.scripting.getRegisteredContentScripts({ids:[scriptId]});
    if(scripts.length)await chrome.scripting.unregisterContentScripts({ids:[scriptId]});
    if(enabled){
      await chrome.scripting.registerContentScripts([{id:scriptId,matches:[pattern],js:['config.js','reader.js','auto.js'],runAt:'document_start',persistAcrossSessions:true}]);
      await chrome.storage.local.set({[scriptId]:true});
      if(state.blocked)warn('已开启此站双语，刷新网页生效');
      else if(state.mode==='off')await act('local');
    }else{await chrome.storage.local.remove(scriptId);await HJ.releaseOrigin(pattern)}
  }catch{auto.checked=!enabled;warn('站点权限未更新，请重试')}
  finally{auto.disabled=false}
};
chrome.commands.getAll().then(cmds=>{
  const key=cmds.find(c=>c.name==='toggle-local')?.shortcut;
  el('key').textContent=key?.replace(/Alt\+Shift\+/i,'⌥ ⇧ ')||'';
});
chrome.storage.local.get(['readingStyle','quiet']).then(p=>styleButtons(p.readingStyle||(p.quiet?'soft':'native')));
openPopup().catch(()=>warn('请重新打开行间'));

el('settings').onclick=()=>chrome.runtime.openOptionsPage();
async function startVideo(url){
  const target={tabId:tab.id},yt=url.hostname==='www.youtube.com';
  if(!yt){
    const [check]=await chrome.scripting.executeScript({target,func:()=>!!document.querySelector('video')});
    if(!check?.result)return;
  }
  const send=videoAction=>chrome.tabs.sendMessage(tab.id,{videoAction},{frameId:0});
  let data;
  try{data=await send('status')}catch{
    await chrome.scripting.executeScript({target,files:HJ.videoFiles});
    data=await send('status');
  }
  const btn=el('videoToggle'),section=el('videoSection'),recap=el('recap'),mode=el('mode'),fine=el('refine');
  let previous='',waiting=false,timer,pinError='';
  const pin=el('pin');
  pin.onclick=async()=>{
    pin.disabled=true;
    try{
      if(await HJ.pin(true)){pin.hidden=true;pinError=''}
      else pinError='未授权常驻，仍可手动翻译';
    }catch{pinError='请在行间设置中开启常驻按钮'}
    finally{pin.disabled=false}
  };
  function render(s){
    section.hidden=!s||(!s.available&&!s.on&&(!yt||url.pathname!=='/watch'));
    if(section.hidden)return;
    el('engine').textContent=({hybrid:'Chrome + Codex',chrome:'Chrome 本地',ollama:'Ollama 本机'})[s.engine];
    btn.textContent=!s.enabled?'去设置中启用字幕':s.on?'关闭字幕翻译':'开启字幕翻译';
    btn.disabled=s.enabled&&!s.available&&!s.on;
    btn.setAttribute('aria-pressed',String(s.on));
    pin.hidden=!yt||s.pinned||!s.enabled;
    el('videoDetail').textContent=pinError||(s.enabled?s.detail:'视频字幕功能已关闭');
    el('videoPrivacy').textContent=s.enabled&&(s.engine==='hybrid'||s.hybrid)?'精译会将本视频的字幕分批发送给 OpenAI，使用 Codex 额度。':'';
    mode.hidden=!s.on;mode.textContent=s.mode==='dual'?'仅看中文':'显示双语';
    mode.title='仅对本次播放生效';
    fine.hidden=!s.hybrid&&!(!s.on&&s.enabled&&s.available&&s.engine==='hybrid');
    fine.textContent=!s.on?'本次只用 Chrome 翻译':!s.canRefine?'仅用本地':s.engine==='hybrid'?'继续 Codex 精译':'开启 Codex 精译';
    fine.onclick=()=>actVideo(s.canRefine?'refine':'local');
    const signature=JSON.stringify(s.history);
    if(signature!==previous){
      previous=signature;recap.hidden=!s.history.length;
      recap.querySelector('ol').replaceChildren(...s.history.map(text=>{
        const item=document.createElement('li');item.textContent=text;return item;
      }));
    }
    btn.onclick=()=>s.enabled?actVideo('toggle'):chrome.runtime.openOptionsPage();
  }
  async function actVideo(action){
    if(waiting&&action==='status')return;
    if(action!=='status')pinError='';
    const token=waiting={};
    try{const data=await send(action);if(waiting===token)render(data)}
    catch{
      clearInterval(timer);btn.disabled=true;mode.hidden=fine.hidden=true;
      el('videoDetail').textContent='网页已切换，请重新打开行间';
    }finally{if(waiting===token)waiting=false}
  }
  render(data);
  mode.onclick=()=>actVideo('mode');
  if(!section.hidden||yt)timer=setInterval(()=>actVideo('status'),1200);
}

