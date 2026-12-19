(() => {
  'use strict';
  if(globalThis.__hjVideo){globalThis.__hjVideo.refresh();return}
  const yt=location.hostname==='www.youtube.com';
  const clean=s=>String(s||'').replace(/<[^>\n]{1,80}>/g,'').replace(/&amp;/g,'&').replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/\s+/g,' ').trim().slice(0,600);
  const videoKey=v=>yt?new URL(location.href).searchParams.get('v')||location.pathname:v.currentSrc||v.src||v.srcObject;
  function tracks(v){
    return [...(v.textTracks||[])].filter(t=>['subtitles','captions'].includes(t.kind));
  }
  function player(){
    if(yt&&!(location.pathname==='/watch'&&new URL(location.href).searchParams.get('v')))return null;
    if(yt)return document.querySelector('#movie_player video.html5-main-video,#movie_player video');
    const list=[...document.querySelectorAll('video')].filter(v=>v.isConnected&&v.clientWidth>=160&&v.clientHeight>=80);
    return list.sort((a,b)=>Number(a.paused)-Number(b.paused)||b.clientWidth-a.clientWidth)[0];
  }
  const container=v=>yt?v.closest('#movie_player'):null;
  const cc=v=>container(v)?.querySelector('.ytp-subtitles-button');
  function cueText(t){return clean([...t?.activeCues||[]].map(c=>c.text).join(' '))}
  function at(rows,time){
    let lo=0,hi=rows.length;
    while(lo<hi){const m=(lo+hi)>>1;if(rows[m].at<=time)lo=m+1;else hi=m}
    return lo-1;
  }
  const {onScreen,timeline,showTracks,resolve:resolveYouTube,resetRoll}=HJ.youtube({container,cc,clean,live:s=>live(s)});
  let config=HJ.base,pinned=false,session=null,button=null,status='',lastAuto,active=true,timer;
  const lifetime=new AbortController();
  const live=s=>s===session&&!s.ctrl.signal.aborted&&s.v.isConnected&&videoKey(s.v)===s.key;
  function renderLayer(s){
    const host=document.createElement('div');host.dataset.hjVideo='';host.translate=false;
    host.style.cssText='all:initial!important;display:block!important;position:fixed!important;pointer-events:none!important;z-index:2147483646!important;overflow:hidden!important';
    const root=host.attachShadow({mode:'closed'}),stage=document.createElement('div'),note=document.createElement('div');
    stage.style.cssText='position:absolute;inset-inline:0;display:flex;justify-content:center;pointer-events:none';
    note.style.cssText='display:none;position:absolute;top:10%;left:50%;transform:translateX(-50%);background:#102b27ed;border:1px solid #ffffff38;color:#fff;padding:9px 15px;border-radius:12px;font:13px/1.55 system-ui,sans-serif;max-width:85%;width:max-content;text-align:center';
    root.append(stage,note);
    const draw=HJ.caption(stage);
    let width=0,prior=null,styleTag,timer;
    let displayed='',translation='',holdTimer=null,managed=false;
    function reveal(){
      if(prior){
        if(prior.el.style.getPropertyValue('opacity')==='0'){
          if(prior.value)prior.el.style.setProperty('opacity',prior.value,prior.priority);
          else prior.el.style.removeProperty('opacity');
        }
        prior=null;
      }
      styleTag?.remove();styleTag=null;s.v.removeAttribute('data-hj-cues');
    }
    function hideNative(){
      const el=container(s.v)?.querySelector('.ytp-caption-window-container');
      if(el){
        if(el!==prior?.el){
          reveal();
          prior={el,value:el.style.getPropertyValue('opacity'),priority:el.style.getPropertyPriority('opacity')};
        }
        if(el.style.getPropertyValue('opacity')!=='0')el.style.setProperty('opacity','0','important');
      }
      if(s.track&&!yt&&!styleTag){
        s.v.setAttribute('data-hj-cues','');
        styleTag=document.createElement('style');styleTag.textContent='video[data-hj-cues]::cue { color:transparent!important;background:transparent!important;text-shadow:none!important }';
        document.head.append(styleTag);
      }
    }
    function show(text,zh,force=false){
      if(!force&&displayed===text&&translation===zh)return;
      displayed=text;translation=zh;
      draw(s.mode?{...config,videoMode:s.mode}:config,zh,text,width);
    }
    function clear(){
      clearTimeout(holdTimer);holdTimer=null;
      if(managed){managed=false;reveal()}
      show('','');
    }
    function paint(force=false){
      const text=s.current;
      let zh=s.refined.get(text)||s.fast.get(text)||'';
      // Do not change the wording underneath the reader. A late refinement
      // remains available on pause, in history and when replaying the cue.
      if(text&&text===displayed&&translation&&!s.v.paused)zh=translation;
      if(zh){
        clearTimeout(holdTimer);holdTimer=null;
        managed=true;hideNative();show(text,zh,force);return;
      }
      if(!managed)return;
      if(text&&!language(text)){clear();return}
      if(force)show(displayed,translation,true);
      // Hold both lines as one pair. A gap may be a transient DOM removal.
      // A slow or failed engine must still give the original back promptly.
      if(holdTimer!==null)return;
      holdTimer=setTimeout(()=>{
        holdTimer=null;
        if(!live(s))return;
        if(!s.current)show('','');
        else if(s.fast.has(s.current)||s.refined.has(s.current))paint();
        else clear();
      },text?520:220);
    }
    function place(){
      if(!live(s))return;
      const full=document.fullscreenElement;
      const parent=full&&full.contains(s.v)?full:document.body;
      if(parent!==host.parentElement)parent.append(host);
      const rect=s.v.getBoundingClientRect();width=rect.width;
      const left=rect.left,top=rect.top;
      for(const [key,n] of Object.entries({left,top,width,height:rect.height}))host.style.setProperty(key,n+'px','important');
      stage.style.bottom=Math.min(rect.height*.4,Math.max(28,rect.height*config.offset/100))+'px';
      // A scroll only repositions the layer. Avoid rewriting two lines on every frame.
      if(place.width!==width||place.style!==config){paint(true);place.width=width;place.style=config}
    }
    const opts={passive:true,signal:s.ctrl.signal};
    let raf;
    function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;place()})}
    addEventListener('scroll',schedule,{...opts,capture:true});addEventListener('resize',schedule,opts);
    document.addEventListener('fullscreenchange',schedule,opts);
    const ro=new ResizeObserver(schedule);ro.observe(s.v);place();
    return {paint,place,clear,maintain(){if(managed)hideNative()},notice(msg,choose=false){
      clearTimeout(timer);note.textContent=msg;note.style.display='block';
      if(choose){
        const action=document.createElement('button');action.textContent='选择原文字幕';
        action.style.cssText='cursor:pointer;pointer-events:auto;font:inherit;border:1px solid #ffffff66;border-radius:7px;background:#ffffff16;color:white;margin-left:10px;padding:3px 8px';
        action.onclick=e=>{
          if(!e.isTrusted)return;
          e.stopPropagation();e.preventDefault();
          note.style.display='none';
          // Let the player finish its outside-click handling before opening its controls.
          setTimeout(()=>showTracks(s),50);
        };
        note.append(action);
      }
      timer=setTimeout(()=>note.style.display='none',choose?9500:3500);
    },dismiss(){clearTimeout(timer);note.style.display='none';
    },dispose(){clearTimeout(timer);clearTimeout(holdTimer);ro.disconnect();reveal();host.remove()}};
  }
  const {language,quick,prepareNext,refine,warn}=HJ.subtitles({live,at});
  function change(s,text){
    if(!live(s)||text===s.current)return;
    clearTimeout(s.delay);s.current=text;s.view.paint();
    if(yt&&text&&!language(text)&&/\p{Script=Han}{2}/u.test(text)){
      if(!s.chinese){
        s.chinese=true;s.rows=[];s.resource=null;s.batch?.abort();s.recent=[];
        s.view.notice('当前为中文字幕，请选英语或日语',true);
      }
      return;
    }
    if(!text||!language(text))return;
    s.found=true;
    if(s.chinese){s.chinese=false;s.view.dismiss();s.lastTry=0}
    s.delay=setTimeout(async()=>{
      if(!live(s)||s.current!==text)return;
      s.delay=null;s.recent.push(text);if(s.recent.length>36)s.recent.shift();
      quick(s,text);
      if(yt&&s.engine!=='chrome'&&!s.rows.length&&!s.batches){
        // Let YouTube finish exposing its first set of timed cues without delaying Chrome.
        s.preparing=true;
        try{await Promise.race([timeline(s),new Promise(r=>setTimeout(r,450))])}
        finally{s.preparing=false}
      }
      if(live(s)&&s.current===text){prepareNext(s);refine(s)}
    },yt&&s.matched?.text!==text?30:0);
  }
  function clearCue(s){
    clearTimeout(s.delay);s.delay=null;s.next=null;s.matched=null;
    resetRoll(s);s.current='';s.view.clear();
  }
  function stop(message=''){
    const s=session;session=null;status=message;
    if(!s)return;
    if(!yt)clearInterval(timer);
    s.batch?.abort();s.ctrl.abort();clearTimeout(s.delay);clearTimeout(s.emptyTimer);
    resetRoll(s);s.observer?.disconnect();s.view.dispose();
    for(const tr of s.models.values())tr.destroy();
    if(s.restoreTrack&&s.track?.mode==='showing')s.track.mode=s.restoreTrack;
    const b=cc(s.v);
    if(s.enabledCC&&b?.getAttribute('aria-pressed')==='true'&&s.key===videoKey(s.v))b.click();
    decorate();
  }
  function attach(s){
    if(yt){
      const r=container(s.v),button=cc(s.v);
      if(!r)return;
      if(!s.ccTried&&button&&button.getAttribute('aria-disabled')!=='true'&&button.getAttribute('aria-pressed')==='false'){
        s.ccTried=true;s.enabledCC=true;button.click();
      }
      if(button?.getAttribute('aria-pressed')==='true')s.ccTried=true;
      const node=r.querySelector('.ytp-caption-window-container');
      if(node&&s.observed!==node){
        s.observer?.disconnect();s.observed=node;
        s.observer=new MutationObserver(()=>sync(s));
        s.observer.observe(node,{subtree:true,childList:true,characterData:true});
        s.view.maintain();
      }
      if(!s.chinese&&Date.now()-s.lastTry>4000){
        s.lastTry=Date.now();
        const before=s.rows;
        timeline(s).then(()=>{if(live(s)&&s.rows!==before&&s.rows.length)sync(s)});
      }
    }else{
      const all=tracks(s.v);
      let t=all.find(a=>a.mode==='showing')||all.find(a=>/^(en|ja)/i.test(a.language))||all[0];
      if(!t||s.track===t)return;
      if(s.track&&s.restoreTrack&&s.track.mode==='showing')s.track.mode=s.restoreTrack;
      s.track=t;s.restoreTrack=t.mode;
      if(t.mode!=='showing')t.mode='showing';
      t.addEventListener('cuechange',()=>sync(s),{signal:s.ctrl.signal});
      s.rows=[];s.rowCount=0;
    }
  }
  function sync(s){
    if(!live(s))return;
    const v=s.v;
    s.ad=!!container(v)?.matches('.ad-showing,.ad-interrupting');
    if(s.ad||v.seeking||v.ended||Date.now()<s.quietUntil){clearCue(s);return}
    if((yt&&cc(v)?.getAttribute('aria-pressed')==='false')||s.track?.mode==='disabled'){
      s.batch?.abort();
      clearCue(s);return;
    }
    if(s.track?.cues?.length&&s.track.cues.length!==s.rowCount){
      s.rowCount=s.track.cues.length;
      s.rows=Array.from(s.track.cues,c=>({at:c.startTime,end:c.endTime,text:clean(c.text)})).filter(c=>c.text);
    }
    const t=yt?resolveYouTube(s,onScreen(v),at(s.rows,v.currentTime),text=>change(s,text)):cueText(s.track);
    change(s,t);
    if(!s.preparing&&s.recent.includes(t))refine(s);
  }
  function start(v,manual,chromeOnly=false){
    if(!config.videoEnabled||!v||container(v)?.matches('.ad-showing,.ad-interrupting'))return;
    stop();
    const key=videoKey(v),selected=HJ.engine(config);
    const engine=chromeOnly||(!manual&&selected==='hybrid')?'chrome':selected;
    lastAuto=key;
    const s=session={v,key,engine,model:config.model,manual,ctrl:new AbortController(),seq:0,models:new Map(),
      fast:new Map(),refined:new Map(),recent:[],disabled:new Set(),current:'',rows:[],warning:'',retryAt:0,batches:0,lastTry:0,quietUntil:0};
    if(!yt)timer=setInterval(refresh,1300);
    s.view=renderLayer(s);
    status='';
    const opts={signal:s.ctrl.signal};
    v.addEventListener('seeking',()=>{s.seq++;s.batch?.abort();s.retryAt=0;s.quietUntil=Date.now()+140;s.recent=[];clearCue(s)},opts);
    v.addEventListener('seeked',()=>setTimeout(()=>sync(s),150),opts);
    v.addEventListener('timeupdate',()=>sync(s),opts);
    v.addEventListener('pause',()=>{if(live(s)){sync(s);s.view.paint()}},opts);
    if(!yt)v.addEventListener('emptied',()=>stop('视频已切换，请重新开启翻译'),opts);
    v.addEventListener('ended',()=>stop('视频已结束'),opts);
    attach(s);decorate();
    s.view.notice(engine==='hybrid'?'Chrome 先译 · Codex 仅精译本视频':engine==='ollama'?'字幕翻译已开启 · Ollama':'字幕翻译已开启 · Chrome 本地');
    sync(s);
    s.emptyTimer=setTimeout(()=>{
      if(!live(s)||s.found||s.chinese)return;
      if(yt){s.warning='未读到字幕，请开启 CC 并选择英语或日语';s.view.notice(s.warning,true)}
      else warn(s,'当前视频未提供可读取的字幕轨道');
    },6500);
  }
  function decorate(){
    if(!button)return;
    const enabled=!!session;
    const ad=!enabled&&button.closest('.ad-showing,.ad-interrupting');
    button.disabled=!!ad;button.style.opacity=ad?'.45':'';
    const title=ad?'行间 · 广告结束后可翻译':enabled?'行间 · 关闭字幕翻译':HJ.engine(config)==='hybrid'?'行间 · Chrome 先译，同时把本视频字幕分批发送给 OpenAI 精译，使用 Codex 额度':'行间 · 开启本地字幕翻译';
    button.setAttribute('aria-pressed',String(enabled));button.title=title;button.setAttribute('aria-label',title);
    button.firstElementChild.style.cssText='display:inline-grid;place-items:center;width:23px;height:20px;border:1.5px solid currentColor;border-radius:5px;line-height:1;font:600 14px/1 system-ui;box-sizing:border-box;color:'+(enabled?'#b8ffdc':'white')+';background:'+(enabled?'#165448':'#0003');
  }
  function mount(v){
    const bar=cc(v)?.parentElement||container(v)?.querySelector('.ytp-right-controls');
    if(!bar)return;
    if(bar===button?.parentElement){
      if(button.disabled!==(!session&&!!bar.closest('.ad-showing,.ad-interrupting')))decorate();
      return;
    }
    button?.remove();button=document.createElement('button');
    button.type='button';button.className='ytp-button notranslate';button.dataset.hjVideo='';
    button.style.cssText='position:relative;display:inline-flex;align-items:center;justify-content:center;vertical-align:top;min-width:35px;pointer-events:auto';
    const mark=document.createElement('span');mark.textContent='译';button.append(mark);
    button.addEventListener('click',e=>{
      if(!e.isTrusted)return;
      e.preventDefault();e.stopPropagation();
      if(session)stop();else start(player(),true);
    });
    const before=cc(v);bar.insertBefore(button,before?.parentElement===bar?before:bar.firstChild);
    decorate();
  }
  function refresh(){
    if(!active)return;
    if(!chrome.runtime?.id){dispose();return}
    if(!config.videoEnabled){stop();button?.remove();button=null;return}
    if(session&&!live(session))stop('视频已切换，请重新开启翻译');
    const v=session?.v||player();
    if(yt&&v)mount(v);
    if(!v){button?.remove();button=null;return}
    if(!session&&pinned&&yt&&config.videoAuto&&!v.paused&&videoKey(v)!==lastAuto&&location.pathname==='/watch'){
      start(v,false);
    }
    if(session){attach(session);sync(session)}
  }
  function snapshot(){
    const v=session?.v||player(),s=session;
    let detail=status||(!v?'未找到视频':!yt&&!tracks(v).length?'需可读的英文或日文字幕轨道':'可翻译已有的英文或日文字幕');
    const ad=!!(v&&container(v)?.matches('.ad-showing,.ad-interrupting'));
    if(s){
      detail=!s.found?'等待字幕 · 请开启 CC':s.engine==='chrome'?'Chrome 本地翻译'+(s.matched?' · 按时间轴换句':s.roll?' · 滚动字幕合并':''):s.engine==='ollama'?'本机 · '+s.model:
        (s.running?'Codex 精译中':'Codex 已开启')+' · '+s.refined.size+' 条精译';
      if(s.warning&&(!s.found||s.failed||s.disabled.size))detail=s.warning;
      if(s.chinese)detail='当前为中文字幕，请在 YouTube 字幕菜单选择英语或日语';
      if(yt&&cc(v)?.getAttribute('aria-pressed')==='false')detail='CC 已关闭，打开字幕后继续翻译';
    }
    const history=s?[...new Set([...s.recent].reverse())].filter(t=>s.refined.has(t)).slice(0,3).map(t=>s.refined.get(t)):[];
    if(ad)detail='广告播放中，正片开始后可翻译';
    return {available:!!v&&!ad,enabled:config.videoEnabled,on:!!s,engine:s?.engine||HJ.engine(config),detail,history,
      mode:s?.mode||HJ.mode(config),hybrid:!!s&&HJ.engine(config)==='hybrid',canRefine:!!s&&(s.engine!=='hybrid'||s.failed),pinned};
  }
  function settings(changes,area){
    if(area!=='local')return;
    if(changes.ytPin){
      pinned=!!changes.ytPin.newValue;
      if(!pinned&&yt){dispose();return}
    }
    if(changes.hjConfig){
      const old=config;config=HJ.normalize(changes.hjConfig.newValue);
      if(session&&(!config.videoEnabled||HJ.engine(old)!==HJ.engine(config)||session.engine==='ollama'&&old.model!==config.model||!session.manual&&!config.videoAuto))
        stop('设置已更新，点「译」重新开始');
      else if(session){if(old.videoMode!==config.videoMode||old.display!==config.display)session.mode=null;session.view.place()}
      if(!old.videoAuto&&config.videoAuto)lastAuto=undefined;
      decorate();refresh();
    }
  }
  function listen(msg,sender,respond){
    if(sender.id!==chrome.runtime.id||sender.tab||!msg.videoAction)return;
    init.then(()=>{
      if(msg.videoAction==='mode'&&session){
        session.mode=(session.mode||HJ.mode(config))==='dual'?'zh':'dual';
        session.view.paint(true);
      }
      if(msg.videoAction==='local'&&session?.engine==='hybrid'){
        session.engine='chrome';session.seq++;session.batch?.abort();session.failed=false;session.warning='';
      }
      if(msg.videoAction==='local'&&!session)start(player(),true,true);
      if(msg.videoAction==='refine'&&session&&HJ.engine(config)==='hybrid'){
        if(session.failed)session.batches=0;
        session.engine='hybrid';session.manual=true;session.failed=false;session.retryAt=0;session.warning='';
        refine(session);
      }
      if(msg.videoAction==='toggle'){
        if(session)stop();
        else start(player(),true);
      }
      respond(snapshot());
    });
    return true;
  }
  function dispose(){
    active=false;clearInterval(timer);lifetime.abort();stop();button?.remove();
    try{chrome.storage.onChanged.removeListener(settings);chrome.runtime.onMessage.removeListener(listen)}catch{}
    delete globalThis.__hjVideo;
  }
  globalThis.__hjVideo={refresh};
  chrome.storage.onChanged.addListener(settings);
  document.addEventListener('yt-navigate-start',()=>{stop();lastAuto=undefined},{signal:lifetime.signal});
  addEventListener('pagehide',()=>stop(),{signal:lifetime.signal});
  const init=chrome.storage.local.get(['hjConfig','ytPin']).then(p=>{
    if(!active)return;
    config=HJ.normalize(p.hjConfig);pinned=!!p.ytPin;
    refresh();if(yt)timer=setInterval(refresh,850);
  });
  chrome.runtime.onMessage.addListener(listen);
})();
