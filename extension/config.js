(() => {
  'use strict';
  if(globalThis.HJ)return;
  const base={localEngine:'chrome',model:'',display:'dual',videoEngine:'hybrid',videoMode:'follow',videoAuto:false,
    videoEnabled:true,sourceFirst:false,zhSize:22,srcSize:16,zhColor:'#ffffff',srcColor:'#e0e5e4',background:'#080e13',opacity:78,offset:11};
  const choices={localEngine:['chrome','ollama'],display:['dual','zh'],videoEngine:['hybrid','follow','chrome','ollama'],videoMode:['follow','dual','zh']};
  const ranges={zhSize:[14,42],srcSize:[11,32],opacity:[0,100],offset:[4,38]};
  function normalize(input){
    const c={...base};
    for(const key of Object.keys(c)){
      const val=input?.[key];
      if(choices[key]){if(choices[key].includes(val))c[key]=val}
      else if(ranges[key]){
        const [a,b]=ranges[key];if(Number.isFinite(val))c[key]=Math.max(a,Math.min(b,Math.round(val)));
      }else if(typeof c[key]==='boolean'){if(typeof val==='boolean')c[key]=val}
      else if(key==='model'){if(typeof val==='string'&&val.length<150)c[key]=val}
      else if(/^#[a-f0-9]{6}$/i.test(val))c[key]=val;
    }
    return c;
  }
  const read=async()=>normalize((await chrome.storage.local.get('hjConfig')).hjConfig);
  const engine=c=>c.videoEngine==='follow'?c.localEngine:c.videoEngine;
  const mode=c=>c.videoMode==='follow'?c.display:c.videoMode;
  const youTube='https://www.youtube.com/*', videoId='hj-youtube-captions';
  const videoFiles=['config.js','subtitles.js','youtube.js','video.js'];
  async function registerVideo(on){
    const list=await chrome.scripting.getRegisteredContentScripts({ids:[videoId]});
    if(!on&&list.length)await chrome.scripting.unregisterContentScripts({ids:[videoId]});
    if(on){
      const row={id:videoId,matches:[youTube],js:videoFiles,runAt:'document_idle',persistAcrossSessions:true};
      if(!list.length)await chrome.scripting.registerContentScripts([row]);
      else if(String(list[0].js)!==String(videoFiles))await chrome.scripting.updateContentScripts([row]);
    }
  }
  async function releaseOrigin(pattern){
    const scripts=await chrome.scripting.getRegisteredContentScripts();
    if(!scripts.some(x=>x.matches.includes(pattern)))await chrome.permissions.remove({origins:[pattern]});
  }
  async function pin(on){
    if(on&&!await chrome.permissions.request({origins:[youTube]}))return false;
    await registerVideo(on);
    await chrome.storage.local.set({ytPin:on});
    if(!on)await releaseOrigin(youTube);
    else{
      const tabs=await chrome.tabs.query({url:youTube});
      await Promise.allSettled(tabs.filter(t=>!t.discarded).map(t=>
        chrome.scripting.executeScript({target:{tabId:t.id},files:videoFiles})));
    }
    return true;
  }
  // The options preview and real player share the same renderer.
  function caption(root){
    const box=document.createElement('div'),zh=document.createElement('div'),source=document.createElement('div');
    box.style.cssText='display:none;max-width:91%;border-radius:7px;padding:.32em .68em;text-align:center;overflow-wrap:anywhere;text-wrap:balance;white-space:pre-line;font:16px/1.38 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-shadow:0 1px 3px #0009;pointer-events:none';
    zh.lang='zh-Hans';zh.style.fontWeight='550';
    box.append(zh,source);root.append(box);
    return (c,chinese,original,width)=>{
      const scale=Math.max(.73,Math.min(1.4,width/810));
      box.style.display=chinese?'flex':'none';box.style.gap='2px';
      box.style.flexDirection=c.sourceFirst?'column-reverse':'column';
      box.style.background=c.background+Math.round(c.opacity*2.55).toString(16).padStart(2,'0');
      zh.style.fontSize=Math.round(c.zhSize*scale)+'px';source.style.fontSize=Math.round(c.srcSize*scale)+'px';
      zh.style.color=c.zhColor;source.style.color=c.srcColor;
      const second=mode(c)==='dual'?original:'';
      if(zh.textContent!==chinese)zh.textContent=chinese;
      if(source.textContent!==second)source.textContent=second;
      source.style.display=source.textContent?'block':'none';
    };
  }
  function request(name,data,signal){
    return new Promise((resolve,reject)=>{
      if(signal?.aborted)return reject(Error('已停止'));
      const port=chrome.runtime.connect({name});let done=false;
      const finish=(err,val)=>{
        if(done)return;done=true;signal?.removeEventListener('abort',abort);
        try{port.disconnect()}catch{}
        if(err)reject(Error(err));else resolve(val);
      };
      const abort=()=>finish('已停止');
      signal?.addEventListener('abort',abort,{once:true});
      port.onMessage.addListener(r=>finish(r?.error,r));
      port.onDisconnect.addListener(()=>{void chrome.runtime.lastError;finish('无法连接本机程序')});
      try{port.postMessage(data)}catch{finish("无法发送翻译请求")}
    });
  }
  async function codex(texts,signal,video=false){
    const result=await HJ.request(video?'hj-subtitles':'hj-translate',{texts},signal);
    const values=result?.translations;
    if(!Array.isArray(values)||values.length!==texts.length||values.some(t=>typeof t!=='string'||!t.trim()))
      throw Error('精译结果不完整，请重试');
    return values;
  }
  globalThis.HJ={codex,base,read,normalize,engine,mode,caption,request,videoFiles,videoId,youTube,registerVideo,releaseOrigin,pin};
})();
