// Per-video opt-in. Only audio from this media element, never microphone or tab capture.
const recognizer = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const mac = () => /Mac/.test(navigator.platform);
export function speechAvailable(v) {
  const Speech = recognizer();
  return !!(v.captureStream && (mac() || (Speech?.available && 'processLocally' in Speech.prototype)));
}

// Feed the system recognizer mono PCM at 16 kHz. This separate stream never
// redirects the player's sound. The processor publishes silence to its output.
function sendAudio(stream, port, active, signal) {
  const context = new AudioContext({ sampleRate: 16000 });
  const source = context.createMediaStreamSource(stream);
  const node = context.createScriptProcessor(4096, 1, 1);
  node.onaudioprocess = (e) => {
    if (!active()) return;
    const samples = e.inputBuffer.getChannelData(0);
    const pcm = Int16Array.from(samples, (x) => Math.round(Math.min(1, Math.max(-1, x)) * 32767));
    try {
      port.postMessage({ pcm: btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))) });
    } catch {}
  };
  signal.addEventListener(
    'abort',
    () => {
      node.onaudioprocess = null;
      source.disconnect();
      node.disconnect();
      context.close().catch(() => {});
    },
    { once: true },
  );
  source.connect(node);
  node.connect(context.destination);
  return context.resume();
}

function connectMac(lang, stream, { active, signal, line, fail }) {
  return new Promise((resolve) => {
    let port;
    try {
      port = chrome.runtime.connect({ name: 'hj-speech' });
    } catch {
      return resolve(false);
    }
    let connected = false,
      closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      port.disconnect();
      if (!connected) resolve(false);
    };
    const timeout = setTimeout(close, 4000);
    signal.addEventListener('abort', close, { once: true });
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      if (closed || !active()) return;
      close();
      if (connected) fail('本机听译已断开');
    });
    port.onMessage.addListener((msg) => {
      if (closed || !active()) return;
      if (msg.error) {
        close();
        if (connected) fail('系统听写不可用');
      } else if (msg.ready && !connected) {
        clearTimeout(timeout);
        connected = true;
        try {
          sendAudio(stream, port, active, signal).catch(() => fail('请点播放后重新开启听译'));
          resolve(true);
        } catch {
          fail('无法读取播放器音轨');
          resolve(false);
        }
      } else if (connected && msg.text) line(msg.text, msg.final);
    });
    port.postMessage({ lang });
  });
}

async function connectChrome(lang, audio, { active, signal, line, fail, report, ended }) {
  const Speech = recognizer();
  if (!Speech?.available || !('processLocally' in Speech.prototype))
    return fail('当前浏览器不支持本机识别');
  const options = { langs: [lang], processLocally: true };
  const state = await Speech.available(options);
  if (!active()) return;
  if (state === 'unavailable') return fail('这个语种暂无可用的离线识别组件');
  if (state !== 'available') {
    report('正在准备 Chrome 离线语音包…');
    if (!Speech.install || !(await Speech.install(options))) return fail('语音包未就绪，请检查网络后重试');
  }
  if (!active()) return;
  const rec = new Speech();
  rec.lang = lang;
  rec.processLocally = true;
  rec.interimResults = true;
  rec.continuous = true;
  rec.onresult = (e) => {
    const result = e.results[e.results.length - 1];
    if (active() && result?.[0]) line(result[0].transcript, result.isFinal);
  };
  rec.onerror = (e) => {
    if (active() && e.error !== 'no-speech') fail('本机无法识别这条音轨，请尝试 CC 字幕');
  };
  rec.onend = () => {
    if (active()) ended();
  };
  signal.addEventListener('abort', () => rec.abort(), { once: true });
  if (!rec.processLocally || audio.kind !== 'audio' || audio.readyState !== 'live')
    return fail('当前音轨不可用');
  rec.start(audio);
}

export function listenToVideo(s, lang, { live, report, onLine }) {
  const v = s.v,
    signal = s.ctrl.signal;
  let turn,
    restart,
    attempts = 0,
    failed = false;
  const stop = () => {
    clearTimeout(restart);
    turn?.abort();
    turn = null;
  };
  const fail = (msg) => {
    if (!live(s) || failed) return;
    failed = true;
    stop();
    report(msg, true);
  };
  const begin = async () => {
    if (!live(s) || turn || failed || v.seeking || v.ended) return;
    if (v.paused || v.readyState < 2) {
      report('播放视频后开始本机听译');
      return;
    }
    turn = new AbortController();
    const run = turn.signal;
    const active = () => !run.aborted && live(s);
    let waiting,
      flush,
      clear,
      since = 0;
    try {
      const stream = v.captureStream();
      run.addEventListener(
        'abort',
        () => {
          clearTimeout(waiting);
          clearTimeout(flush);
          clearTimeout(clear);
          stream.getTracks().forEach((t) => t.stop());
        },
        { once: true },
      );
      const audio = stream.getAudioTracks().find((t) => t.readyState === 'live');
      for (const track of stream.getTracks()) if (track !== audio) track.stop();
      if (!audio) return fail('无法读取这条视频的音轨，请尝试 CC 字幕');
      function line(value, final) {
        if (!active()) return;
        const text = value
          .trim()
          .split(/(?<=[。！？.!?])\s+(?=\S)|(?<=[。！？])(?=\S)/u)
          .at(-1)
          .split(/\s+/)
          .slice(-16)
          .join(' ')
          .slice(-110);
        if (!text) return;
        clearTimeout(waiting);
        clearTimeout(flush);
        clearTimeout(clear);
        attempts = 0;
        if (!since) since = Date.now();
        const show = () => {
          since = 0;
          if (!active()) return;
          onLine(text);
          clear = setTimeout(() => {
            if (active()) onLine('');
          }, 4500);
        };
        if (final) show();
        else
          flush = setTimeout(
            show,
            Math.min(/^[a-z'-]+$/i.test(text) ? 950 : 490, Math.max(0, since + 1650 - Date.now())),
          );
      }
      const ended = () => {
        stop();
        if (++attempts > 2) return fail('未识别到语音，请确认视频有对白');
        restart = setTimeout(begin, 450);
      };
      const callbacks = {
        signal: run,
        active,
        line,
        fail: (msg) => {
          if (active()) fail(msg);
        },
        report,
        ended,
      };
      const system = mac() && (await connectMac(lang, stream, callbacks));
      if (!active()) return;
      if (!system) await connectChrome(lang, audio, callbacks);
      if (!active()) return;
      report((system ? 'Mac' : 'Chrome') + ' 本机听译 · ' + (lang === 'ja-JP' ? '日语' : '英语'));
      waiting = setTimeout(() => {
        if (active()) report('尚未识别到对白，请检查视频音轨或切换语言');
      }, 12000);
    } catch {
      if (active()) fail('当前视频或浏览器限制本机听译，请尝试 CC 字幕');
    }
  };
  signal.addEventListener('abort', stop, { once: true });
  v.addEventListener('pause', stop, { signal });
  v.addEventListener('seeking', stop, { signal });
  v.addEventListener('seeked', begin, { signal });
  v.addEventListener('playing', begin, { signal });
  begin();
}
