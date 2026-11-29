/* Free live-info tools: weather, news, Wikipedia, web search. No API keys, no Google Search quota.
   In the APK they use the native HTTP client (no CORS limits). */
const NH = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
async function httpGet(url, asJson) {
  const h = NH();
  if (isNative() && h) {
    const r = await h.get({ url, responseType: 'text', connectTimeout: 10000, readTimeout: 12000, headers: { 'Accept-Language': 'bn,en;q=0.8', 'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' } });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    return asJson ? (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : String(r.data);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return asJson ? r.json() : r.text();
}
const strip = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const WMO = c => (c === 0 ? 'পরিষ্কার আকাশ' : c <= 3 ? 'আংশিক মেঘলা' : c <= 48 ? 'কুয়াশা' : c <= 57 ? 'গুঁড়ি গুঁড়ি বৃষ্টি' : c <= 67 ? 'বৃষ্টি' : c <= 77 ? 'তুষারপাত' : c <= 82 ? 'ঝড়ো বৃষ্টি' : c <= 86 ? 'তুষারঝড়' : 'বজ্রসহ ঝড়');

async function weatherTool(city) {
  city = String(city || '').trim() || 'Dhaka';
  const g = await httpGet('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=en&format=json', true);
  const p = g.results && g.results[0];
  if (!p) return city + ' নামে জায়গা পাইনি';
  const w = await httpGet('https://api.open-meteo.com/v1/forecast?latitude=' + p.latitude + '&longitude=' + p.longitude + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3', true);
  const c = w.current, d = w.daily;
  const day = i => ['আজ', 'কাল', 'পরশু'][i] + ' ' + WMO(d.weather_code[i]) + ', সর্বোচ্চ ' + Math.round(d.temperature_2m_max[i]) + '°, সর্বনিম্ন ' + Math.round(d.temperature_2m_min[i]) + '°, বৃষ্টির সম্ভাবনা ' + (d.precipitation_probability_max[i] == null ? '?' : d.precipitation_probability_max[i]) + '%';
  return p.name + (p.admin1 ? ', ' + p.admin1 : '') + ': এখন ' + Math.round(c.temperature_2m) + '°C (অনুভূত ' + Math.round(c.apparent_temperature) + '°C), ' + WMO(c.weather_code) + ', আর্দ্রতা ' + c.relative_humidity_2m + '%, বাতাস ঘণ্টায় ' + Math.round(c.wind_speed_10m) + ' কিমি। ' + [0, 1, 2].map(day).join('; ');
}

async function wikiTool(q, lang) {
  lang = lang || (S.lang === 'bn' ? 'bn' : 'en');
  const sr = await httpGet('https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&format=json&srlimit=1&origin=*', true);
  const t = sr.query && sr.query.search && sr.query.search[0] && sr.query.search[0].title;
  if (!t) return lang !== 'en' ? wikiTool(q, 'en') : 'উইকিপিডিয়ায় পাইনি';
  const ex = await httpGet('https://' + lang + '.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=' + encodeURIComponent(t) + '&format=json&origin=*', true);
  const page = Object.values(ex.query.pages)[0];
  return t + ': ' + String(page.extract || '').slice(0, 900);
}

async function newsTool(q) {
  q = String(q || '').trim();
  const url = q ? 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=bn&gl=BD&ceid=BD:bn' : 'https://news.google.com/rss?hl=bn&gl=BD&ceid=BD:bn';
  const doc = new DOMParser().parseFromString(await httpGet(url), 'text/xml');
  const items = [...doc.querySelectorAll('item')].slice(0, 6).map(i => {
    const t = i.querySelector('title'), pd = i.querySelector('pubDate');
    let when = ''; try { when = pd ? ' (' + new Date(pd.textContent).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: 'numeric' }) + ')' : ''; } catch {}
    return strip(t ? t.textContent : '') + when;
  });
  return items.length ? items.map((x, i) => (i + 1) + '. ' + x).join('\n') : 'খবর পাইনি';
}

async function ddgSearch(q) {
  const doc = new DOMParser().parseFromString(await httpGet('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q)), 'text/html');
  return [...doc.querySelectorAll('.result')].slice(0, 6).map(r => { const a = r.querySelector('.result__a'), s = r.querySelector('.result__snippet'); return a ? { t: strip(a.textContent), s: s ? strip(s.textContent) : '' } : null; }).filter(Boolean);
}
async function bingSearch(q) {
  const doc = new DOMParser().parseFromString(await httpGet('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&setlang=bn'), 'text/html');
  return [...doc.querySelectorAll('li.b_algo')].slice(0, 6).map(r => { const h = r.querySelector('h2'), p = r.querySelector('.b_caption p, p'); return h ? { t: strip(h.textContent), s: p ? strip(p.textContent) : '' } : null; }).filter(Boolean);
}
async function searchTool(q) {
  let r = [];
  try { r = await ddgSearch(q); } catch (e) { console.warn('ddg', e); }
  if (!r.length) { try { r = await bingSearch(q); } catch (e) { console.warn('bing', e); } }
  if (r.length) return r.map((x, i) => (i + 1) + '. ' + x.t + (x.s ? ': ' + x.s : '')).join('\n');
  try { return await wikiTool(q); } catch { return 'ওয়েবে কিছু পাইনি'; }
}

async function geminiJSON(prompt, schema) {
  const key = getKey(); if (!key) throw new Error('key নেই');
  let last;
  for (const m of ['gemini-flash-latest', 'gemini-2.5-flash']) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: schema } }) });
    if (r.status === 404) { last = new Error('model'); continue; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), txt = j.candidates && j.candidates[0] && j.candidates[0].content.parts.map(p => p.text || '').join('');
    return JSON.parse(txt);
  }
  throw last || new Error('failed');
}
/* learns from each finished conversation: extracts lasting facts and a one-line diary entry */
async function reflect(turns) {
  try {
    const log = turns.map(x => 'User: ' + x.u + '\nSadia: ' + x.a).join('\n').slice(-5000);
    const o = await geminiJSON('Below is a conversation between a user and their assistant Sadia. Extract lasting personal facts worth remembering (names, relationships, preferences, routines, goals, places, and corrections the user made to the assistant). Ignore small talk. Also write one short diary line in Bangla about what happened. Return JSON.\n\n' + log, { type: 'OBJECT', properties: { facts: { type: 'ARRAY', items: { type: 'OBJECT', properties: { fact: { type: 'STRING' }, category: { type: 'STRING' }, importance: { type: 'NUMBER' } }, required: ['fact'] } }, diary: { type: 'STRING' } } });
    (o.facts || []).slice(0, 8).forEach(f => Mem.add(f.fact, f.category, f.importance));
    if (o.diary) Diary.add(o.diary);
  } catch (e) { console.warn('reflect', e); }
}
async function prayerTool(city) {
  city = String(city || '').trim() || 'Dhaka';
  const j = await httpGet('https://api.aladhan.com/v1/timingsByCity?city=' + encodeURIComponent(city) + '&country=Bangladesh&method=1&school=1', true);
  const t = j.data && j.data.timings;
  if (!t) return 'নামাজের সময় পাইনি';
  const f = s => { const [h, m] = String(s).slice(0, 5).split(':').map(Number); return ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + (h >= 12 ? ' PM' : ' AM'); };
  return city + ' (আনুমানিক, স্থানীয় মসজিদের সময়ের সাথে মিলিয়ে নিন): ফজর ' + f(t.Fajr) + ', সূর্যোদয় ' + f(t.Sunrise) + ', যোহর ' + f(t.Dhuhr) + ', আসর ' + f(t.Asr) + ', মাগরিব ' + f(t.Maghrib) + ', এশা ' + f(t.Isha);
}
async function briefingTool(city) {
  const [w, n, p] = await Promise.allSettled([weatherTool(city), newsTool(''), prayerTool(city)]);
  const v = x => (x.status === 'fulfilled' ? x.value : 'পাওয়া যায়নি');
  return 'আবহাওয়া: ' + v(w) + '\nখবর:\n' + v(n).split('\n').slice(0, 3).join('\n') + '\nনামাজের সময়: ' + v(p) + '\nটাস্ক: ' + Task.list();
}
async function runRoutine(name) {
  const f = Routines.find(name);
  if (!f) return 'এই নামে রুটিন নেই। আছে: ' + (Routines.names().join(', ') || 'কোনোটাই নেই');
  const out = [];
  for (const s of f[1]) {
    const res = await runDevice(String(s.cmd || ''), s.arg, s.arg2);
    out.push(s.cmd + ': ' + res);
    if (/থামিয়ে দিয়েছে|অনুমতি দেয়নি/.test(res)) break;
  }
  return 'রুটিন "' + f[0] + '" চলল:\n' + out.join('\n');
}

const INFO_TOOLS = [
  { name: 'web_search', description: 'Search the web for current facts, prices, scores, people, places, anything you are not sure about. Returns the top results.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } }, required: ['query'] } },
  { name: 'news', description: 'Latest news headlines (Bangladesh by default). Optionally pass a topic.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } } } },
  { name: 'weather', description: 'Current weather and 3-day forecast for a city (English or Bangla name). Use the user\'s city if you know it, otherwise Dhaka.', parameters: { type: 'OBJECT', properties: { city: { type: 'STRING' } } } },
  { name: 'prayer_times', description: 'Prayer (namaz) times for a city in Bangladesh today. Default Dhaka.', parameters: { type: 'OBJECT', properties: { city: { type: 'STRING' } } } },
  { name: 'briefing', description: 'A morning briefing: weather, top headlines, prayer times and the to-do list in one go. Use when the user asks for a briefing or says good morning.', parameters: { type: 'OBJECT', properties: { city: { type: 'STRING' } } } },
  { name: 'recall', description: 'Search your long-term memory about the user (people, preferences, plans, past corrections).', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } }, required: ['query'] } },
  { name: 'forget', description: 'Delete memories about the user that match a topic, when the user asks you to forget something.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } }, required: ['query'] } },
  { name: 'save_routine', description: 'Save a named routine of phone actions the user can trigger later with one phrase. Each step is a device_action command (cmd, arg, arg2).', parameters: { type: 'OBJECT', properties: { name: { type: 'STRING' }, steps: { type: 'ARRAY', items: { type: 'OBJECT', properties: { cmd: { type: 'STRING' }, arg: { type: 'STRING' }, arg2: { type: 'STRING' } }, required: ['cmd'] } } }, required: ['name', 'steps'] } },
  { name: 'run_routine', description: 'Run a saved routine by name.', parameters: { type: 'OBJECT', properties: { name: { type: 'STRING' } }, required: ['name'] } },
  { name: 'list_routines', description: 'List the saved routines.' },
  { name: 'wikipedia', description: 'Encyclopedic summary about a person, place, thing or event.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' }, lang: { type: 'STRING', enum: ['bn', 'en'] } }, required: ['query'] } }
];
async function runInfoTool(name, a) {
  if (name === 'web_search') return await searchTool(String(a.query || ''));
  if (name === 'news') return await newsTool(a.query);
  if (name === 'weather') return await weatherTool(a.city);
  if (name === 'wikipedia') return await wikiTool(String(a.query || ''), a.lang);
  if (name === 'prayer_times') return await prayerTool(a.city);
  if (name === 'briefing') return await briefingTool(a.city);
  if (name === 'recall') { const m = Mem.find(String(a.query || '')); return m.length ? m.slice(0, 8).map(x => x.t).join('; ') : 'এই বিষয়ে কিছু মনে নেই'; }
  if (name === 'forget') return Mem.forget(String(a.query || '')) + 'টা তথ্য ভুলে গেলাম';
  if (name === 'save_routine') { const steps = (a.steps || []).filter(s => s && s.cmd); if (!a.name || !steps.length) return 'নাম বা ধাপ নেই'; Routines.save(String(a.name), steps); return 'রুটিন "' + a.name + '" সেভ হলো (' + steps.length + ' ধাপ)'; }
  if (name === 'run_routine') return await runRoutine(a.name);
  if (name === 'list_routines') return Routines.names().join(', ') || 'কোনো রুটিন নেই';
  return null;
}
