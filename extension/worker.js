'use strict';
importScripts('config.js');
const nativeName = 'cn.hangjian.reader';
function badge(tabId,text='',title='行间 · 双语阅读'){
  Promise.all([
    chrome.action.setBadgeBackgroundColor({tabId,color:text==='!'?'#A44222':'#176453'}),
    chrome.action.setBadgeText({tabId,text}), chrome.action.setTitle({tabId,title})
  ]).catch(()=>{});
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (sender.id!==chrome.runtime.id) return;
  if(msg?.type==='badge' && sender.tab?.id && !sender.frameId){
    badge(sender.tab.id,String(msg.text||'').slice(0,4),String(msg.title||'行间 · 双语阅读').slice(0,120));
  }
});
chrome.runtime.onConnect.addListener(port=>{
  const s=port.sender;
  const local=port.name==='hj-model',video=port.name==='hj-subtitles';
  if((!local&&!video&&port.name!=='hj-translate')||s?.id!==chrome.runtime.id||!s.tab?.id||s.frameId!==0||!/^https?:/.test(s.url||'')){
    port.disconnect();return;
  }
  let bridge=null,done=false;
  function send(result){if(!done){done=true;try{port.postMessage(result)}catch{}}}
  port.onDisconnect.addListener(()=>{done=true;bridge?.disconnect()});
  port.onMessage.addListener(msg=>{
    if(bridge||done)return;
    if(!local&&!Array.isArray(msg.texts)) return send({error:'段落无效。'});
    if(local&&(typeof msg.text!=='string'||typeof msg.model!=='string'))return send({error:'请先选择本地模型'});
    try {
      bridge=chrome.runtime.connectNative(nativeName);
      bridge.onMessage.addListener(send);
      bridge.onDisconnect.addListener(()=>{
        void chrome.runtime.lastError;
        send({error:'本机连接程序不可用，请检查行间安装目录。'});
      });
      bridge.postMessage(local?{op:'local',text:msg.text,model:msg.model}:{op:'translate',texts:msg.texts,video});
    }catch{send({error:'本机连接程序不可用。'})}
  });
});
chrome.runtime.onMessage.addListener((msg,s,reply)=>{
  if(s.id!==chrome.runtime.id)return;
  if(msg?.type==='options'){chrome.runtime.openOptionsPage();return}
  if(msg?.type!=='probe'||s.url?.split('#')[0]!==chrome.runtime.getURL('options.html'))return;
  const payload=msg.model?{op:'local',model:msg.model,text:'A short walk takes us to the river.'}:{op:'models'};
  chrome.runtime.sendNativeMessage(nativeName,payload).then(reply,()=>reply({error:'请检查本机连接程序'}));
  return true;
});
chrome.commands.onCommand.addListener(async (command,tab)=>{
  if(command!=='toggle-local'||!tab?.id)return;
  try{
    try{await chrome.tabs.sendMessage(tab.id,{hj:'status'},{frameId:0})}
    catch{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['config.js','reader.js']})}
    await chrome.tabs.sendMessage(tab.id,{hj:'toggle'},{frameId:0});
  }catch{badge(tab.id,'!','此页无法翻译，请打开普通网页。')}
});
chrome.tabs.onUpdated.addListener((tabId,change)=>{
  if(change.status==='loading')badge(tabId);
});

// Chrome can discard dynamically registered scripts when an unpacked extension
// is reloaded. Recreate only previously opted-in, still-granted HTTPS origins.
async function restoreAuto(){
  const [{origins=[]},registered,saved]=await Promise.all([
    chrome.permissions.getAll(),chrome.scripting.getRegisteredContentScripts(),chrome.storage.local.get(null)
  ]);
  const exact=origins.filter(p=>/^https:\/\/[\w.-]+\/\*$/.test(p));
  await HJ.registerVideo(!!saved.ytPin&&exact.includes(HJ.youTube));
  const migrated={};
  for(const pattern of exact){
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pattern));
    const id='hj-'+Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,'0')).join('').slice(0,32);
    // In v1.0 exact HTTPS grants were requested only by the auto-translation switch.
    const enabled=saved[id]===true||(!saved.autoMigrated&&!saved.ytPin&&saved[id]!==false)||registered.some(s=>s.id===id);
    if(!enabled)continue;
    migrated[id]=true;
    const js=['config.js','reader.js','auto.js'];
    const old=registered.find(s=>s.id===id);
    if(!old)await chrome.scripting.registerContentScripts([{id,matches:[pattern],js,runAt:'document_start',persistAcrossSessions:true}]);
    else if(!old.js.includes('config.js'))await chrome.scripting.updateContentScripts([{id,js}]);
  }
  await chrome.storage.local.set({...migrated,autoMigrated:true});
}
chrome.runtime.onInstalled.addListener(()=>restoreAuto().catch(()=>{}));
chrome.runtime.onStartup.addListener(()=>restoreAuto().catch(()=>{}));
