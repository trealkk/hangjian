'use strict';
const el=id=>document.getElementById(id);
const draw=HJ.caption(el('stage'));
let c=HJ.base,pinned=false,busy=false,saveTimer;
const styleKeys=['zhSize','srcSize','opacity','offset','zhColor','srcColor','background','sourceFirst'];
const packs={en:'英文',ja:'日文'};
function saved(text='已自动保存',error=false){
  el('saved').textContent=text;
  el('saved').classList.toggle('error',error);
}
function preview(){
  const screen=el('screen');
  el('stage').style.bottom=Math.min(screen.clientHeight*.4,Math.max(28,screen.clientHeight*c.offset/100))+'px';
  draw(c,'穿过山谷，我们就能看到那片湖。','Beyond the valley, we’ll see the lake.',screen.clientWidth);
  for(const k of ['zhSize','srcSize','opacity','offset']){
    document.querySelector('output[for="'+k+'"]').textContent=c[k]+(k.endsWith('Size')?' px':'%');
  }
  el('sourceFirst').disabled=HJ.mode(c)==='zh';
  el('srcPanel').hidden=el('sourceFirst').disabled;
}
function render(){
  for(const k of Object.keys(c)){
    const field=el(k);
    if(k==='model'){
      if(c.model&&![...field.options].some(o=>o.value===c.model))field.add(new Option(c.model,c.model));
      el('modelRow').hidden=!field.options.length;
    }
    if(field.type==='checkbox')field.checked=c[k];else field.value=c[k];
  }
  el('ytPin').checked=pinned;
  el('ytPin').disabled=busy||!c.videoEnabled&&!pinned;
  el('videoAuto').disabled=!pinned||!c.videoEnabled;
  el('autoNote').textContent=(pinned?'':'先开启常驻按钮。')+'自动开启只使用本机翻译，不消耗 Codex 额度。';
  el('videoNote').textContent=HJ.engine(c)==='hybrid'?
    '仅本次视频的字幕分批发给 OpenAI，使用 Codex 额度。每轮最多 12 批，可在弹窗继续。':
    HJ.engine(c)==='chrome'?'使用 Chrome 语言包，字幕留在本机。':'Chrome 先译，Ollama 在本机精译。需保持 Ollama 运行。';
  el('test').disabled=!c.model;
  preview();
}
async function commit(patch){
  const old=c;c=HJ.normalize({...c,...patch});
  render();
  try{await chrome.storage.local.set({hjConfig:c});saved()}
  catch{c=old;render();saved('保存失败，请重试',true)}
}
function feedback(message,err=false){
  const node=el('modelStatus');
  node.hidden=false;node.textContent=message;node.classList.toggle('error',err);
}
async function detect(){
  el('detect').disabled=true;feedback('正在连接本机 Ollama…');
  try{
    const r=await chrome.runtime.sendMessage({type:'probe'});
    if(r.error)throw Error(r.error);
    if(!r.models?.length)throw Error('已连接 Ollama，请先在应用内安装本地模型。');
    const field=el('model');
    field.replaceChildren(new Option('选择已安装模型',''),...r.models.map(m=>new Option(m,m)));
    field.options[0].disabled=true;
    if(!r.models.includes(c.model)&&(c.localEngine==='ollama'||c.videoEngine==='ollama')){
      feedback('之前的模型已不可用，请选择其他已安装模型。',true);
    }else feedback('已发现 '+r.models.length+' 个模型。选中后可试译，网页与视频各自选择是否使用。');
    field.value=c.model;el('modelRow').hidden=false;
  }catch(e){feedback(e.message,true)}
  finally{el('detect').disabled=false}
}
async function test(){
  const model=c.model,now=performance.now();
  el('test').disabled=el('model').disabled=true;
  feedback('正在用 '+model+' 试译，首次加载可能需要几秒…');
  try{
    const r=await chrome.runtime.sendMessage({type:'probe',model});
    if(!r?.translation)throw Error(r?.error||'模型没有返回译文');
    feedback('A short walk takes us to the river.  →  '+r.translation+'  ·  '+((performance.now()-now)/1000).toFixed(1)+' 秒');
  }catch(e){feedback(e.message,true)}
  finally{el('test').disabled=el('model').disabled=false}
}
async function languagePack(code,install=false){
  const b=el(code),title=packs[code],pair={sourceLanguage:code,targetLanguage:'zh'};
  b.disabled=true;
  try{
    if(!globalThis.Translator)throw Error();
    if(install){
      b.textContent='准备'+title+'…';
      const model=await Translator.create({...pair,monitor:m=>m.addEventListener('downloadprogress',e=>{
        b.textContent=title+' '+Math.round(e.loaded*100)+'%';
      })});
      model.destroy();
    }
    const state=await Translator.availability(pair);
    b.disabled=state==='unavailable'||state==='available';
    b.textContent=state==='available'?title+'已就绪':state==='unavailable'?title+'不可用':'下载'+title;
    b.onclick=()=>languagePack(code,true);
  }catch{
    b.textContent=install?'重试'+title:title+'不可用';b.disabled=!install;
    if(install)saved('语言包未就绪，请检查 Chrome 或网络',true);
  }
}
async function pin(){
  const enabled=el('ytPin').checked;
  busy=true;el('ytPin').disabled=true;
  try{
    if(!await HJ.pin(enabled)){saved('未授权，仍可从弹窗手动开启',true);return}
    pinned=enabled;
    if(!pinned&&c.videoAuto)await commit({videoAuto:false});
    saved();
  }catch{saved('无法更新权限，请重新打开设置',true)}
  finally{busy=false;render()}
}
async function init(){
  el('version').textContent='v'+chrome.runtime.getManifest().version;
  const [p,allowed]=await Promise.all([chrome.storage.local.get(['hjConfig','ytPin','quiet','readingStyle']),
    chrome.permissions.contains({origins:[HJ.youTube]})]);
  c=HJ.normalize(p.hjConfig);pinned=!!p.ytPin&&allowed;
  if(!pinned&&c.videoAuto)await commit({videoAuto:false});
  el('readingStyle').value=p.readingStyle||(p.quiet?'soft':'native');
  el('readingStyle').onchange=async e=>{await chrome.storage.local.set({readingStyle:e.target.value});saved()};
  for(const k of Object.keys(c)){
    const field=el(k);
    field.onchange=()=>{
      if(field.value==='ollama'&&!c.model){
        render();location.hash='models';el('detect').focus();
        feedback('请先检测并选择本机模型，再返回上方选择 Ollama。',true);
        return;
      }
      const value=field.type==='checkbox'?field.checked:field.type==='range'?field.valueAsNumber:field.value;
      clearTimeout(saveTimer);commit({[k]:value});
    };
    if(['range','color'].includes(field.type))field.oninput=()=>{
      c=HJ.normalize({...c,[k]:field.type==='range'?field.valueAsNumber:field.value});
      preview();clearTimeout(saveTimer);saveTimer=setTimeout(()=>commit({}),85);
    };
  }
  el('ytPin').onchange=pin;
  el('reset').onclick=()=>commit(Object.fromEntries(styleKeys.map(k=>[k,HJ.base[k]])));
  el('detect').onclick=detect;el('test').onclick=test;
  render();new ResizeObserver(preview).observe(el('screen'));
  for(const code of Object.keys(packs))languagePack(code);
  const shortcut=(await chrome.commands.getAll()).find(cmd=>cmd.name==='toggle-local')?.shortcut;
  el('key').textContent=shortcut||'未设置';
  chrome.storage.onChanged.addListener((ch,area)=>{
    if(area!=='local')return;
    if(ch.readingStyle)el('readingStyle').value=ch.readingStyle.newValue;
    if(ch.ytPin)pinned=!!ch.ytPin.newValue;
    if(ch.hjConfig)c=HJ.normalize(ch.hjConfig.newValue);
    if(ch.hjConfig||ch.ytPin)render();
  });
}
const links=[...document.querySelectorAll('nav a')];
function indicate(){
  const bottom=scrollY+innerHeight>=document.documentElement.scrollHeight-5;
  const link=bottom?links.at(-1):links.filter(a=>document.querySelector(a.hash).getBoundingClientRect().top<=165).at(-1)||links[0];
  links.forEach(a=>a===link?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
addEventListener('scroll',indicate,{passive:true});
init().then(indicate).catch(()=>saved('设置加载失败，请刷新页面',true));
