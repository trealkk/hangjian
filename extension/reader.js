(() => {
  'use strict';
  if (globalThis.__hangjianReader) return;
  const marker='[data-hangjian-zh]', own=marker+',[data-hangjian-toast]';
  const protectedNodes=[own,'[data-hj-video]','.html5-video-player','.ytp-caption-window-container','ytd-transcript-segment-renderer','transcript-segment-view-model','[role=textbox]','[role=searchbox]','[hidden]','[inert]',
    'form','textarea','input','select','option','pre','code','samp','kbd','script','style','noscript','template','svg','canvas','video','iframe',
    'math','[contenteditable]:not([contenteditable=false])','[translate=no]','.notranslate','.sr-only','.visually-hidden',
    'immersive-translate-target-wrapper','[data-tab-translation-translation-mode]'].join(',');
  const excluded=protectedNodes+',[aria-hidden=true]';
  const heading='h1,h2,h3,h4,h5,h6,[role=heading]';
  const bars='nav,[role=navigation],[role=banner],[role=menubar],[role=toolbar],[role=tablist],header:not(main header,article header,section header,[role=main] header)';
  const panels='footer,aside,dialog,menu,[popover],[role=dialog],[role=menu],[role=listbox],[role=tree],[role=complementary],[role=contentinfo]';
  const widgets='.breadcrumb,.breadcrumbs,.pagination,.sidebar,.dropdown-menu,.navbar,.nav-menu,.toolbar,.tab-list,.nav-tabs,[aria-label*="breadcrumb" i],[aria-label*="pagination" i]';
  const regions=[bars,panels,widgets].join(',');
  const controls='summary,[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=treeitem],[role=option],[aria-haspopup]:not([aria-haspopup=false]),button[aria-expanded],[role=button][aria-expanded]';
  const primaryTargets=[controls,'a,button,[role=button],[role=link]',heading,'[role=group] > [id]'].join(',');
  const cardTitle='[data-component="headline" i],[data-slot=title],.card-title,.card__title,[itemprop=headline]';
  const cardCategory='.card-category,.card__category,[data-slot=category],[data-component="caption" i] > [class*="metapart" i]';
  const targets=primaryTargets+','+cardCategory;
  // Navigation and transient UI are never part of the article snapshot, even within <main>.
  const skip=[excluded,regions,controls].join(',');
  const strong=heading+',p,figcaption,dt,dd,blockquote,li,td,th,summary,[data-testid=tweetText]';
  const candidates=strong+',a,button,div,span,section,article,small,main';
  const nested='p,h1,h2,h3,h4,h5,h6,ul,ol,dl,table,blockquote,figcaption,figure,article,section,main,div,pre,details,summary,[role=heading],[data-testid=tweetText]';
  const fonts='"PingFang SC","Microsoft YaHei","Source Han Sans SC","Noto Sans SC",system-ui,sans-serif';
  const cache={local:new Map(),codex:new Map()};
  const modelCache=new Map();
  let config={localEngine:'chrome',model:'',display:'dual'};
  const labels=new Map(Object.entries({
    'learn more':'了解更多','read more':'阅读更多','model details':'模型详情','read announcement':'阅读公告',
    'view':'查看','system card':'系统卡','sign up':'注册','log in':'登录','get started':'开始使用',
    'home':'首页','news':'新闻','research':'研究','policy':'政策','commitments':'承诺','company':'公司',
    'overview':'概览','search':'搜索','open search':'打开搜索','menu':'菜单','open menu':'打开菜单',
    'close menu':'关闭菜单','toggle menu':'切换菜单','open navigation menu':'打开导航菜单',
    'about':'关于','about us':'关于我们','who we are':'公司简介','join us':'加入我们','our mission':'我们的使命',
    'products':'产品','models':'模型','solutions':'解决方案','customers':'客户','careers':'招聘','events':'活动',
    'leadership':'管理团队','programs':'项目','announcements':'公告','help and security':'帮助与安全','terms and policies':'条款与政策',
    'support':'支持','contact':'联系','contact us':'联系我们','contact sales':'联系销售','help':'帮助',
    'docs':'文档','documentation':'文档','pricing':'价格','resources':'资源','developers':'开发者',
    'blog':'博客','guides':'指南','features':'功能','examples':'示例','community':'社区','security':'安全',
    'small business':'小型企业','small businesses':'小型企业','enterprise':'企业','ai agents':'AI 智能体',
    'customer support':'客户支持','coding':'编程','code modernization':'代码现代化','legal':'法律',
    'privacy':'隐私','privacy policy':'隐私政策','terms':'条款','terms of use':'使用条款','terms of service':'服务条款',
    'settings':'设置','account':'账户','profile':'个人资料','notifications':'通知','sign in':'登录','sign out':'退出登录','log out':'退出登录',
    'more':'更多','more options':'更多选项','close':'关闭','open':'打开','next':'下一页','previous':'上一页',
    'next page':'下一页','previous page':'上一页','back':'返回','back to top':'返回顶部','expand':'展开','collapse':'收起',
    'show more':'显示更多','show less':'收起','view all':'查看全部','all':'全部','latest':'最新','popular':'热门',
    'filter':'筛选','filters':'筛选','sort':'排序','sort by':'排序方式','download':'下载','download app':'下载应用','share':'分享',
    'copy':'复制','edit':'编辑','cancel':'取消','save':'保存','delete':'删除','details':'详情','contents':'目录',
    'table of contents':'目录','faq':'常见问题','language':'语言','help center':'帮助中心','dashboard':'概览',
    'ホーム':'首页','ニュース':'新闻','メニュー':'菜单','検索':'搜索','ログイン':'登录','次へ':'下一页','前へ':'上一页'
  }));
  const isAnthropic=/^(?:www\.)?anthropic\.com$/i.test(location.hostname);
  if(isAnthropic)for(const [k,v] of Object.entries({
    'try claude':'体验 Claude','claude console':'Claude 控制台','console':'控制台','alignment':'对齐',
    'interpretability':'可解释性','engineering':'工程','science':'科学','institute':'研究院','the anthropic institute':'Anthropic 研究院',
    'economics':'经济学','frontier red team':'前沿红队','societal impacts':'社会影响','transparency':'透明度',
    'threat intelligence':'威胁情报','responsible scaling policy':'负责任的扩展政策','frontier safety roadmap':'前沿安全路线图',
    'beneficial deployments':'有益应用','claude’s constitution':'Claude 宪法','policy on the ai exponential':'AI 指数级发展政策',
    'inside anthropic':'走进 Anthropic','public benefit report':'公益报告','economic futures':'经济的未来',
    'anthropic home':'Anthropic 首页','pause artwork motion':'暂停动画','resume artwork motion':'继续播放动画'
  }))labels.set(k,v);
  const product=/^(?:Claude(?: (?:Code|AI|Corps|Cowork|Conjectures))?|(?:Claude )?(?:Fable|Mythos|Sonnet|Opus|Haiku))(?: \d+(?:\.\d+)*)?$/i;
  function releaseTitle(text){
    if(!isAnthropic||!/^Introducing /i.test(text))return;
    const names=text.slice(12).split(/ (?:and|&) /i);
    if(names.every(name=>product.test(name)))return '推出 '+names.join(' 和 ');
  }
  function keepBrand(text,zh){
    if(!isAnthropic||!/\bClaude\b/i.test(text))return zh;
    if(/\bClaude Sonnet\b/i.test(text))zh=zh.replace(/克劳德[ ·]*十四行诗/g,'Claude Sonnet');
    return zh.replace(/克劳德/g,'Claude');
  }
  const hint='点 Chrome 翻译图标，切回原文';
  const google=()=>document.documentElement.matches('.translated-ltr,.translated-rtl') ||
    (document.documentElement.lang.startsWith('zh')&&!!document.querySelector('font > font'));
  const frame=globalThis.requestAnimationFrame?.bind(globalThis)||((f)=>setTimeout(f,5));
  const yieldUI=()=>globalThis.scheduler?.yield?.()||new Promise(resolve=>setTimeout(resolve,0));
  const painted=new Map(), subscribers=new Set();
  let current,interfaceReader,activated=false,style='soft',toast,toastTimer,notifyTimer,lastBadge='';
  const fresh=()=>({mode:'off',busy:false,count:0,more:false,notice:'',error:'',local:0,refined:0});
  let state=fresh();
  function snapshot(){
    const blocked=google();
    return {...state,style,blocked,notice:blocked?hint:state.notice};
  }
  function announce(){
    clearTimeout(notifyTimer);notifyTimer=null;
    if(subscribers.size){
      const info=snapshot();
      for(const port of subscribers)try{port.postMessage(info)}catch{subscribers.delete(port)}
    }
    const badge=state.error?'!':state.busy?'…':state.count?'✓':'';
    const title='行间 · '+(state.error||state.notice||'双语阅读');
    if(lastBadge===badge+title)return;
    lastBadge=badge+title;
    try{chrome.runtime.sendMessage({type:'badge',text:badge,title}).catch(()=>{})}catch{}
  }
  function update(patch={},instant=false){
    Object.assign(state,patch,{count:painted.size});
    if(instant)announce();else if(!notifyTimer)notifyTimer=setTimeout(announce,80);
  }
  function source(t){
    if(t.length<2||t.length>15000||/^(?:https?:|www\.|\S+@\S+\.|[\d\s.,:/%+-]+$)/i.test(t)||
       /\b(?:sk-[A-Za-z0-9_-]{18,}|[A-Za-z0-9_-]{70,})\b/.test(t))return '';
    if((t.match(/[\u3041-\u3096\u30a1-\u30fa]/g)?.length||0)>=2)return 'ja';
    if(isAnthropic&&(product.test(t)||/^(?:Anthropic|Claude\.ai|Conjectures)$/i.test(t)))return '';
    if(!/[A-Za-z]{2}/.test(t))return '';
    const a=t.match(/[a-z]/gi)?.length||0,b=t.match(/[\u3400-\u9fff\uac00-\ud7af]/g)?.length||0;
    return a>4*b?'en':'';
  }
  const norm=t=>t.replace(/\s+/g,' ').trim();
  function original(el){
    if(el.childNodes.length===1&&el.firstChild.nodeType===3)return norm(el.firstChild.nodeValue);
    const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let t='',n;
    while((n=walk.nextNode())){
      const p=n.parentElement;
      if(p!==el&&(p.closest(skip)||!p.checkVisibility({visibilityProperty:true,opacityProperty:true})))continue;
      if(n.previousSibling?.localName==='br')t+=' ';
      t+=n.nodeValue;
    }
    return norm(t);
  }
  function read(el){
    if(!el.isConnected||el.closest(skip)||el.isContentEditable||!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))return;
    const rect=el.getBoundingClientRect();
    if(rect.width<4||rect.height<4||rect.right<=0)return;
    const text=original(el),lang=source(text);
    if(!lang)return;
    const title=!!el.closest(heading);
    const block=!el.matches('button,[role=button]')&&(title&&text.length>20||el.matches('p,li,blockquote,dd,figcaption,[data-testid=tweetText]')&&text.length>26||text.length>(lang==='ja'?24:74));
    const priority=rect.bottom<0?-rect.bottom:rect.top>window.innerHeight?rect.top-window.innerHeight:0;
    return {el,text,lang,block,title,priority};
  }
  function roots(){
    const main=[...document.querySelectorAll('main,[role="main"]')].filter(el=>el.getClientRects().length);
    return main.length?main:[document.body];
  }
  // Index structural units in short slices. Text and layout reads are deferred until intersection.
  async function scan(job,root,visit){
    if(!root?.isConnected||root.closest(skip))return;
    const list=root.querySelectorAll(candidates);
    let parent,since=Date.now();
    for(let i=-1;i<list.length;i++){
      if(i%48===0&&Date.now()-since>=6){await yieldUI();since=Date.now()}
      if(current!==job)return;
      const el=i===-1?root:list[i];
      if(parent?.contains(el))continue;
      if(!el.matches(candidates)||el.closest(skip)||el.isContentEditable)continue;
      if(!el.matches(strong+',a,button')&&![...el.childNodes].some(n=>n.nodeType===3&&/[A-Za-z\u3041-\u30fa]/.test(n.nodeValue)))continue;
      if(el.querySelector(nested)||!el.matches('p,blockquote,figcaption,[data-testid=tweetText]')&&el.querySelector(controls+','+regions))continue;
      if(el.matches(heading+',dt,dd')&&el.children.length===1&&el.firstElementChild.matches('a')&&![...el.childNodes].some(n=>n.nodeType===3&&n.nodeValue.trim()))continue;
      if(el.querySelector('.tab-translation-translated-content-wrapper,immersive-translate-target-wrapper'))continue;
      parent=el;visit(el);
    }
  }
  const set=(el,props)=>{for(const [key,val] of Object.entries(props))el.style.setProperty(key,val,'important')};
  // Compare cards only within a common row. Never resize or reposition the images.
  // All temporary styles live on our translations, so removing them restores the page.
  const cardRows=(()=>{
    const groups=new Map(),dirty=new Set();
    let scheduled=false;
    function invalidate(group){
      dirty.add(group);
      if(!scheduled){scheduled=true;frame(layout)}
    }
    const resize=globalThis.ResizeObserver&&new ResizeObserver(entries=>{
      for(const {target,contentRect} of entries){
        const group=groups.get(target);
        if(group&&group.width!==contentRect.width){
          group.width=contentRect.width;invalidate(group);
        }
      }
    });
    function track(el,record){
      if(record.block||record.outside||record.text.length>96)return;
      const head=el.closest('header,.card-meta,.card__meta,[data-slot=metadata]');
      const card=head?.parentElement;
      if(!card?.matches('article,li,[role=listitem],.card,[data-slot=card]'))return;
      const next=head.nextElementSibling;
      const media=next?.matches('img,picture')?next:next?.querySelector('img,picture');
      if(!media)return;
      const wrapper=card.parentElement;
      const parent=wrapper?.matches('li,[role=listitem]')?wrapper.parentElement:wrapper;
      if(!parent)return;
      let group=groups.get(parent);
      if(!group){
        group={parent,items:new Set()};
        groups.set(parent,group);resize?.observe(parent);
      }
      record.card={group,head,media};
      group.items.add(record);invalidate(group);
    }
    function remove(record){
      if(!record.card)return;
      const {group}=record.card;
      group.items.delete(record);
      if(!group.items.size){
        groups.delete(group.parent);resize?.unobserve(group.parent);dirty.delete(group);
      }else invalidate(group);
    }
    function layout(){
      scheduled=false;
      if(!dirty.size)return;
      const changed=[...dirty];dirty.clear();
      const rows=[];
      for(const group of changed)for(const r of group.items){
        if(r.stacked){
          set(r.host,{display:'inline','margin-inline-start':'.42em','padding-block-end':'0'});
          r.stacked=false;
        }
      }
      for(const group of changed){
        const lanes=[];
        for(const r of group.items){
          if(!r.host.isConnected||!r.card.media.isConnected)continue;
          const head=r.card.head.getBoundingClientRect(),image=r.card.media.getBoundingClientRect();
          if(!head.width||image.width<90||image.top<head.top)continue;
          let row=lanes.find(a=>Math.abs(a[0].y-head.top)<2);
          if(!row){row=[];lanes.push(row)}
          if(!row.some(a=>a.r.card.head===r.card.head))row.push({r,y:head.top,top:image.top});
        }
        for(const row of lanes){
          if(row.length<2||!row.some(a=>Math.abs(a.top-row[0].top)>1))continue;
          rows.push(row);
        }
      }
      for(const row of rows)for(const {r} of row){
        r.stacked=true;
        set(r.host,{display:'block','margin-inline-start':'0'});
      }
      // A long source or translation can still take an extra line in narrower columns.
      for(const row of rows)for(const a of row)a.top=a.r.card.media.getBoundingClientRect().top;
      for(const row of rows){
        const target=Math.max(...row.map(a=>a.top));
        for(const {r,top} of row)if(target-top>1&&target-top<100)set(r.host,{'padding-block-end':(target-top)+'px'});
      }
    }
    const refresh=()=>{for(const group of groups.values())invalidate(group)};
    addEventListener('resize',refresh);
    document.fonts?.addEventListener?.('loadingdone',refresh);
    return {track,remove,refresh,layout,invalidate};
  })();
  // Keep the reader's current paragraph in place when the layout above it changes.
  function preserve(write){
    if(!window.scrollY||!document.elementsFromPoint)return write();
    let anchor;
    for(const x of [.48,.28,.68]){
      anchor=document.elementsFromPoint(innerWidth*x,Math.min(innerHeight*.35,230)).find(el=>
        el.matches(strong+',a,article')&&!el.closest('nav,header,footer,[role=banner]')&&!el.matches(marker)&&!['fixed','sticky'].includes(getComputedStyle(el).position));
      if(anchor)break;
    }
    const y=anchor?.getBoundingClientRect().top;
    write();
    if(anchor?.isConnected){
      const delta=anchor.getBoundingClientRect().top-y;
      if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
    }
  }
  function typography(record){
    const {host,title,block,outside}=record,compact=style==='compact',plain=style==='native';
    const scale=plain?'1em':title?(compact?'.78em':'.87em'):(compact?'.88em':'.96em');
    set(host,{'font-size':plain?scale:'min(1em,max(13px,'+scale+'))',
      'line-height':block?(title?'1.35':compact?'1.48':'1.65'):'inherit',
      'letter-spacing':plain?'inherit':'normal','word-spacing':'normal',
      'margin-block-start':block?(compact?'.14em':title?'.32em':'.36em'):'0',
      'font-weight':title&&!plain?'500':'inherit',opacity:style==='soft'?'.76':'1'});
    if(outside){
      const size=Math.min(title?26:20,outside.size*(compact?.87:plain?1:.96));
      set(host,{'font-size':size+'px',color:outside.color,'max-width':outside.width,
        'margin-block-start':outside.gap?'0':'.32em',opacity:style==='soft'?'.86':'1'});
    }
    if(record.restoreText)set(host,{'font-size':record.textSize,'line-height':'1.55','margin-inline-start':'0','margin-block-start':'0'});
  }
  function displayText(el,r){
    r.restoreText?.();r.restoreText=null;
    typography(r);
    // Keep links, media, interactive markup and card controls intact.
    if(config.display!=='zh'||r.outside||!el.matches('p,h1,h2,h3,h4,h5,h6,blockquote,li,figcaption,dd,[data-testid=tweetText]')||
       el.closest('header,a,button')||el.children.length!==1||el.firstElementChild!==r.host)return;
    const had=el.hasAttribute('style');
    const prev=['font-size','line-height','letter-spacing'].map(k=>[k,el.style.getPropertyValue(k),el.style.getPropertyPriority(k)]);
    r.textSize=getComputedStyle(el).fontSize;
    set(el,{'font-size':'0px','line-height':'0px','letter-spacing':'0px'});
    r.restoreText=()=>{
      for(const [k,v,p] of prev)if(el.style.getPropertyValue(k)==='0px'){
        if(v)el.style.setProperty(k,v,p);else el.style.removeProperty(k);
      }
      if(!had&&!el.getAttribute('style'))el.removeAttribute('style');
    };
    typography(r);
  }
  function switchStyle(next){
    if(!['native','soft','compact'].includes(next)||next===style)return;
    style=next;
    preserve(()=>painted.forEach(typography));cardRows.refresh();update({},true);
  }
  function drop(el){
    const old=painted.get(el);if(!old)return;
    old.restoreText?.();cardRows.remove(old);old.host.remove();painted.delete(el);
    if(old.engine==='local')state.local--;else state.refined--;
  }
  function measure(part){
    const {el}=part,css=getComputedStyle(el);
    const layout=css.display;
    if(!part.block||!el.parentElement||el.matches('a,button'))return {layout};
    const clipped=parseInt(css.getPropertyValue?.('-webkit-line-clamp'))>0||
      (css.overflowY==='hidden'&&css.maxHeight!=='none');
    if(!clipped)return {layout};
    const parent=getComputedStyle(el.parentElement);
    if(parent.display.includes('grid')||parent.display.includes('flex')&&!parent.flexDirection.startsWith('column'))return {layout};
    return {layout,outside:{size:parseFloat(css.fontSize),color:css.color,
      width:part.title?'min(100%, '+css.width+')':'100%',gap:parseFloat(parent.rowGap)>0}};
  }
  function render(part,zh,engine,{layout,outside}){
    const {el,title}=part,prev=painted.get(el);
    if(prev&&prev.text===part.text&&engine==='local'&&prev.engine==='codex'&&current.mode==='codex')return;
    if(!zh||norm(zh).toLowerCase()===part.text.toLowerCase()){drop(el);return}
    const text=(releaseTitle(part.text)||keepBrand(part.text,zh)).replace(/([。！？；，]) +/g,'$1');
    if(prev&&prev.text===part.text&&prev.host.isConnected){
      prev.model=current.model;
      if(prev.engine!==engine){
        const n=engine==='local'?1:-1;
        state.local+=n;state.refined-=n;prev.engine=engine;
      }
      if(prev.body.textContent!==text){
        prev.body.textContent=text;
        if(prev.card)cardRows.invalidate(prev.card.group);
      }
      return;
    }
    drop(el);
    const flex=/flex|grid/.test(layout);
    const block=part.block&&(!flex||!!outside);
    const host=document.createElement('span');
    host.dataset.hangjianZh=block?'block':'inline';host.lang='zh-Hans';host.dir='ltr';host.translate=false;host.className='notranslate';
    const record={host,body:host,text:part.text,block,title,engine,outside,model:current.model};
    set(host,{all:'unset',display:block?'block':'inline','font-family':fonts,
      color:'inherit','font-weight':title&&style!=='native'?'500':'inherit','text-transform':'none',
      'text-decoration':'inherit','white-space':block?'normal':'inherit',
      'user-select':'text','overflow-wrap':'anywhere','word-break':'normal','max-width':'100%',
      'text-wrap-style':title?'balance':'pretty','min-width':'0','margin-inline-start':block?'0':'.42em'});
    typography(record);
    if(outside&&text.length>100&&!title&&!el.closest('a,button,[role=button]')){
      const body=record.body=document.createElement('span');
      const button=document.createElement('button');button.type='button';
      set(button,{all:'unset',cursor:'pointer',display:'inline-block','font-size':'.88em',
        'font-family':fonts,'text-decoration':'underline','text-underline-offset':'.2em',
        padding:'.25em .3em .25em 0','font-weight':'500'});
      let open=false;
      const expand=()=>{
        set(body,{all:'unset',display:open?'block':'-webkit-box','-webkit-box-orient':'vertical',
          '-webkit-line-clamp':open?'none':'3',overflow:open?'visible':'hidden'});
        button.textContent=open?'收起译文':'展开译文';
        button.setAttribute('aria-expanded',String(open));
      };
      button.addEventListener('click',e=>{e.stopPropagation();open=!open;preserve(expand)});
      button.addEventListener('focus',()=>set(button,{outline:'1px solid currentColor'}));
      button.addEventListener('blur',()=>set(button,{outline:'none'}));
      expand();host.append(body,button);
    }
    record.body.textContent=text;
    const last=el.lastElementChild;
    const icon=last&&el.matches('a,button')&&!last.textContent.trim()&&(last.matches('svg,img')||last.querySelector('svg,img'));
    if(outside)el.after(host);else if(icon)last.before(host);else el.append(host);
    cardRows.track(el,record);
    if(config.display==='zh')displayText(el,record);
    painted.set(el,record);if(engine==='local')state.local++;else state.refined++;
  }
  function flush(job){
    if(job!==current||!job.writes.size)return;
    const ready=[];
    for(const row of job.writes.values()){
      const {el,text}=row.part;
      if(el.isConnected&&!el.closest(skip)&&original(el)===text)ready.push({...row,layout:measure(row.part)});
    }
    job.writes.clear();
    if(ready.length)preserve(()=>{
      for(const r of ready)render(r.part,r.zh,r.engine,r.layout);
      cardRows.layout();
    });
    update();
  }
  function enqueue(job,part,zh,engine){
    if(current!==job)return;
    if(engine==='local'&&job.writes.get(part.el)?.engine==='codex')return;
    job.writes.set(part.el,{part,zh,engine});
    if(!job.nextFrame){
      job.nextFrame=true;
      frame(()=>{job.nextFrame=false;flush(job)});
    }
  }
  function clearToast(){clearTimeout(toastTimer);toast?.remove();toast=null}
  function tell(text,action){
    clearToast();
    const div=document.createElement('div');toast=div;
    div.dataset.hangjianToast='';div.translate=false;
    set(div,{all:'initial',position:'fixed',bottom:'24px',right:'18px','z-index':'2147483647',display:'block','max-width':'calc(100vw - 36px)'});
    const root=div.attachShadow({mode:'closed'});
    const box=document.createElement('div');
    box.style.cssText='display:flex;align-items:center;gap:14px;background:#133d36;color:white;box-shadow:0 4px 28px #0002;border-radius:14px;padding:14px 18px;font:14px/1.5 system-ui;max-width:340px';
    box.textContent='行间　'+text;
    const button=(label,fn)=>{
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;
      btn.style.cssText='cursor:pointer;white-space:nowrap;font:inherit;color:#e6ffd7;background:transparent;border:1px solid #fff5;border-radius:8px;padding:4px 8px';
      btn.addEventListener('click',ev=>{if(ev.isTrusted){clearToast();fn()}});
      box.append(btn);
    };
    if(action)button('启用本地翻译',action);
    button('关闭',()=>{if(action)stop()});
    root.append(box);document.body.append(div);
    if(!action)toastTimer=setTimeout(clearToast,5500);
  }
  function cancelJob(){
    clearToast();
    if(!current)return;
    const job=current;current=null;
    job.obs?.disconnect();job.io?.disconnect();clearTimeout(job.timer);
    job.controller.abort();
    for(const t of job.engines.values())t.then(tr=>tr.destroy(),()=>{});
  }
  function stop(){
    sequence++;
    cancelJob();
    preserve(()=>{
      interfaceReader?.stop();interfaceReader=null;
      for(const r of painted.values()){r.restoreText?.();cardRows.remove(r);r.host.remove()}
    });
    painted.clear();state=fresh();update({},true);
  }
  function problem(job,msg){
    if(current!==job)return;
    update({busy:false,error:msg,notice:''},true);
    if(!subscribers.size)tell(msg);
  }
  function save(map,key,val){if(map.size>=800)map.delete(map.keys().next().value);map.set(key,val)}
  function splitText(text){
    const out=[];
    while(text.length>3200){
      const k=Math.max(text.lastIndexOf('. ',3100),text.lastIndexOf(' ',3100));
      const n=k>1400?k+1:3100;
      out.push(text.slice(0,n));text=text.slice(n);
    }
    out.push(text);return out;
  }
  async function doCloud(job){
    const parts=[];
    for(const root of roots())await scan(job,root,el=>{
      const p=read(el);if(p)parts.push(p);
    });
    if(job!==current)return;
    if(!parts.length)return problem(job,'没有找到可精译的英文或日文正文');
    const memo=cache.codex,uniq=new Set(),groups=[];
    let batch=[],size=0;
    // Prioritize the visible area for multi-batch pages. Never send future DOM changes.
    parts.sort((a,b)=>a.priority-b.priority);
    for(const part of parts){
      part.keys=splitText(part.text);
      for(const k of part.keys){
        if(memo.has(k)||uniq.has(k))continue;
        uniq.add(k);
        if(batch.length===36||size+k.length>9800){groups.push(batch);batch=[];size=0}
        batch.push(k);size+=k.length;
      }
    }
    if(batch.length)groups.push(batch);
    const showReady=()=>{
      for(const p of parts){
        if(!p.done&&p.keys.every(k=>memo.has(k))){
          p.done=true;enqueue(job,p,p.keys.map(k=>memo.get(k)).join(''),'codex');
        }
      }
    };
    showReady();
    const limit=Math.min(3,groups.length);
    for(let i=0;i<limit;i++){
      if(job!==current)return;
      update({busy:true,notice:'Codex 精译中'+(limit>1?' · '+(i+1)+' / '+limit:'')},true);
      const result=await HJ.codex(groups[i],job.controller.signal);
      if(job!==current)return;
      result.forEach((v,j)=>save(memo,groups[i][j],v));showReady();
    }
    if(job!==current)return;
    flush(job);
    const more=groups.length>limit;
    update({busy:false,more,notice:more?'可继续精译后续段落':'Codex 精译完成'},true);
  }
  const language=lang=>lang==='ja'?'日文':'英文';
  async function engine(job,lang,clicked=false){
    if(job.engines.has(lang))return job.engines.get(lang);
    const init=(async()=>{
      const pair={sourceLanguage:lang,targetLanguage:'zh'};
      const a=await Translator.availability(pair);
      if(a==='unavailable'||job!==current)throw Error('unavailable');
      if(a!=='available')update({notice:'正在准备'+language(lang)+'语言包…'});
      return Translator.create({...pair,signal:job.controller.signal,monitor(m){
        m.addEventListener('downloadprogress',e=>{
          if(job===current&&e.loaded<1)update({notice:'下载'+language(lang)+'语言包 · '+Math.round(100*e.loaded)+'%'});
        });
      }});
    })();
    job.engines.set(lang,init);
    try{return await init}
    catch(e){
      if(job!==current)throw e;
      job.engines.delete(lang);job.blocked.add(lang);
      if(!clicked&&(/activation|gesture|interaction/i.test(e.message)||e.name==='NotAllowedError')){
        job.issue='请在网页右下角启用'+language(lang)+'翻译';
        tell('首次使用需下载'+language(lang)+'语言包',async()=>{
          if(current!==job)return;
          job.issue='';update({busy:true,error:'',notice:'准备语言包…'},true);
          try{
            await engine(job,lang,true);
            if(current!==job)return;
            job.blocked.delete(lang);
            for(const el of job.waiting.get(lang)||[])job.queue.set(el,0);
            job.waiting.delete(lang);pump(job);
          }catch{problem(job,'语言包不可用，请检查 Chrome 后重试')}
        });
      }else job.issue=language(lang)+'语言包不可用，可改用 Codex 精译';
      throw e;
    }
  }
  async function localPart(job,p){
    const {text,lang,el}=p;
    const title=releaseTitle(text);
    if(title)return title;
    const known=labels.get(text.toLowerCase());
    if(known&&(el.closest('a,button,dt,dd')||el.closest('header')&&el.querySelector('a')))return known;
    if(job.model){
      const key=job.model+'\n'+text;
      if(modelCache.has(key))return modelCache.get(key);
      const results=[];
      for(const s of splitText(text)){
        try{
          const r=await HJ.request('hj-model',{model:job.model,text:s},job.controller.signal);
          if(!r.translation)throw Error('本机模型没有返回译文');
          results.push(r.translation);
        }catch(e){job.issue=e.message;job.queue.clear();job.near.clear();throw e}
      }
      const val=results.join('');save(modelCache,key,val);return val;
    }
    if(cache.local.has(text))return cache.local.get(text);
    if(job.blocked.has(lang))throw Error('blocked');
    const tr=await engine(job,lang);
    if(job!==current)return;
    const results=[];
    for(const s of splitText(text)){
      results.push(await tr.translate(s,{signal:job.controller.signal}));
      if(job!==current)return;
    }
    const value=results.join('');
    save(cache.local,text,value);return value;
  }
  async function pump(job){
    if(job!==current||job.running)return;
    job.running=true;
    update({busy:true,notice:'正在翻译可见正文…'});
    // Only one outstanding call per local model. A scroll can reprioritize pending items.
    let since=Date.now();
    while(current===job&&job.queue.size){
      const el=job.near.values().next().value||job.queue.keys().next().value;
      job.queue.delete(el);job.near.delete(el);
      if(Date.now()-since>7){await yieldUI();since=Date.now();if(current!==job)return}
      const p=read(el);
      if(!p)continue;
      const old=painted.get(el);
      if(old?.host.isConnected&&old.engine==='local'&&old.model===job.model&&old.text===p.text)continue;
      try{
        const zh=await localPart(job,p);
        if(job!==current)return;
        enqueue(job,p,zh,'local');
      }catch{
        if(job!==current)return;
        if(job.blocked.has(p.lang)){
          if(!job.waiting.has(p.lang))job.waiting.set(p.lang,new Set());
          job.waiting.get(p.lang).add(el);
        }else job.errors++;
      }
    }
    job.running=false;
    if(current===job)frame(()=>{
      if(job!==current||job.running)return;
      flush(job);
      const issue=job.issue||(job.errors?'部分段落失败，点重试':'');
      update({busy:false,error:issue,notice:painted.size?(config.display==='zh'?'本地翻译 · 仅中文':'本地双语阅读'):'等待英文或日文正文'},true);
    });
  }
  async function doLocal(job){
    if(!job.model&&(!window.isSecureContext||!('Translator' in globalThis)))return problem(job,'本地翻译需要支持该功能的 HTTPS 网页');
    const monitored=new Set(),dirty=new Set();
    job.queue=new Map();job.near=new Set();job.blocked=new Set();job.waiting=new Map();
    job.io=new IntersectionObserver(entries=>{
      if(current!==job)return;
      for(const e of entries){
        const el=e.target;
        if(!monitored.has(el))continue;
        if(!e.isIntersecting){job.queue.delete(el);job.near.delete(el);continue}
        const r=e.boundingClientRect;
        const near=!r||r.top<window.innerHeight&&r.bottom>0;
        job.queue.set(el,near?0:1);if(near)job.near.add(el);
      }
      if(job.queue.size)pump(job);
    },{rootMargin:'550px 0px 1000px 0px'});
    const watch=el=>{
      if(monitored.has(el))return;
      monitored.add(el);job.io.observe(el);
    };
    function forget(el){
      monitored.delete(el);job.queue.delete(el);job.near.delete(el);job.io.unobserve(el);job.writes.delete(el);
      if(painted.has(el))drop(el);
    }
    function parentUnit(node){
      for(let el=node;el&&el!==document.body;el=el.parentElement)if(monitored.has(el))return el;
    }
    async function patch(){
      job.timer=null;if(current!==job)return;
      const todo=Array.from(dirty);dirty.clear();
      for(const node of todo){
        if(current!==job)return;
        if(!node.isConnected)continue;
        const el=parentUnit(node);
        if(el){
          const old=painted.get(el);
          if(old?.host.isConnected&&original(el)===old.text)continue;
          forget(el);await scan(job,el,watch);
        }else await scan(job,node,watch);
      }
      if(current===job)update();
    }
    const relevant=el=>!job.scopes.length||job.scopes.some(r=>r.contains(el));
    job.scopes=roots();
    job.obs=new MutationObserver(records=>{
      if(current!==job)return;
      for(const r of records){
        const t=r.target.nodeType===1?r.target:r.target.parentElement;
        if(!t||t.closest(skip))continue;
        if(r.type==='characterData'){
          if(relevant(t))dirty.add(parentUnit(t)||t);
          continue;
        }
        let changed=false,removed=false;
        for(const node of r.removedNodes){
          if(node.nodeType===1){
            if(node.matches(own))continue;
            if(monitored.has(node))forget(node);
            for(const child of node.querySelectorAll(candidates))if(monitored.has(child))forget(child);
          }
          if(node.nodeType!==8)removed=true;
        }
        if(job.scopes.some(root=>!root.isConnected))job.scopes=roots();
        if(!relevant(t)&&!job.scopes.some(root=>t.contains(root)))continue;
        for(const n of r.addedNodes){
          if(n.nodeType===1&&!n.matches(skip)){
            if(relevant(n))dirty.add(parentUnit(t)||n);
            else for(const root of job.scopes)if(n.contains(root))dirty.add(root);
            changed=true;
          }else if(n.nodeType===3&&n.nodeValue.trim())dirty.add(parentUnit(t)||t);
        }
        if(removed&&!changed&&monitored.has(t))dirty.add(t);
      }
      if(dirty.size&&!job.timer)job.timer=setTimeout(patch,110);
    });
    job.obs.observe(document.body,{subtree:true,childList:true,characterData:true});
    for(const root of job.scopes)await scan(job,root,watch);
    if(job===current&&!job.running)update({busy:false,notice:painted.size?(config.display==='zh'?'本地翻译 · 仅中文':'本地双语阅读'):monitored.size?'等待可见段落':'等待英文或日文正文'});
  }
  // Interface translations stay local, including when the article switches to Codex.
  // Keep the original text node and event target in place. Only add a sibling or a title.
  function watchControls(){
    const active=new Map(), engines=new Map(), visible=new Set(), watched=new WeakSet();
    const dirty=new Set(), queued=new Map(), controller=new AbortController();
    const {signal}=controller;
    let scheduled=false,running=false;
    const iconName=el=>el.getAttribute('aria-label')||el.getAttribute('title')||'';
    const twinHeading=el=>el.matches(heading)&&el.children.length===2&&
      el.firstElementChild.matches('div[aria-hidden=true]')&&
      el.lastElementChild.matches('.sr-only,.visually-hidden,[class*="screen-reader-text"]');
    const eligible=el=>el.matches(controls)||el.closest(regions)||twinHeading(el)||
      (el.matches('button,a,[role=button],[role=link]')&&labels.has(iconName(el).toLowerCase()));
    // Some sites paint a duplicate header over dark sections. Its visible controls are
    // removed from the accessibility tree. Only allow dictionary entries on this copy.
    function mirrorRoot(el){
      const hidden=el.closest('[aria-hidden=true]');
      if(!hidden)return null;
      const nav=el.closest('nav[aria-label],[role=navigation][aria-label]');
      return nav&&hidden.contains(nav)&&el.getAttribute('tabindex')==='-1'?hidden:false;
    }
    function label(el){
      const mirror=mirrorRoot(el);
      if(!el.isConnected||mirror===false||el.closest(protectedNodes)||el.isContentEditable||!eligible(el)||
        el.querySelector(primaryTargets+',input,textarea,select,form,[contenteditable]')||
        !el.checkVisibility({visibilityProperty:true})||!el.getClientRects().length)return;
      if(twinHeading(el)){
        // Match a single painted line against the screen-reader copy. Leave that copy intact.
        const line=el.firstElementChild;
        const last=line.firstElementChild?.firstChild||line.firstChild;
        const text=norm(el.lastElementChild.textContent),known=labels.get(text.toLowerCase());
        if(last?.nodeType===3&&norm(last.nodeValue)===text&&known&&line.getClientRects().length)
          return {el,text,last,known};
        return;
      }
      // A single link can wrap a category, date, thumbnail and headline. Translate
      // the headline separately and never concatenate the card's metadata with it.
      const headline=el.querySelector(cardTitle);
      const walker=document.createTreeWalker(headline||el,NodeFilter.SHOW_TEXT);
      let text='',node,last;
      while((node=walker.nextNode())){
        const p=node.parentElement;
        if(!node.nodeValue.trim()||p.closest('[aria-hidden=true]')!==mirror||
          p.closest(protectedNodes+',time,[role=status],[role=img],.badge,.material-icons'))continue;
        if(p!==el&&p.closest(cardCategory+',.card-meta,.card__meta,[data-slot=metadata]'))continue;
        if(p!==el&&!p.checkVisibility({visibilityProperty:true}))continue;
        if(/^\s*[\d+.,↗→↓▾›»‹«…|·]+\s*$/.test(node.nodeValue))continue;
        text+=node.nodeValue;last=node;
      }
      text=norm(text);
      if(!text){
        const old=active.get(el);
        text=norm(el.getAttribute('aria-label')||(old?.hint?old.originalTitle:el.getAttribute('title'))||'');
        // Never treat the accessible description of a picture or a user name as a caption.
        if(!labels.has(text.toLowerCase()))return;
      }else if(!el.matches(controls)&&!el.closest(regions))return;
      if(text.length>(headline?220:96)||/[\u3400-\u9fff]/.test(text)&&!/[\u3041-\u30fa]/.test(text))return;
      const known=labels.get(text.toLowerCase()),lang=source(text);
      if(!known&&(mirror||el.matches(cardCategory)||!lang))return;
      return {el,text,last,lang,known,headline:!!headline};
    }
    function releasePadding(item){
      if(!item.padding)return;
      const {el,padding}=item;
      if(el.style.getPropertyValue('padding-inline')===padding.applied){
        if(padding.value)el.style.setProperty('padding-inline',padding.value,padding.priority);
        else el.style.removeProperty('padding-inline');
        if(!padding.hadStyle&&el.getAttribute('style')==='')el.removeAttribute('style');
      }
      delete item.padding;
    }
    function undo(el){
      const item=active.get(el);
      if(!item)return;
      releasePadding(item);
      item.host?.remove();
      if(item.hint&&el.getAttribute('title')===item.hint){
        if(item.originalTitle===null)el.removeAttribute('title');
        else el.setAttribute('title',item.originalTitle);
      }
      active.delete(el);
    }
    function asHint(item){
      const {el,text,zh}=item;
      releasePadding(item);
      item.host?.remove();item.host=null;
      item.originalTitle=el.getAttribute('title');
      item.hint=(item.originalTitle||text)+' · '+zh;
      el.setAttribute('title',item.hint);
    }
    function draw(item){
      const {el,last,zh}=item;
      active.set(el,item);
      if(!last)return asHint(item);
      const host=item.host=document.createElement('span');
      host.dataset.hangjianZh='ui';host.translate=false;host.lang='zh-Hans';host.dir='ltr';
      host.className='notranslate';host.setAttribute('aria-hidden','true');
      host.textContent=zh;
      set(host,{all:'unset',display:'inline','font-family':fonts,'font-size':'clamp(11px,.88em,1em)',
        'letter-spacing':'normal','white-space':zh.length<=12?'nowrap':'normal','word-break':'normal',
        'text-transform':'none','line-height':'inherit','pointer-events':'none','user-select':'none',
        opacity:'.84','margin-inline-start':(4-item.gap)+'px'});
      if(item.headline)set(host,{display:'block','margin-inline-start':'0','margin-block-start':'.28em',
        'line-height':'1.45','white-space':'normal','overflow-wrap':'anywhere'});
      last.after(host);
    }
    function limits(item,boxes){
      const {el}=item,chain=[];
      const bar=item.bar=el.closest(panels)?null:el.closest(bars);
      for(let p=el;p;p=p.parentElement){
        if(!boxes.has(p))boxes.set(p,{
          width:Math.max(0,p.scrollWidth-p.clientWidth),
          height:Math.max(0,p.scrollHeight-p.clientHeight)
        });
        chain.push(p);
        if(!bar||p===bar||p.matches(panels))break;
      }
      return chain;
    }
    function clipped({host,chain},boxes){
      if(!host?.isConnected||!host.getClientRects().length)return false;
      // A fixed-height pill may already report overflow from its original padding.
      // Only fall back to a tooltip if our label introduced additional clipping.
      const left=chain.length>1?chain[0].getBoundingClientRect().left:undefined;
      return chain.some(p=>{
        const before=boxes.get(p);
        return p.clientWidth&&p.scrollWidth-p.clientWidth>before.width+2||
          p.clientHeight&&p.scrollHeight-p.clientHeight>before.height+3||
          // Right-aligned flex items may spill out on the left without increasing scrollWidth.
          left!==undefined&&p.clientWidth&&p.getBoundingClientRect().left>left+2;
      });
    }
    function tighten(item){
      const {el,host}=item;
      if(!host||!item.room)return;
      const value=el.style.getPropertyValue('padding-inline');
      const priority=el.style.getPropertyPriority('padding-inline'),hadStyle=el.hasAttribute('style');
      el.style.setProperty('padding-inline',item.room,'important');
      item.padding={value,priority,hadStyle,applied:el.style.getPropertyValue('padding-inline')};
      if(isAnthropic&&item.text.toLowerCase()==='try claude')host.textContent='体验';
    }
    function renderLabels(rows){
      const ready=[],boxes=new Map();
      for(const item of rows){
        if(!item.zh||item.zh.toLowerCase()===item.text.toLowerCase())continue;
        if(item.last){
          const css=getComputedStyle(item.last.parentElement);
          item.gap=css.display.includes('flex')?parseFloat(css.columnGap)||0:0;
          item.chain=limits(item,boxes);
          if(item.bar&&item.last.parentElement===item.el&&parseFloat(css.paddingInlineStart)>=12&&
            parseFloat(css.paddingInlineEnd)>=10&&css.whiteSpace==='nowrap'){
            item.room=item.el.querySelector('svg')?'8px 6px':'8px';
          }
        }
        ready.push(item);
      }
      if(!ready.length)return;
      for(const item of ready)draw(item);
      let overflow=ready.filter(item=>clipped(item,boxes));
      const crowded=new Set(overflow.map(item=>item.bar).filter(Boolean));
      if(crowded.size){
        for(const item of ready)if(crowded.has(item.bar))tighten(item);
        overflow=ready.filter(item=>clipped(item,boxes));
      }
      for(const item of overflow)asHint(item);
      for(const item of ready)delete item.chain;
    }
    async function translateRemaining(){
      if(running)return;
      running=true;
      while(!signal.aborted&&queued.size){
        const [el,p]=queued.entries().next().value;queued.delete(el);
        if(!visible.has(el)||!el.isConnected)continue;
        try{
          if(!engines.has(p.lang)){
            const pair={sourceLanguage:p.lang,targetLanguage:'zh'};
            // Never initiate a language pack download for a navigation label.
            const available=window.isSecureContext&&'Translator' in globalThis&&await Translator.availability(pair)==='available';
            if(signal.aborted)return;
            const engine=available?await Translator.create({...pair,signal}):null;
            if(signal.aborted){engine?.destroy();return}
            engines.set(p.lang,engine);
          }
          const tr=engines.get(p.lang);
          if(!tr)continue;
          if(!cache.local.has(p.text)){
            const zh=await tr.translate(p.text,{signal});
            if(signal.aborted)return;
            save(cache.local,p.text,zh);
          }
          request(el);
        }catch{if(signal.aborted)return}
      }
      running=false;
    }
    function flushLabels(){
      scheduled=false;
      if(signal.aborted)return;
      const rows=[];
      for(const el of dirty){
        queued.delete(el);
        if(!visible.has(el))continue;
        const p=label(el),prev=active.get(el);
        if(prev&&prev.text===p?.text&&prev.last===p.last&&(prev.hint||prev.host?.isConnected))continue;
        undo(el);
        if(!p)continue;
        p.zh=p.known||keepBrand(p.text,cache.local.get(p.text)||'');
        if(p.zh)rows.push(p);
        else if(!cache.local.has(p.text))queued.set(el,p);
      }
      dirty.clear();
      renderLabels(rows);
      if(queued.size)translateRemaining();
    }
    function request(el){
      if(!visible.has(el))return;
      dirty.add(el);
      if(!scheduled){scheduled=true;frame(flushLabels)}
    }
    const io=new IntersectionObserver(entries=>{
      if(signal.aborted)return;
      for(const {target:el,isIntersecting} of entries){
        if(!watched.has(el))continue;
        if(isIntersecting){visible.add(el);request(el)}
        else{visible.delete(el);queued.delete(el)}
      }
    },{rootMargin:'140px 0px'});
    function watch(el){
      if(watched.has(el)){request(el);return}
      if(!eligible(el)||el.closest(protectedNodes)||mirrorRoot(el)===false)return;
      watched.add(el);io.observe(el);
    }
    function discover(root){
      if(!root.isConnected||root.closest(protectedNodes))return;
      if(root.matches(targets))watch(root);
      for(const el of root.querySelectorAll(targets))watch(el);
    }
    function forget(el){
      if(!watched.has(el))return;
      io.unobserve(el);watched.delete(el);visible.delete(el);dirty.delete(el);queued.delete(el);undo(el);
    }
    const observer=new MutationObserver(records=>{
      if(signal.aborted)return;
      const roots=new Set();
      for(const r of records){
        const el=r.target.nodeType===1?r.target:r.target.parentElement;
        if(!el||el.closest(own))continue;
        if(r.type==='attributes'){
          if(!el.closest(protectedNodes))roots.add(el);
          continue;
        }
        let changed=r.type==='characterData';
        for(const n of r.removedNodes){
          if(n.nodeType===1){
            if(n.matches(own))continue;
            forget(n);for(const sub of n.querySelectorAll(targets))forget(sub);
          }
          changed=true;
        }
        for(const n of r.addedNodes){
          if(n.nodeType===1){
            if(n.matches(own))continue;
            roots.add(n);
          }
          changed=true;
        }
        if(changed){
          const parent=el.closest(targets);
          if(parent)watch(parent);
        }
      }
      for(const root of roots)discover(root);
    });
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['hidden','aria-hidden','aria-expanded','aria-label','open','inert','data-state','role']});
    discover(document.body);
    addEventListener('resize',()=>{
      for(const el of visible){if(active.get(el)?.last)undo(el);request(el)}
    },{signal});
    return {stop(){
      controller.abort();observer.disconnect();io.disconnect();
      for(const tr of engines.values())tr?.destroy();
      for(const el of active.keys())undo(el);
    }};
  }
  async function start(mode){
    const intent=++sequence;
    await prefs;
    if(intent!==sequence)return;
    if(google()){if(!subscribers.size)tell(hint);return}
    cancelJob();
    const model=mode==='local'&&config.localEngine==='ollama'?config.model:'';
    const job={mode,model,controller:new AbortController(),engines:new Map(),writes:new Map(),errors:0};
    current=job;state={...state,mode,busy:true,notice:'正在识别正文…',more:false,error:''};
    update({},true);
    try{
      interfaceReader??=watchControls();
      if(mode==='local')await doLocal(job);
      else await doCloud(job);
    }catch(e){problem(job,mode==='codex'?e.message:'无法读取正文，请刷新网页')}
  }
  let sequence=0;
  const prefs=chrome.storage.local.get(['quiet','readingStyle','hjConfig']).then(p=>{
    if(globalThis.HJ)config=HJ.normalize(p.hjConfig);
    switchStyle(p.readingStyle||(p.quiet?'soft':'native'));
  }).catch(()=>{});
  chrome.storage.onChanged?.addListener((changes,area)=>{
    if(area==='local'&&changes.readingStyle)switchStyle(changes.readingStyle.newValue);
    if(area==='local'&&changes.hjConfig&&globalThis.HJ){
      const old=config;config=HJ.normalize(changes.hjConfig.newValue);
      if(old.display!==config.display)preserve(()=>painted.forEach((r,el)=>displayText(el,r)));
      if(current?.mode==='local'&&(old.localEngine!==config.localEngine||config.localEngine==='ollama'&&old.model!==config.model))start('local');
    }
  });
  chrome.runtime.onConnect?.addListener(port=>{
    if(port.name!=='hj-status'||port.sender?.id!==chrome.runtime.id||port.sender.tab)return;
    subscribers.add(port);port.onDisconnect.addListener(()=>subscribers.delete(port));port.postMessage(snapshot());
  });
  chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
    if(sender.id!==chrome.runtime.id||sender.tab||!msg.hj)return;
    if(msg.hj!=='status')activated=true;
    if(msg.hj==='toggle'){if(current)stop();else start('local')}
    if(msg.hj==='stop')stop();
    if(msg.hj==='style')switchStyle(msg.value);
    if(msg.hj==='local'||msg.hj==='codex')start(msg.hj);
    respond(snapshot());
  });
  globalThis.__hangjianReader={auto:async()=>{await prefs;if(!activated&&!current)start('local')}};
  addEventListener('pagehide',()=>{if(current?.mode==='codex'&&state.busy)stop()});
})();
