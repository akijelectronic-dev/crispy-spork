/* Device actions. Everything here talks to the native "VXDevice" plugin that ships inside the APK. */
const VX = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.VXDevice;
const need = () => { const p = VX(); if (!p) throw new Error('এই কাজ শুধু অ্যাপে (APK) চলে'); return p; };
const go = url => { window.open(url, '_blank'); };
const notify = t => { try { if (Notification.permission === 'granted') new Notification('Sadia', { body: t }); } catch {} };
const bn2en = s => String(s ?? '').replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let lastScreen = '', stopT = 0;
/* agent safety: step budget, stop button, on-screen confirmation, action log */
const agent = { n: 0, stop: false };
function showStop(v) { const b = $('#stopb'); if (!b) return; clearTimeout(stopT); b.hidden = !v; if (v) stopT = setTimeout(() => { b.hidden = true; }, 8000); }
function agentReset() { agent.n = 0; agent.stop = false; showStop(false); }
function logAct(cmd, a1, a2, res, st) {
  const l = ST.get('actlog', []);
  l.unshift({ t: Date.now(), cmd, a: [a1, a2].filter(x => x != null && x !== '').join(' | ').slice(0, 80), r: String(res).slice(0, 80), s: st });
  ST.set('actlog', l.slice(0, 100));
}
function confirmAct(title, detail) {
  return new Promise(res => {
    const s = $('#cfsheet'); $('#cftitle').textContent = title; $('#cftext').textContent = detail; s.hidden = false;
    let done = false, t = 0;
    const fin = v => { if (done) return; done = true; s.hidden = true; clearTimeout(t); res(v); };
    $('#cfyes').onclick = () => fin(true); $('#cfno').onclick = () => fin(false);
    t = setTimeout(() => fin(false), 45000);
    try { navigator.vibrate && navigator.vibrate(120); } catch {}
  });
}
const RISKY_CLICK = /(পাঠান|send|pay|পেমেন্ট|confirm|নিশ্চিত|delete|মুছ|buy|কিনু|order|অর্ডার|transfer|ট্রান্সফার|submit|জমা|uninstall|আনইনস্টল|logout|লগ আউট|sign out)/i;
function sensitive(cmd, a1, a2) {
  if (cmd === 'sms') return ['এসএমএস পাঠাবো?', (a1 || '') + ': ' + (a2 || '')];
  if (cmd === 'whatsapp') return ['হোয়াটসঅ্যাপে বার্তা পাঠাবো?', (a1 || '') + ': ' + (a2 || '')];
  if (cmd === 'callnow' || cmd === 'callname') return ['কল করবো?', String(a1 || '')];
  if (cmd === 'nreply') return ['এই উত্তর পাঠাবো?', '#' + a1 + ': ' + (a2 || '')];
  if (cmd === 'clipget') return ['ক্লিপবোর্ডের লেখা পড়বো?', 'এতে পাসওয়ার্ড বা গোপন কিছু থাকতে পারে'];
  if (cmd === 'toggle' && String(a1 || '').toLowerCase() === 'airplane') return ['এয়ারপ্লেন মোড বদলাবো?', 'এতে নেটওয়ার্ক বন্ধ হয়ে সাদিয়াও থামতে পারে'];
  if (cmd === 'click') {
    let label = String(a1 || '');
    const m = /^#\s*(\d+)$/.exec(label.trim());
    if (m) { const line = lastScreen.split('\n').find(x => x.indexOf('[' + m[1] + '] ') === 0); label = line || label; }
    if (RISKY_CLICK.test(label)) return ['এই বাটন চাপবো?', label.replace(/ @.*$/, '')];
  }
  return null;
}
const UI_CMDS = new Set(['toggle', 'paste', 'nopen', 'open', 'back', 'home', 'recents', 'shade', 'quick', 'tap', 'swipe', 'type', 'click', 'scroll', 'url', 'maps', 'play']);
async function runDevice(cmd, a1, a2) {
  if (agent.stop) return 'ব্যবহারকারী থামিয়ে দিয়েছে। আর কোনো কাজ কোরো না।';
  if (++agent.n > 30) return 'একসাথে অনেক ধাপ হয়ে গেছে, থামলাম। ব্যবহারকারীকে জিজ্ঞেস করো এগোবো কি না।';
  const f = Dev[cmd];
  if (!f) return 'এই কমান্ড নেই: ' + cmd;
  showStop(true);
  const sens = sensitive(cmd, a1, a2);
  if (sens && !(await confirmAct(sens[0], sens[1]))) { logAct(cmd, a1, a2, 'বাতিল', 'বাতিল'); return 'ব্যবহারকারী অনুমতি দেয়নি। কাজটা করা হয়নি।'; }
  if (agent.stop) return 'ব্যবহারকারী থামিয়ে দিয়েছে। আর কোনো কাজ কোরো না।';
  let res, st = 'ঠিক';
  try { res = await f(a1, a2); } catch (e) { res = 'হয়নি: ' + e.message; st = 'ব্যর্থ'; }
  if (UI_CMDS.has(cmd)) await sleep(700);
  logAct(cmd, a1, a2, res, st);
  return res;
}
async function lookScreen() {
  if (agent.stop) return 'ব্যবহারকারী থামিয়ে দিয়েছে।';
  agent.n++;
  const r = await a11y('a11yShot');
  send({ realtimeInput: { video: { data: r.image, mimeType: 'image/jpeg' } } });
  logAct('look_screen', '', '', 'স্ক্রিনের ছবি পাঠানো হয়েছে', 'ঠিক');
  return 'স্ক্রিনের ছবি তোমাকে পাঠালাম। এখন ছবিটা দেখে বলো বা পরের ধাপ করো';
}
async function a11y(method, args) {
  const p = need();
  if (!(await p.permStatus()).a11y) { openPerms(); throw new Error('ফোন নিয়ন্ত্রণ (Accessibility) চালু নেই। অনুমতি স্ক্রিন থেকে চালু করুন'); }
  return p[method](args || {});
}
const frac = v => { v = parseFloat(bn2en(v)); return isNaN(v) ? 0.5 : v; };
const TILES = {
  wifi: ['Wi-Fi', 'Wi‑Fi', 'WiFi', 'Internet', 'ওয়াই-ফাই', 'ওয়াইফাই'], bluetooth: ['Bluetooth', 'ব্লুটুথ'], data: ['Mobile data', 'Data', 'মোবাইল ডেটা', 'ডেটা'],
  hotspot: ['Hotspot', 'Mobile Hotspot', 'হটস্পট'], airplane: ['Airplane mode', 'Flight mode', 'ফ্লাইট মোড', 'এয়ারপ্লেন মোড'], rotate: ['Auto rotate', 'Auto-rotate', 'Portrait', 'অটো রোটেট'],
  torch: ['Torch', 'Flashlight', 'টর্চ'], dnd: ['Do not disturb', 'বিরক্ত করবেন না'], nfc: ['NFC'], location: ['Location', 'লোকেশন'], battery: ['Battery Saver', 'Power saving', 'ব্যাটারি সেভার']
};
const STATE_KEY = { wifi: 'wifi', bluetooth: 'bluetooth', airplane: 'airplane', rotate: 'rotation', dnd: 'dnd' };
const onoff = v => (v ? 'চালু' : 'বন্ধ');
async function toggleTile(name, want) {
  name = String(name || '').toLowerCase().trim();
  const labels = TILES[name];
  if (!labels) return 'এই টাইল চিনি না। আছে: ' + Object.keys(TILES).join(', ');
  const key = STATE_KEY[name], p = need();
  let before = null;
  if (key) { try { before = (await p.deviceState())[key]; } catch {} }
  const w = want === 'on' || want === 'true' || want === '1' ? true : want === 'off' || want === 'false' || want === '0' ? false : null;
  if (w !== null && before !== null && before === w) return name + ' আগে থেকেই ' + onoff(w);
  await a11y('a11yGlobal', { action: 'quicksettings' });
  await sleep(1000);
  let ok = false;
  for (const l of labels) { const r = await a11y('a11yClick', { text: l }); if (r.ok) { ok = true; break; } }
  await sleep(600);
  try { await a11y('a11yGlobal', { action: 'back' }); } catch {}
  if (!ok) return name + ' টাইল খুঁজে পাইনি। quick settings খুলে readscreen করে দেখো';
  await sleep(500);
  if (key) { try { const after = (await p.deviceState())[key]; return name + ' এখন ' + onoff(after) + (w !== null && after !== w ? ' (আশা করা অবস্থায় আসেনি, আবার চেষ্টা করো)' : ''); } catch {} }
  return name + ' টগল করলাম';
}
const Dev = {
  open: async a => { const p = VX(); if (p) { try { const r = await p.launchApp({ name: String(a) }); if (r.ok) return r.label + ' চালু করলাম'; } catch {} } go('https://www.google.com/search?q=' + encodeURIComponent(a)); return a + ' খুলছি'; },
  flash: async on => { await need().flashlight({ on: on !== 'off' }); return on === 'off' ? 'ফ্ল্যাশ বন্ধ' : 'ফ্ল্যাশ চালু'; },
  volume: async v => { await need().volume({ level: +bn2en(v) }); return 'ভলিউম ' + v + '%'; },
  settings: async p => { await need().settings({ page: String(p) }); return 'সেটিংস খুলছি'; },
  call: async n => { await need().dial({ number: String(n) }); return 'ডায়াল স্ক্রিন খুলছি'; },
  callnow: async n => { await need().callNow({ number: String(n) }); return 'কল করছি'; },
  callname: async name => { const r = await need().findContact({ name: String(name || '') }); if (!r.number) return name + ' নামে কন্টাক্ট পাইনি'; await need().callNow({ number: r.number }); return r.name + ' কে কল করছি'; },
  sms: async (num, text) => { await need().sendSms({ number: String(num || ''), text: String(text || '') }); return 'এসএমএস পাঠানো হয়েছে'; },
  whatsapp: async (num, text) => { const r = await need().openWhatsApp({ number: String(num || ''), text: String(text || '') }); return r.auto ? 'হোয়াটসঅ্যাপে বার্তা পাঠাচ্ছি' : 'হোয়াটসঅ্যাপে বার্তা প্রস্তুত, পাঠান চাপুন'; },
  alarm: async (hm, label) => { const [h, m] = String(hm || '').split(':').map(Number); await need().setAlarm({ hour: h || 0, minute: m || 0, message: String(label || 'সাদিয়া') }); return 'অ্যালার্ম সেট: ' + hm; },
  timer: async (min, label) => { const m = parseFloat(bn2en(min)) || 1; await need().setTimer({ seconds: Math.round(m * 60), message: String(label || 'টাইমার') }); return m + ' মিনিটের টাইমার সেট'; },
  remind: async (min, msg) => { const m = parseFloat(bn2en(min)) || 1, p = VX(); if (!p) { setTimeout(() => { notify(msg); cc('⏰ ' + msg, 10000); }, m * 60000); return m + ' মিনিট পর মনে করিয়ে দেব (অ্যাপ খোলা থাকলে)'; } await p.scheduleReminder({ seconds: Math.round(m * 60), message: String(msg || 'মনে করিয়ে দিচ্ছি') }); return m + ' মিনিট পর মনে করিয়ে দেব'; },
  morning: async hm => { const [h, m] = String(hm || '07:00').split(':').map(Number); await need().scheduleDaily({ hour: h || 0, minute: m || 0, message: 'সুপ্রভাত! আজকের কাজ দেখুন' }); return 'প্রতিদিন ' + String(hm || '07:00') + ' এ সকালের মনে করানো সেট'; },
  event: async (title, when) => { await need().addEvent({ title: String(title || 'ইভেন্ট'), startMillis: Date.parse(when) || Date.now() }); return 'ক্যালেন্ডার খুলছি, সেভ চাপুন'; },
  notes: async () => { const r = await need().readNotifications(); const l = r.items || []; return l.length ? 'সর্বশেষ নোটিফিকেশন (নম্বর দিয়ে উত্তর বা খোলা যায়):\n' + l.slice(0, 10).join('\n') : 'কোনো নোটিফিকেশন পাইনি (নোটিফিকেশন পড়ার অনুমতি চালু আছে কি?)'; },
  vibrate: () => (navigator.vibrate && navigator.vibrate([200, 100, 200]), 'ভাইব্রেট করলাম'),
  battery: async () => Math.round((await navigator.getBattery()).level * 100) + '% ব্যাটারি',
  location: () => new Promise(r => navigator.geolocation.getCurrentPosition(p => r('অক্ষাংশ ' + p.coords.latitude.toFixed(4) + ', দ্রাঘিমাংশ ' + p.coords.longitude.toFixed(4)), () => r('লোকেশন পাইনি'))),
  notify: t => (notify(t), 'নোটিফিকেশন দিলাম'),
  /* direct system control (more reliable than screen automation) */
  media: async a => { await need().media({ action: String(a || 'playpause') }); return 'মিডিয়া: ' + (a || 'playpause'); },
  nowplaying: async () => { const r = await need().nowPlaying(); return r.title ? (r.playing ? 'বাজছে: ' : 'থামানো: ') + r.title + (r.artist ? ' - ' + r.artist : '') + ' (' + (r.app || '') + ')' : 'কোনো গান বাজছে না'; },
  dnd: async m => { await need().dnd({ mode: String(m || 'on') }); return 'বিরক্ত করবে না: ' + (m || 'on'); },
  brightness: async v => { await need().brightness({ level: +bn2en(v) }); return 'ব্রাইটনেস ' + v + '%'; },
  rotate: async v => { await need().rotate({ on: v !== 'off' }); return 'অটো-রোটেট ' + (v === 'off' ? 'বন্ধ' : 'চালু'); },
  screentimeout: async s => { await need().screenTimeout({ seconds: +bn2en(s) }); return 'স্ক্রিন ' + s + ' সেকেন্ড পর বন্ধ হবে'; },
  state: async () => { const s = await need().deviceState(); return 'ব্যাটারি ' + s.battery + '%' + (s.charging ? ' (চার্জ হচ্ছে)' : '') + ', ওয়াইফাই ' + onoff(s.wifi) + ', ব্লুটুথ ' + onoff(s.bluetooth) + ', এয়ারপ্লেন ' + onoff(s.airplane) + ', বিরক্ত করবে না ' + onoff(s.dnd) + ', রিংগার ' + s.ringer + ', ভলিউম ' + s.volume + '%, ব্রাইটনেস ' + (s.brightness == null ? '?' : s.brightness + '%') + ', অটো-রোটেট ' + onoff(s.rotation) + ', ফাঁকা জায়গা ' + s.freeGb + ' GB, গান ' + (s.musicActive ? 'বাজছে' : 'বন্ধ'); },
  toggle: (name, want) => toggleTile(name, want),
  nreply: async (n, text) => { const r = await need().notifReply({ index: +bn2en(n), text: String(text || '') }); return r.ok ? 'উত্তর পাঠালাম' : 'এই নোটিফিকেশনে উত্তর দেওয়া যায়নি (notes দিয়ে আবার দেখো)'; },
  nopen: async n => { const r = await need().notifOpen({ index: +bn2en(n) }); return r.ok ? 'নোটিফিকেশন খুললাম' : 'খোলা যায়নি'; },
  ndismiss: async n => { const r = await need().notifDismiss({ index: +bn2en(n) }); return r.ok ? 'নোটিফিকেশন সরালাম' : 'সরানো যায়নি'; },
  answer: async () => { await need().answerCall(); return 'কল ধরলাম'; },
  hangup: async () => { const r = await need().hangUp(); return r.ok ? 'কল কেটে দিলাম' : 'কল কাটা যায়নি (চলমান কল নেই?)'; },
  speaker: async v => { await need().speaker({ on: v !== 'off' }); return 'স্পিকার ' + (v === 'off' ? 'বন্ধ' : 'চালু'); },
  clipget: async () => { const r = await need().clipGet(); return r.text ? 'ক্লিপবোর্ডে আছে: ' + r.text : 'ক্লিপবোর্ড খালি'; },
  clipset: async t => { await need().clipSet({ text: String(t || '') }); return 'কপি করলাম'; },
  paste: async () => { const r = await a11y('a11yEdit', { action: 'paste' }); return r.ok ? 'পেস্ট করলাম' : 'পেস্ট করার ঘর পাইনি'; },
  copy: async () => { const r = await a11y('a11yEdit', { action: 'copy' }); return r.ok ? 'কপি করলাম' : 'কপি করা যায়নি'; },
  cut: async () => { const r = await a11y('a11yEdit', { action: 'cut' }); return r.ok ? 'কাট করলাম' : 'কাট করা যায়নি'; },
  selectall: async () => { const r = await a11y('a11yEdit', { action: 'selectall' }); return r.ok ? 'সব সিলেক্ট করলাম' : 'সিলেক্ট করা যায়নি'; },
  share: async t => { await need().shareText({ text: String(t || '') }); return 'শেয়ার মেনু খুললাম'; },
  apps: async () => { const r = await need().listApps(); return 'অ্যাপ: ' + r.apps; },
  alarms: async () => { await need().alarmsShow(); return 'অ্যালার্মের তালিকা খুললাম'; },
  alarmoff: async () => { await need().alarmDismiss(); return 'পরের অ্যালার্ম বন্ধ করলাম'; },
  /* full phone control (needs the Accessibility permission) */
  back: async () => (await a11y('a11yGlobal', { action: 'back' }), 'পেছনে গেলাম'),
  home: async () => (await a11y('a11yGlobal', { action: 'home' }), 'হোমে গেলাম'),
  recents: async () => (await a11y('a11yGlobal', { action: 'recents' }), 'সাম্প্রতিক অ্যাপ খুললাম'),
  shade: async () => (await a11y('a11yGlobal', { action: 'notifications' }), 'নোটিফিকেশন প্যানেল নামালাম'),
  quick: async () => (await a11y('a11yGlobal', { action: 'quicksettings' }), 'কুইক সেটিংস খুললাম'),
  lock: async () => (await a11y('a11yGlobal', { action: 'lock' }), 'স্ক্রিন লক করলাম'),
  screenshot: async () => (await a11y('a11yGlobal', { action: 'screenshot' }), 'স্ক্রিনশট নিলাম'),
  tap: async (x, y) => { await a11y('a11yTap', { x: frac(x), y: frac(y) }); return 'ট্যাপ করলাম'; },
  swipe: async s => { const [x1, y1, x2, y2] = String(s).split(',').map(frac); await a11y('a11ySwipe', { x1, y1, x2, y2, ms: 350 }); return 'সোয়াইপ করলাম'; },
  type: async t => { const r = await a11y('a11yType', { text: String(t || '') }); return r.ok ? 'লিখলাম' : 'লেখার ঘর পাইনি'; },
  click: async t => { const r = await a11y('a11yClick', { text: String(t || '') }); return r.ok ? '"' + t + '" চাপলাম' : '"' + t + '" পাইনি (আবার readscreen করে দেখো)'; },
  scroll: async d => { const r = await a11y('a11yScroll', { dir: String(d || 'down') }); return r.ok ? 'স্ক্রল করলাম' : 'স্ক্রল করার জায়গা পাইনি'; },
  readscreen: async () => { const r = await a11y('a11yRead'); lastScreen = r.text || ''; return lastScreen || 'স্ক্রিনে কিছু পাইনি। look_screen ব্যবহার করো'; },
  where: async () => { const r = await a11y('a11yWhere'); return 'এখন অ্যাপ: ' + r.pkg + (r.blocked ? ' (নিরাপত্তার জন্য এখানে নিয়ন্ত্রণ বন্ধ)' : ''); },
  url: async u => { await need().openUrl({ url: String(u || '') }); return 'লিংক খুলছি'; },
  maps: async q => { await need().openUrl({ url: 'google.navigation:q=' + encodeURIComponent(String(q || '')) }); return q + ' এর পথ দেখাচ্ছি'; },
  play: async q => { await need().openUrl({ url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(String(q || '')) }); return 'ইউটিউবে "' + q + '" খুঁজছি'; },
  ringer: async m => { await need().ringer({ mode: String(m || 'normal') }); return 'রিংগার: ' + (m || 'normal'); },
  screen: async () => { const r = await need().screenSize(); return 'স্ক্রিন ' + r.w + '×' + r.h + ' পিক্সেল'; }
};
