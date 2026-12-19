(() => {
  'use strict';
  if(HJ.subtitles)return;
  const language=s=>/[\u3040-\u30ff]/.test(s)?'ja':/[a-z]{2}/i.test(s)&&!/\p{Script=Han}/u.test(s)?'en':'';
  // Scheduling is independent of the player and of how a site exposes its tracks.
  HJ.subtitles=({live,at})=>{
    function remember(map,key,result){
      if(!result||typeof result!=='string')return;
      if(map.size>=800)map.delete(map.keys().next().value);
      map.set(key,result.trim());
    }
    function warn(s,msg){
      if(!live(s)||s.warning===msg)return;
      s.warning=msg;s.view.notice(msg);
    }
    async function quick(s,text,preview=false){
      if(!text||s.fast.has(text)||s.refined.has(text)||!language(text))return;
      const lang=language(text);
      if(s.disabled.has(lang))return;
      if(s.busy){if(!preview)s.next=text;return}
      s.busy=true;
      try{
        if(!isSecureContext||!('Translator' in globalThis))throw Error('Chrome 本地翻译不可用');
        let tr=s.models.get(lang);
        if(!tr){
          const pair={sourceLanguage:lang,targetLanguage:'zh'};
          const ability=await Translator.availability(pair);
          if(!live(s))return;
          if(ability==='unavailable')throw Error('Chrome 本地翻译不可用');
          if(ability!=='available')s.view.notice('正在准备 Chrome 语言包…');
          tr=await Translator.create({...pair,signal:s.ctrl.signal});
          if(!live(s)){tr.destroy();return}
          s.models.set(lang,tr);
        }
        const value=await tr.translate(text,{signal:s.ctrl.signal});
        if(!live(s))return;
        remember(s.fast,text,value);
        if(s.current===text)s.view.paint();
      }catch(e){
        if(!live(s))return;
        if(!s.models.has(lang))s.disabled.add(lang);
        warn(s,/activation|gesture|interaction/i.test(e.message)||e.name==='NotAllowedError'?'请在行间设置里下载语言包':'Chrome 本地翻译暂不可用，等待时保留原字幕');
      }finally{
        s.busy=false;
        if(live(s)&&s.next){const next=s.next;s.next=null;if(next===s.current)quick(s,next)}
        else if(s.fast.has(text))prepareNext(s);
      }
    }
    function prepareNext(s){
      if(!live(s)||s.busy||s.ad||!s.current||s.v.seeking||!s.rows.length)return;
      const time=s.v.currentTime,start=at(s.rows,time)+1;
      for(let i=start;i<Math.min(start+3,s.rows.length);i++){
        const next=s.rows[i],text=next.text;
        if(next.at-time>10)break;
        if(text===s.current||s.fast.has(text)||s.refined.has(text)||!language(text)||s.disabled.has(language(text)))continue;
        quick(s,text,true);break;
      }
    }
    // One refinement at a time. Favor the playhead and a short lookahead over stale requests.
    async function refine(s){
      if(!live(s)||!s.current||!language(s.current)||s.running||s.engine==='chrome'||s.failed||s.v.seeking||s.v.ended||s.ad)return;
      const cloud=s.engine==='hybrid',now=Date.now(),time=s.v.currentTime;
      if(now<s.retryAt||s.v.paused&&s.startedBatch&&s.refined.has(s.current))return;
      const texts=[],add=text=>{
        if(text&&language(text)&&!s.refined.has(text)&&!texts.includes(text)&&text.length<=600&&texts.length<(cloud?24:1)&&
          texts.join('').length+text.length<=6100)texts.push(text);
      };
      add(s.current);
      if(s.rows.length&&s.found){
        let i=Math.max(0,at(s.rows,time));
        for(;i<s.rows.length&&s.rows[i].at<time+(cloud?65:9)&&texts.length<24;i++){
          if(s.rows[i].at>=time)add(s.rows[i].text);
        }
      }
      if(cloud&&!s.rows.length){texts.length=0;for(const t of s.recent.slice(-12))add(t);add(s.current)}
      if(!texts.length||(!s.current&&!s.rows.length))return;
      if(cloud&&s.batches>=12){
        s.failed=true;warn(s,'本轮精译已完成 12 批，继续本地翻译。重新点「译」可再开启。');return;
      }
      if(cloud&&s.batches&&s.rows.length&&(!s.current||s.refined.has(s.current))&&texts.length<5)return;
      s.running=true;s.startedBatch=true;
      const seq=s.seq, controller=s.batch=new AbortController();
      try{
        if(cloud){
          s.batches++;
          const translations=await HJ.codex(texts,controller.signal,true);
          if(!live(s)||seq!==s.seq)return;
          texts.forEach((t,i)=>remember(s.refined,t,translations[i]));
        }else{
          const res=await HJ.request('hj-model',{model:s.model,text:texts[0]},controller.signal);
          if(!live(s)||seq!==s.seq)return;
          if(!res.translation)throw Error('本机模型没有返回译文');
          remember(s.refined,texts[0],res.translation);
        }
        if(seq===s.seq)s.view.paint();
      }catch(e){
        if(live(s)&&!controller.signal.aborted){s.failed=true;warn(s,(cloud?'Codex 精译暂停':'Ollama 未连接')+(s.disabled.size?'，保留原字幕':'，继续用 Chrome 本地翻译'))}
      }finally{
        s.running=false;s.batch=null;s.retryAt=controller.signal.aborted?0:Date.now()+(cloud?(s.rows.length?2000:10000):120);
      }
    }
    return {language,quick,prepareNext,refine,warn};
  };
})();
