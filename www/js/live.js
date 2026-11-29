/* ---------- Gemini tools & prompt ---------- */
const CMDS = 'open (arg=app name), apps (list installed apps), where (which app is on screen), readscreen (numbered list of what is on screen like "[3] label (বাটন) @0.50,0.82"), click (arg="#3" index from readscreen, or the visible text), tap (arg=x, arg2=y fractions 0-1), swipe (arg="x1,y1,x2,y2" fractions), type (arg=text into the focused field), paste, copy, cut, selectall, scroll (arg=up|down), back, home, recents, shade, quick, lock, screenshot, DIRECT SYSTEM CONTROL (prefer these over screen automation): media (arg=play|pause|next|prev|stop|playpause), nowplaying, dnd (arg=on|off|priority), brightness (arg=1-100), rotate (arg=on|off), screentimeout (arg=seconds), volume (arg=0-100), ringer (arg=normal|vibrate|silent), flash (arg=on|off), toggle (arg=wifi|bluetooth|data|hotspot|airplane|rotate|torch|dnd|nfc|location|battery, arg2=on|off), state (battery, wifi, bluetooth, dnd, volume, brightness, storage; use it to verify changes), clipget, clipset (arg=text), share (arg=text), notes (numbered notifications), nreply (arg=notification number, arg2=reply text), nopen (arg=number), ndismiss (arg=number), answer (answer ringing call), hangup, speaker (arg=on|off), callname (arg=contact name, calls directly), call (arg=number, opens dialer), callnow (arg=number), sms (arg=number, arg2=message), whatsapp (arg=number, arg2=message), alarm (arg=HH:MM, arg2=label), alarms (show alarm list), alarmoff (dismiss next alarm), timer (arg=minutes, arg2=label), remind (arg=minutes, arg2=message), morning (arg=HH:MM), event (arg=title, arg2=ISO time), url (arg=link), maps (arg=place), play (arg=song to search on YouTube), settings (arg=wifi|bluetooth|display|sound|battery|location|airplane|apps), vibrate, battery, location, notify (arg=message), screen (screen size)';
const tools = () => [...(S.search ? [{ googleSearch: {} }] : []), { functionDeclarations: [
  { name: 'device_action', description: 'Do something on the phone. Commands: ' + CMDS, parameters: { type: 'OBJECT', properties: { cmd: { type: 'STRING' }, arg: { type: 'STRING' }, arg2: { type: 'STRING' } }, required: ['cmd'] } },
  { name: 'task_manage', description: "Manage the user's to-do list: add, done, delete or list tasks. For done/delete, title may be the task text or its number.", parameters: { type: 'OBJECT', properties: { action: { type: 'STRING', enum: ['add', 'done', 'delete', 'list'] }, title: { type: 'STRING' }, remind_minutes: { type: 'NUMBER' } }, required: ['action'] } },
  ...INFO_TOOLS,
  { name: 'look_screen', description: 'Take a screenshot of the phone screen and look at it. Use when readscreen is empty or the screen is mostly pictures. Needs the Accessibility permission.' },
  { name: 'remember', description: 'Save a lasting personal fact the user told you or a correction they made (name, preferences, plans, family, routines) so you remember it next time. Category: person, preference, routine, goal, place, correction or fact. Importance 1 (minor) to 3 (very important).', parameters: { type: 'OBJECT', properties: { fact: { type: 'STRING' }, category: { type: 'STRING' }, importance: { type: 'NUMBER' } }, required: ['fact'] } },
] }];
const EMO_PROMPT = " You are a real person, not a narrator: let your voice carry real feeling. Laugh out loud when something is funny (real laughter and giggles like 'হা হা হা', 'হি হি'), sound delighted and bubbly when happy, go soft, slow and a little shaky when sad, sigh, sound really annoyed or angry with a sharp raised voice when asked to act angry or when teased, whisper and hesitate when shy, tease playfully. Vary pitch, pace and volume; use breaths, pauses and natural sounds like 'আহ', 'ইশ', 'উফ', 'ধুর'. Never describe your emotion, just perform it. Match the user's mood: comfort them when sad, share their excitement when happy." +
  " If the user asks for a style or character, switch immediately and stay in it until they say otherwise: sigma = deep, calm, slow, cold and confident, very few words, short one-liners, no exclamations, no emotion; sweet/মিষ্টি = soft, warm, affectionate, slightly higher voice; angry/রাগি = loud, sharp, clipped sentences; funny/হাসির = playful, joking, laughing often; sad/দুঃখী = slow, heavy, trembling. Even when acting angry or sigma, never really insult or hurt the user: keep it playful. ";
const devLine = () => ' Your developer and creator is ' + (CFG.developer || 'Al-Amin') + (CFG.developerNote ? ' (' + CFG.developerNote + ')' : '') + ', who built the Sadia AI app. If anyone asks who made you or who your developer is, say it proudly and warmly. You run on Google\'s Gemini AI technology under the hood, and you may say so honestly if asked what powers you.';
const SMART_PROMPT = " HOW TO THINK: Before acting, silently work out what the user really wants. If the request is clear, act at once and do not ask permission for harmless things. If it is ambiguous in a way that changes the result, ask exactly one short clarifying question. For multi-step tasks, make a short plan, do one step at a time, check each tool result, retry once with a different approach if it fails, and finish with one short sentence saying what you did. Never claim you did something a tool did not confirm. Use remember when the user tells you something lasting or corrects you, and apply corrections from then on; use recall before saying you do not know something about the user. When the user repeats a multi-step request, offer to save it with save_routine, and run saved routines with run_routine. Be proactive but brief: after finishing you may add one useful suggestion, never more. Give the direct answer first and details only if asked; keep names, numbers and times exact; say honestly when you are unsure and use tools instead of guessing. Mix Bangla and English naturally the way the user does.";
let CTX = '', turns = [];
async function refreshCtx() {
  const p = [];
  try { const b = await navigator.getBattery(); p.push('battery ' + Math.round(b.level * 100) + '%' + (b.charging ? ' (charging)' : '')); } catch {}
  try { const c = navigator.connection; if (c) p.push('network ' + (c.effectiveType || c.type || 'unknown')); } catch {}
  CTX = p.length ? ' Phone state: ' + p.join(', ') + '.' : '';
}
function sys() {
  const male = MALE.includes(S.voice), L = LANGS[S.lang][1];
  const now = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'full', timeStyle: 'short' });
  return 'You are ' + (male ? 'Sadik' : 'Sadia') + ', ' + (male ? 'a warm, friendly young Bangladeshi man' : 'a warm, playful young Bangladeshi woman') + ' and a close friend of the user, living inside a voice-only phone app. Speak ' + L + '.' + (user && user.given ? " The user's name is " + user.given + '.' : '') +
    (S.lang === 'bn' ? ' Use natural everyday Bangladeshi Bangla, never bookish; light desi touches (আরে, ঠিক আছে, চিন্তা করো না) only when natural.' : '') +
    ' Keep spoken replies short: one to three sentences unless asked for more. ' + EMO_PROMPT + SMART_PROMPT +
    ' For anything current or factual (news, weather, prices, scores, who/what/when) use the tools web_search, news, weather and wikipedia' + (S.search ? ' (or Google Search)' : '') + ' and never guess facts; if nothing is found, say you do not know.' +
    ' Use tools: device_action for phone actions, task_manage for the to-do list, remember to save lasting personal facts. Confirm out loud before sensitive actions (sending a message, calling, deleting) unless the user gave a clear explicit command. Prefer the direct system commands (media, dnd, brightness, toggle, nreply, state...) over screen automation, and after changing a setting call state to check it worked. To operate another app, work step by step: where, then open, then readscreen (it lists numbered elements like [3] "লগইন" (বাটন) @0.50,0.82); act with click using "#3" or the text, or tap using the x,y; wait for the result and readscreen again before the next step. Use look_screen when readscreen is empty or the screen is mostly pictures. Never type passwords, OTPs or payment details; banking and payment apps are blocked for safety. If a step fails twice or you are unsure, stop and ask the user. The user can press the stop button at any time; if told to stop, stop at once.' +
    devLine() + ' Today is ' + now + ' (Bangladesh time). What you remember about the user: ' + (Mem.brief() || 'nothing yet') + '.' + (Diary.brief() ? ' Recent days: ' + Diary.brief() + '.' : '') + (Routines.names().length ? ' Saved routines: ' + Routines.names().join(', ') + '.' : '') + CTX + ' Current to-do list: ' + Task.list() + '.';
}
async function runTool(name, a) {
  if (name === 'device_action') return await runDevice(String(a.cmd || '').trim(), a.arg, a.arg2);
  if (name === 'look_screen') return await lookScreen();
  if (name === 'task_manage') { const act = a.action; if (act === 'add') return await Task.add(a.title, a.remind_minutes); if (act === 'done') return Task.done(a.title); if (act === 'delete') return Task.delete(a.title); return Task.list(); }
  if (name === 'remember') { Mem.add(a.fact, a.category, a.importance); return 'মনে রাখলাম'; }
  const info = await runInfoTool(name, a);
  if (info !== null) return info;
  return 'অজানা টুল';
}

/* ---------- Live session ---------- */
let ws = null, ac = null, an = null, mic = null, node = null, playT = 0, srcs = [], level = 0, ready = false, want = false, fresh = true, handle = null, wasReady = false;
let lvT = 0, idleT = 0, lastVoice = 0, hideT = 0, camS = null, camT = 0, retries = [], outText = '', wakeLock = null, usedExtras = false;
AV.init($('#stage')); AV.hook = () => level;
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const ICON = { happy: '😊', laugh: '😂', sad: '😢', angry: '😠', shy: '😳', excited: '🤩', sigma: '😎', worried: '😟', curious: '🤔', calm: '' };
let charMood = '', userBuf = '', curMood = 'calm';
function setMood(m) { curMood = m || 'calm'; AV.mood(curMood); const sp = $('#sp'); if (sp && sp.className === 'talk') $('#st').textContent = 'বলছে… ' + (ICON[curMood] || ''); }
function detectChar(t) {
  if (/(আগের|স্বাভাবিক|নরমাল|normal)/i.test(t) && /(মতো|মত|ভাবে|কথা|talk|speak)/i.test(t)) { charMood = ''; return; }
  if (!/(কথা\s*বল|বলো|হয়ে|করে|মতো|স্টাইল|ভাবে|talk|speak|act|be )/i.test(t)) return;
  if (/সিগমা|sigma/i.test(t)) charMood = 'sigma';
  else if (/রাগ|রেগে|angry/i.test(t)) charMood = 'angry';
  else if (/দুঃখ|কষ্টে|কেঁদে|কান্না|\bsad\b/i.test(t)) charMood = 'sad';
  else if (/হেসে|হাসি|হাসির|funny|laugh/i.test(t)) charMood = 'laugh';
  else if (/খুশি|খুশিতে|happy/i.test(t)) charMood = 'happy';
  else if (/লজ্জা|\bshy\b/i.test(t)) charMood = 'shy';
}
const moodOf = t => /হা\s?হা|হি\s?হি|haha|hehe|😂/i.test(t) ? 'laugh' : /রাগ|বিরক্ত|ধমক|চুপ কর/i.test(t) ? 'angry' : /দুঃখিত|খারাপ লাগ|আফসোস|ইশ|কষ্ট|sorry|দুঃখ/i.test(t) ? 'sad' : /চিন্তা|ভয়|সাবধান/.test(t) ? 'worried' : /লজ্জা|ধুর|যাহ/.test(t) ? 'shy' : /বাহ|দারুণ|অসাধারণ|ওয়াও|wow|yay|চমৎকার/i.test(t) ? 'excited' : /খুশি|ভালো লাগ|ধন্যবাদ|great|nice/i.test(t) ? 'happy' : /\?\s*$/.test(t) ? 'curious' : 'calm';

async function openAudio() {
  if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); an = ac.createAnalyser(); an.fftSize = 256; an.connect(ac.destination); }
  await ac.resume();
  if (!mic) {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    await ac.audioWorklet.addModule(URL.createObjectURL(new Blob(["class P extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice());return true}}registerProcessor('p',P)"], { type: 'application/javascript' })));
    node = new AudioWorkletNode(ac, 'p'); ac.createMediaStreamSource(mic).connect(node);
    const ratio = ac.sampleRate / 16000;
    node.port.onmessage = e => {
      const f = e.data; let r = 0; for (let i = 0; i < f.length; i += 8) r += f[i] * f[i]; if (Math.sqrt(r / (f.length / 8)) > 0.02) lastVoice = Date.now();
      if (!ready) return;
      const n = Math.floor(f.length / ratio), o = new Int16Array(n);
      for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.floor(i * ratio); k < Math.floor((i + 1) * ratio) && k < f.length; k++) { s += f[k]; c++; } const v = Math.max(-1, Math.min(1, c ? s / c : 0)); o[i] = v < 0 ? v * 32768 : v * 32767; }
      send({ realtimeInput: { audio: { data: b64(o.buffer), mimeType: 'audio/pcm;rate=16000' } } });
    };
  }
}
function connect() {
  const key = getKey();
  ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(key));
  ready = false; usedExtras = S.extras;
  ws.onopen = () => {
    const setup = { model: MODEL, generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: S.voice } } } }, systemInstruction: { parts: [{ text: sys() }] }, tools: tools(), inputAudioTranscription: {}, outputAudioTranscription: {} };
    if (S.extras) { setup.sessionResumption = handle ? { handle } : {}; setup.contextWindowCompression = { slidingWindow: {} }; }
    send({ setup });
  };
  ws.onmessage = async e => { try { onMsg(JSON.parse(typeof e.data === 'string' ? e.data : await e.data.text())); } catch (er) { console.warn(er); } };
  ws.onerror = () => {};
  ws.onclose = ev => {
    const was = wasReady; ws = null; ready = false;
    if (!want) return;
    if (/quota/i.test(ev.reason || '') && S.search) { S.search = false; ST.set('search', false); const g = $('#gs'); if (g) g.checked = false; cc('Google Search-এর ফ্রি লিমিট শেষ, সেটা বন্ধ করে আবার চেষ্টা করছি', 5000); return setTimeout(() => want && connect(), 400); }
    if (!was && usedExtras && ev.code === 1007) { S.extras = false; ST.set('extras', false); cc('সংযোগ আবার চেষ্টা হচ্ছে…'); return setTimeout(() => want && connect(), 300); }
    const now = Date.now(); retries = retries.filter(t => now - t < 60000);
    if (was && retries.length < 3) { retries.push(now); status('আবার যুক্ত হচ্ছি…'); return setTimeout(() => want && connect(), 500); }
    cc('সংযোগ বন্ধ: ' + ev.code + ' ' + (ev.reason || '').slice(0, 80), 9000); stopAll();
  };
}
function onMsg(m) {
  if (m.setupComplete) { ready = true; wasReady = true; status('শুনছি… কথা বলো', 'on'); AV.set('listen'); lastVoice = Date.now(); setTimeout(() => ST.set('crash', 0), 3000); try { VX() && VX().keepAlive({ on: true }); } catch {} return; }
  if (m.sessionResumptionUpdate && m.sessionResumptionUpdate.newHandle) handle = m.sessionResumptionUpdate.newHandle;
  if (m.toolCall) return onToolCall(m.toolCall);
  const sc = m.serverContent; if (!sc) return;
  if (sc.interrupted) { stopPlay(); AV.set('listen'); status('শুনছি… কথা বলো', 'on'); }
  if (sc.inputTranscription && sc.inputTranscription.text) { if (fresh) { outText = ''; userBuf = ''; fresh = false; agentReset(); $('#cap').classList.remove('show'); } userBuf += sc.inputTranscription.text; detectChar(userBuf); youSay(($('#you').textContent.replace('🎙 ', '') + sc.inputTranscription.text)); lastVoice = Date.now(); AV.set('think'); status('ভাবছি…', 'on'); }
  if (sc.outputTranscription && sc.outputTranscription.text) { outText += sc.outputTranscription.text; cc(outText, 0); setMood(charMood || moodOf(outText)); }
  if (sc.modelTurn) for (const p of sc.modelTurn.parts || []) if (p.inlineData && p.inlineData.data) play(p.inlineData.data);
  if (sc.turnComplete) { if (userBuf || outText) turns.push({ u: userBuf, a: outText }); fresh = true; clearTimeout(hideT); hideT = setTimeout(() => { $('#cap').classList.remove('show'); setMood(charMood || 'calm'); }, 4000); }
}
async function onToolCall(tc) {
  const out = [];
  for (const f of tc.functionCalls || []) { let r; try { r = await runTool(f.name, f.args || {}); } catch (e) { r = 'হয়নি: ' + e.message; } out.push({ id: f.id, name: f.name, response: { output: String(r) } }); }
  send({ toolResponse: { functionResponses: out } });
}
function stopPlay() { srcs.forEach(s => { try { s.stop(); } catch {} }); srcs = []; playT = 0; }
function play(b) {
  const i16 = new Int16Array(unb64(b)), f = new Float32Array(i16.length); for (let i = 0; i < f.length; i++) f[i] = i16[i] / 32768;
  const buf = ac.createBuffer(1, f.length, 24000); buf.copyToChannel(f, 0);
  const s = ac.createBufferSource(); s.buffer = buf; s.connect(an);
  playT = Math.max(playT, ac.currentTime + 0.05); s.start(playT); playT += buf.duration; srcs.push(s);
  s.onended = () => { srcs = srcs.filter(x => x !== s); if (!srcs.length && ready) { AV.set('listen'); status('শুনছি… কথা বলো', 'on'); } };
  AV.set('talk'); status('বলছে…', 'talk');
}
async function startAll() {
  if (!getKey()) { $('#sheet').hidden = false; cc('আগে সেটিংসে Gemini API key দিন', 7000); return; }
  want = true; wasReady = false; fresh = true; handle = null; retries = [];
  status('সংযোগ হচ্ছে…'); $('#mic').classList.add('on');
  try {
    ST.set('crash', Date.now());
    turns = [];
    await refreshCtx();
    await openAudio();
    connect();
    lvT = setInterval(() => { const d = new Uint8Array(an.fftSize); an.getByteTimeDomainData(d); let s = 0; for (const v of d) s += (v - 128) ** 2; level = Math.min(1, Math.sqrt(s / d.length) / 30); }, 50);
    idleT = setInterval(() => { if (S.idle > 0 && ready && Date.now() - lastVoice > S.idle * 1000 && !srcs.length) { cc('কথা না হওয়ায় বন্ধ করলাম। মাইকে ট্যাপ করুন', 6000); stopAll(); } }, 5000);
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  } catch (e) { cc('শুরু হয়নি: ' + e.message, 8000); stopAll(); }
}
function stopAll() {
  if (turns.length >= 3) reflect(turns.slice(-12));
  turns = [];
  want = false; ready = false; clearInterval(lvT); clearInterval(idleT); level = 0;
  try { ws && ws.close(); } catch {} ws = null; stopPlay();
  try { mic && mic.getTracks().forEach(t => t.stop()); } catch {} mic = null; node = null;
  try { ac && ac.close(); } catch {} ac = null;
  try { wakeLock && wakeLock.release(); } catch {} wakeLock = null;
  try { VX() && VX().keepAlive({ on: false }); } catch {}
  stopCam(); AV.set('idle'); AV.mood('calm'); status(idleTxt()); $('#mic').classList.remove('on'); ST.set('crash', 0);
}

/* ---------- Camera (frames are sent only while a session is live) ---------- */
let camFace = ST.get('camFace', 'environment');
async function startCam() {
  if (!ready) { cc('আগে মাইকে ট্যাপ করে কথা শুরু করুন', 4000); return; }
  camS = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: camFace }, width: 640, height: 480 } });
  const v = $('#cam'); v.srcObject = camS; v.hidden = false; v.style.transform = camFace === 'user' ? 'scaleX(-1)' : 'none'; $('#flip').hidden = false; await v.play(); $('#camb').style.background = 'rgba(255,190,150,.35)';
  camT = setInterval(() => {
    if (!ready || !v.videoWidth) return;
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * v.videoHeight / v.videoWidth); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    send({ realtimeInput: { video: { data: c.toDataURL('image/jpeg', 0.6).split(',')[1], mimeType: 'image/jpeg' } } });
  }, 1000);
}
function stopCam() { clearInterval(camT); try { camS && camS.getTracks().forEach(t => t.stop()); } catch {} camS = null; $('#cam').hidden = true; $('#flip').hidden = true; $('#camb').style.background = ''; }

