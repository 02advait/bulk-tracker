"use strict";
/* Bulk tracker. Data lives on this device (IndexedDB) and, once you sign in, in your own Google Drive. */
/* Raise this with every update. It shows in the menu and at the bottom of Me. */
const APP_DATE = "30 Dec 2026"
const $ = (id) => document.getElementById(id);
const view = (n) => document.querySelector(`section[data-view="${n}"]`);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Math.round(n).toLocaleString("en-IN");
const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const pad = (n) => String(n).padStart(2, "0");
const copy = (o) => JSON.parse(JSON.stringify(o));
const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const keyOf = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => keyOf(new Date());
const dateOf = (k) => new Date(k + "T12:00:00");
const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return keyOf(d); };
const nice = (k) => dateOf(k).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], WEEK = [1, 2, 3, 4, 5, 6, 0], ALL = [0, 1, 2, 3, 4, 5, 6];
const dayNames = (a) => (a.length === 7 ? "Every day" : a.length ? WEEK.filter((d) => a.includes(d)).map((d) => DAYS[d]).join(", ") : "Only when added");

/* ---------- starting data ---------- */
const food = (id, name, k, p, days, ch) => ({ id, name, k, p, days, u: 0, ...(ch ? { ch } : {}) });
const DINNER = [{ name: "Rice + sabzi", k: 500, p: 18 }, { name: "Rice + egg curry", k: 660, p: 30 }, { name: "Rice + chicken", k: 720, p: 45 }, { name: "Rice + fish", k: 680, p: 40 }];
const DEFAULT_FOODS = [
  food("shake", "Shake + creatine", 550, 20, ALL),
  food("bhaji", "Soya / chana bhaji, small", 250, 18, ALL),
  food("sandwich", "PB + Nutella sandwich", 400, 12, ALL),
  food("tif1", "Soya pulao tiffin", 500, 22, [1]),
  food("tif2", "Chole rice tiffin", 550, 18, [2]),
  food("tif3", "Matki / moong rice tiffin", 500, 18, [3]),
  food("tif4", "Veg pulao, peanuts, curd", 600, 17, [4]),
  food("tif5", "Black chana + chapati", 500, 20, [5]),
  food("tifw", "Weekend lunch", 550, 18, [0, 6]),
  food("chana", "Roasted chana + peanuts", 250, 11, ALL),
  food("banana", "Banana + dates", 170, 2, ALL),
  food("dinner", "Dinner", 500, 18, ALL, DINNER),
  food("gainer", "Milk + half gainer", 300, 18, ALL),
  food("bhurji", "Egg bhurji", 220, 14, []),
  food("chicken", "Chicken (add-on)", 220, 27, []),
  food("fish", "Fish (add-on)", 180, 22, [])
];
const DEFAULT_EX = [
  { id: "pushup", name: "Push-up", sec: "warmup", sets: 2, amt: 10, unit: "reps", kg: 0, days: [1, 3, 5], img: null, ord: 1, u: 0 },
  { id: "diamond", name: "Diamond push-up", sec: "warmup", sets: 2, amt: 6, unit: "reps", kg: 0, days: [1, 3, 5], img: null, ord: 2, u: 0 }
];
const DEFAULT_WATER = {
  gender: "male",
  climate: "hot",
  workoutBonus: 750,
  manual: null,
  wake: "06:00",
  breakfast: "08:00",
  lunch: "13:00",
  dinner: "20:30",
  sleep: "22:30",
  smartSkip: true,
  cups: [200, 320, 500]
};
const DEFAULT_PROFILE = { name: "Player", age: 25, height: 170, weight0: 60, manual: null, adjust: 0, lastAdjust: null, bg: null, set: false, water: copy(DEFAULT_WATER), u: 0 };
const fresh = () => ({ profile: copy(DEFAULT_PROFILE), foods: copy(DEFAULT_FOODS), exercises: copy(DEFAULT_EX), days: {}, reset: 0, resetAll: 0 });
const newMeta = () => ({ seen: 1, email: "", lastSync: 0, lastBackup: 0, firstUse: Date.now(), dirty: false });
let S = fresh();
let meta = newMeta();
let ready = false;
/* Each Gmail has its own data on this device. "" is the data of someone who hasn't signed in. */
let acct = "";
const slot = (name, a) => (a ? name + "|" + a : name);
const wCfg = () => ({ ...DEFAULT_WATER, ...(S.profile.water || {}), cups: Array.isArray(S.profile.water && S.profile.water.cups) && S.profile.water.cups.length === 3 ? S.profile.water.cups : DEFAULT_WATER.cups.slice() });

/* ---------- phone storage ---------- */
let idb = null;
const openDb = () => new Promise((res, rej) => {
  const r = indexedDB.open("bulk-tracker", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("media"); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error("blocked"));
});
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = idb.transaction(store, mode), q = fn(t.objectStore(store));
  t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error("storage"));
});
const dbGet = (s, k) => tx(s, "readonly", (o) => o.get(k));
const dbSet = (s, k, v) => tx(s, "readwrite", (o) => o.put(v, k));
const chan = "BroadcastChannel" in window ? new BroadcastChannel("bulk-tracker") : null;
let storeError = false;
async function persist() {
  try {
    await tx("kv", "readwrite", (o) => { o.put(copy(S), slot("state", acct)); o.put({ ...meta }, slot("meta", acct)); o.put(acct, "current"); });
    storeError = false; if (chan) chan.postMessage(acct);
  } catch (e) { storeError = true; }
  showBanner();
}
/* Call after every change the user makes. */
function commit() { meta.dirty = true; persist(); render(); syncSoon(); }
if (chan) chan.onmessage = async (e) => {
  if (!ready) return;
  if (e.data !== acct) { location.reload(); return; } // another tab signed in or out
  try { const a = acct, s = await dbGet("kv", slot("state", a)), m = await dbGet("kv", slot("meta", a)); if (a !== acct) return; if (s) S = s; if (m) meta = { ...meta, ...m }; render(); } catch (x) {}
};
/* Show another person's data. What was open is saved under its own name first. */
async function useAccount(next) {
  if (next === acct) return;
  ready = false; clearTimeout(timer);
  try {
    await tx("kv", "readwrite", (o) => { o.put(copy(S), slot("state", acct)); o.put({ ...meta }, slot("meta", acct)); });
    const s = await dbGet("kv", slot("state", next)), m = await dbGet("kv", slot("meta", next));
    acct = next; S = s ? { ...fresh(), ...s } : fresh(); meta = { ...newMeta(), ...(m || {}), email: next };
    for (const id of ["mw", "mh", "ma", "mn", "tk", "tp"]) delete $(id).dataset.typed;
    for (const n of ["status", "quest", "water", "log", "exercises", "foods", "progress"]) view(n).innerHTML = "";
  } finally { ready = true; }
  await persist(); route();
}

/* ---------- images ---------- */
const urls = {};
async function loadPic(id) {
  if (!id || id in urls) return;
  urls[id] = "";
  try { const b = await dbGet("media", id); if (b) { urls[id] = URL.createObjectURL(b); render(); if (location.hash.startsWith("#ex/")) drawFormPic(); } else delete urls[id]; } catch (e) { delete urls[id]; }
}
async function readImage(file, max) {
  if (!/^image\//.test(file.type) || file.type === "image/svg+xml") throw new Error("Choose a photo or GIF.");
  if (file.type === "image/gif" || file.type === "image/webp") {
    if (file.size > 10485760) throw new Error("That file is over 10 MB. Choose a smaller GIF.");
    await createImageBitmap(file).then((b) => b.close()).catch(() => { throw new Error("That file can't be opened as an image."); });
    return file.slice(0, file.size, file.type);
  }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw new Error("That file can't be opened as an image."); }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("That image couldn't be saved."))), "image/jpeg", 0.85));
}
const ART = {
  pushup: '<path d="M8 74H88" stroke="#24508F" stroke-width="2"/><g fill="none" stroke="#8FE3FF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 70L38 57L66 44"/><path d="M66 44L68 58L66 71"/></g><circle cx="77" cy="37" r="7" fill="#8FE3FF"/>',
  diamond: '<g fill="none" stroke="#8FE3FF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 84L28 60L48 30"/><path d="M84 84L68 60L48 30"/><path d="M28 60L48 70L68 60"/></g><path d="M48 40L60 57L48 63L36 57Z" fill="#0A48C4"/>',
  other: '<g fill="none" stroke="#8FE3FF" stroke-width="6" stroke-linecap="round"><path d="M30 48H66"/><path d="M28 32V64M68 32V64"/><path d="M17 39V57M79 39V57"/></g>'
};
function picHtml(img, id) {
  if (img && urls[img]) return `<img src="${esc(urls[img])}" alt="">`;
  if (img) loadPic(img);
  return `<svg aria-hidden="true" viewBox="0 0 96 96">${ART[id] || ART.other}</svg>`;
}

/* ---------- days, targets, water & XP ---------- */
const live = (a) => a.filter((x) => !x.del);
const entries = () => Object.entries(S.days).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const planFood = (k) => { const wd = dateOf(k).getDay(); return live(S.foods).filter((f) => f.days.includes(wd)); };
const secs = ["warmup", "stretch", "main"];
const planEx = (k) => { const wd = dateOf(k).getDay(); return live(S.exercises).filter((e) => e.days.includes(wd)).sort((a, b) => secs.indexOf(a.sec) - secs.indexOf(b.sec) || a.ord - b.ord); };
const snapEx = (k) => planEx(k).map(({ id, name, sec, sets, amt, unit, kg }) => ({ id, name, sec, sets, amt, unit, kg }));
const setsDone = (day, e) => ((day && day.done && day.done[e.id]) || []).slice(0, e.sets).filter(Boolean).length;

function isWorkoutDay(k) {
  const day = S.days[k];
  const anyDone = day && day.done && Object.values(day.done).some((a) => Array.isArray(a) && a.some(Boolean));
  if (anyDone) return true;
  if (k === today()) return planEx(k).length > 0;
  return !!(day && day.wo && day.wo.length > 0);
}
function baseWaterTarget() {
  const C = wCfg(), P = S.profile, w = avgWeight();
  if (C.manual && C.manual >= 500) return Math.round(C.manual);
  let ml = w * (C.gender === "female" ? 31 : 35);
  if (P.age >= 55) ml -= 150;
  if (C.climate === "hot") ml += 450;
  else if (C.climate === "cold") ml -= 150;
  return Math.max(1200, Math.round(ml / 50) * 50);
}
function waterTargetInfo(k) {
  const C = wCfg(), day = S.days[k], base = baseWaterTarget();
  const workout = isWorkoutDay(k) ? Math.max(0, Number(C.workoutBonus) || 0) : 0;
  const recycle = day && day.waterBonus > 0 ? Math.round(day.waterBonus) : 0; // Hook for Blood Recycle (v1.8)
  const total = C.manual && C.manual >= 500 ? Math.round(C.manual) + workout + recycle : base + workout + recycle;
  return { base, workout, recycle, total };
}
function waterTotal(day) {
  return ((day && Array.isArray(day.water) ? day.water : [])).reduce((s, x) => s + (x.ml > 0 ? x.ml : 0), 0);
}
function waterTargetFor(k, day) {
  if (k === today()) return waterTargetInfo(k).total;
  return (day && day.wt > 0) ? day.wt : waterTargetInfo(k).total;
}
function waterStreak() {
  let n = 0;
  const t = today(), td = S.days[t];
  if (waterTotal(td) >= waterTargetFor(t, td)) n++;
  for (let i = 1; i <= 365; i++) {
    const k = daysAgo(i), d = S.days[k];
    if (d && waterTotal(d) >= waterTargetFor(k, d)) n++;
    else break;
  }
  return n;
}
const toMin = (hhmm) => { const [h, m] = String(hhmm || "00:00").split(":").map(Number); return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0); };
const fmtMin = (m) => {
  const mm = ((m % 1440) + 1440) % 1440, h24 = Math.floor(mm / 60), min = mm % 60;
  const ap = h24 >= 12 ? "PM" : "AM", h12 = h24 % 12 || 12;
  return `${h12}:${pad(min)} ${ap}`;
};
function waterSchedule() {
  const C = wCfg();
  const wake = toMin(C.wake), bf = toMin(C.breakfast), lu = toMin(C.lunch), dn = toMin(C.dinner), sl = toMin(C.sleep);
  const raw = [
    { min: wake + 15, label: "After waking up" },
    { min: bf - 25, label: "Pre-breakfast" },
    { min: Math.round((bf + lu) / 2), label: "Mid-morning" },
    { min: lu - 25, label: "Pre-lunch" },
    { min: lu + 90, label: "Afternoon" },
    { min: Math.round((lu + dn) / 2) + 45, label: "Evening / Workout" },
    { min: dn - 25, label: "Pre-dinner" },
    { min: sl - 45, label: "Before sleep cutoff" }
  ].filter((s) => s.min >= wake && s.min <= sl - 20).sort((a, b) => a.min - b.min);
  const dedup = [];
  for (const s of raw) if (!dedup.length || s.min - dedup[dedup.length - 1].min >= 40) dedup.push(s);
  return dedup;
}
function nextWaterSlot() {
  const C = wCfg(), slots = waterSchedule();
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const logs = (S.days[today()] && S.days[today()].water) || [];
  const lastLog = logs.length ? logs[logs.length - 1] : null;
  const lastMin = lastLog ? new Date(lastLog.ts).getHours() * 60 + new Date(lastLog.ts).getMinutes() : -999;
  let next = null;
  const marked = slots.map((s) => {
    const past = s.min < nowMin;
    const skipped = !past && C.smartSkip && lastLog && (nowMin - lastMin <= 45) && (s.min - nowMin <= 45);
    const item = { ...s, past, skipped, isNext: false };
    if (!next && !past && !skipped) { item.isNext = true; next = item; }
    return item;
  });
  let leftText = "Cutoff reached · See you tomorrow";
  if (next) {
    const diff = next.min - nowMin, h = Math.floor(diff / 60), m = diff % 60;
    leftText = `${fmtMin(next.min)} (${h ? h + "h " : ""}${m}m left)`;
  }
  return { slots: marked, next, leftText };
}

/* Changes the day. Today's plan follows your lists; past days keep the plan they had. */
function editDay(k) {
  const day = S.days[k] || (S.days[k] = { items: {}, done: {}, kg: {}, water: [], log: [] });
  if (!Array.isArray(day.water)) day.water = [];
  if (k === today()) {
    day.plan = planFood(k).map((f) => ({ id: f.id, name: f.name }));
    day.wo = snapEx(k);
    day.t = targets();
    day.wt = waterTargetInfo(k).total;
  }
  day.u = Date.now();
  return day;
}
const refreshToday = () => { if (S.days[today()]) editDay(today()); };
const units = (i) => i.n + (i.picks ? i.picks.length : 0);
function totals(day) {
  let k = 0, p = 0;
  for (const i of Object.values((day && day.items) || {})) {
    k += i.n * i.k; p += i.n * i.p;
    for (const c of i.picks || []) { k += c.k; p += c.p; }
  }
  return { k, p };
}
const weights = () => entries().filter(([, d]) => d.w > 0).map(([k, d]) => [k, d.w]);
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
function avgWeight() {
  const w = weights(), from = daysAgo(6), recent = w.filter(([k]) => k >= from).map((x) => x[1]);
  return recent.length ? avg(recent) : w.length ? w[w.length - 1][1] : S.profile.weight0;
}
function autoTargets() {
  const P = S.profile, w = avgWeight();
  return { k: Math.round(((10 * w + 6.25 * P.height - 5 * P.age + 5) * 1.55 + 400) / 50) * 50 + P.adjust, p: Math.ceil((w * 1.6) / 5) * 5 };
}
const targets = () => (S.profile.manual ? { ...S.profile.manual } : autoTargets());
/* A full day is 100 XP (food 50 + workout 50, or food 100 on rest day) + 20 Bonus XP for hitting daily water target. */
function score(day, wo, k) {
  const t = (day && day.t) || targets(), sum = totals(day), list = wo || (day && day.wo) || [];
  const cal = Math.min(1, sum.k / t.k), pro = Math.min(1, sum.p / t.p), foodPart = (cal + pro) / 2;
  const all = list.reduce((s, e) => s + e.sets, 0), did = list.reduce((s, e) => s + setsDone(day, e), 0);
  const work = all ? did / all : null;
  const baseXp = Math.floor((work === null ? foodPart * 100 : foodPart * 50 + work * 50) + 1e-6);
  const wMl = waterTotal(day), wTarget = k ? waterTargetFor(k, day) : ((day && day.wt > 0) ? day.wt : baseWaterTarget());
  const wRatio = wTarget > 0 ? Math.min(1, wMl / wTarget) : 0;
  const wXp = wMl >= wTarget && wTarget > 0 ? 20 : 0;
  return { cal, pro, food: foodPart, work, all, did, sum, t, baseXp, wMl, wTarget, wRatio, wXp, xp: baseXp + wXp };
}
const need = (level) => Math.round(100 * Math.pow(1.1, level - 1));
function levelInfo() {
  let xp = 0, full = 0, logged = 0;
  for (const [k, d] of entries()) { const s = score(d, null, k); xp += s.xp; if (s.baseXp >= 100) full++; if (s.sum.k > 0 || s.did > 0 || s.wMl > 0) logged++; }
  let level = 1, left = xp;
  while (left >= need(level)) { left -= need(level); level++; }
  return { level, left, need: need(level), xp, full, logged };
}
const rank = (l) => (l >= 40 ? "S" : l >= 30 ? "A" : l >= 20 ? "B" : l >= 10 ? "C" : l >= 5 ? "D" : "E");
function checkLevel() {
  const L = levelInfo();
  if (L.level <= meta.seen) return;
  const from = meta.seen, s = todayScore();
  meta.seen = L.level; persist();
  openModal(`<div style="text-align:center;display:flex;flex-direction:column;gap:12px"><h2 class="caps">${s.baseXp >= 100 ? "Full quest complete" : "Notification"}</h2><div style="font:700 48px/1 var(--head);text-shadow:0 0 18px var(--edge)">LEVEL UP!</div><div style="font-size:18px">Level ${from} → ${L.level}</div><div class="mute">Rank ${rank(L.level)} · Next level needs ${fmt(L.need)} XP</div></div><button class="main" data-act="close">Continue</button>`, "Level up");
}

/* ---------- actions ---------- */
const logIt = (day, ...x) => { day.log.push([new Date().toISOString(), ...x]); day.log = day.log.slice(-60); };
function addServing(id, d) {
  const f = S.foods.find((x) => x.id === id), k = today(), old = S.days[k] && S.days[k].items[id];
  if (!f || (d < 0 && !(old && units(old)))) return;
  if (d > 0 && f.ch && f.ch.length) { askChoice(f); return; }
  const day = editDay(k), it = day.items[id] || (day.items[id] = { n: 0, name: f.name, k: f.k, p: f.p });
  if (d < 0 && it.picks && it.picks.length) it.picks.pop(); else it.n = Math.max(0, it.n + d);
  logIt(day, "food", id, d); commit(); checkLevel();
}
function askChoice(f) {
  openModal(`<h2 class="caps">Which ${esc(f.name)} did you eat?</h2><div class="mute">Tap one to add it.</div>${f.ch.map((c, i) => `<button class="choice" data-act="pick" data-id="${esc(f.id)}" data-i="${i}"><span>${esc(c.name)}</span><span>${fmt(c.k)} kcal<br>${fmt(c.p)} g protein</span></button>`).join("")}<a class="link" style="justify-content:center" href="#food/${esc(f.id)}" data-act="close">Add or edit choices</a><button data-act="close">Cancel</button>`, "Choose " + f.name);
}
function pick(id, i) {
  const f = S.foods.find((x) => x.id === id), c = f && f.ch && f.ch[i];
  closeModal(); if (!c) return;
  const day = editDay(today()), it = day.items[id] || (day.items[id] = { n: 0, name: f.name, k: f.k, p: f.p });
  (it.picks = it.picks || []).push({ name: c.name, k: c.k, p: c.p });
  logIt(day, "food", id, c.name); commit(); checkLevel();
}
function tickSet(id, i) {
  const e = S.exercises.find((x) => x.id === id); if (!e) return;
  const day = editDay(today()), a = Array.from({ length: e.sets }, (_, j) => !!(day.done[id] || [])[j]);
  a[i] = !a[i]; day.done[id] = a;
  if (e.sec === "main" && a[i] && day.kg[id] === undefined) day.kg[id] = startKg(e);
  logIt(day, "set", id, a[i] ? i + 1 : -(i + 1)); editDay(today()); commit(); checkLevel();
}
function addWater(ml) {
  const v = Math.round(num(ml));
  if (!(v > 0 && v <= 5000)) return;
  const k = today(), before = waterTotal(S.days[k]), target = waterTargetInfo(k).total;
  const day = editDay(k);
  day.water.push({ id: newId("w"), ml: v, ts: Date.now() });
  logIt(day, "water", v);
  commit();
  const after = waterTotal(day);
  if (before < target && after >= target) {
    openModal(`<div style="text-align:center;display:flex;flex-direction:column;gap:10px"><h2 class="caps" style="color:var(--pro)">[ Quest Complete ]</h2><div style="font:700 36px/1 var(--head);text-shadow:0 0 16px var(--edge)">HYDRATION CLEAR</div><div style="font-size:17px">${fmt(after)} / ${fmt(target)} ml · +20 Bonus XP</div><div class="mute">Reminders will keep running until bedtime for bonus hydration.</div></div><button class="main" data-act="close">Continue</button>`, "Hydration complete");
  }
  checkLevel();
}
function undoWater() {
  const day = S.days[today()];
  if (!day || !Array.isArray(day.water) || !day.water.length) return;
  day.water.pop(); day.u = Date.now(); commit();
}
function delWater(id) {
  const day = S.days[today()];
  if (!day || !Array.isArray(day.water)) return;
  day.water = day.water.filter((x) => x.id !== id); day.u = Date.now(); commit();
}
function editWaterModal(id) {
  const day = S.days[today()], rec = day && day.water && day.water.find((x) => x.id === id);
  if (!rec) return;
  openModal(`<form id="wEditForm" style="display:flex;flex-direction:column;gap:12px"><h2 class="caps">Edit drink</h2><label class="f">Amount (ml)<input id="wEditMl" inputmode="numeric" value="${rec.ml}"></label><div class="grid2"><button type="button" data-act="close">Cancel</button><button class="main">Save</button></div></form>`, "Edit drink");
  $("wEditForm").onsubmit = (ev) => {
    ev.preventDefault();
    const v = Math.round(num($("wEditMl").value));
    if (!(v > 0 && v <= 5000)) return;
    rec.ml = v; day.u = Date.now(); closeModal(); commit(); checkLevel();
  };
}
function customWaterModal() {
  openModal(`<form id="wCustForm" style="display:flex;flex-direction:column;gap:12px"><h2 class="caps">Add custom water</h2><label class="f">Amount (ml)<input id="wCustMl" inputmode="numeric" placeholder="e.g. 400"></label><div class="grid2"><button type="button" data-act="close">Cancel</button><button class="main">Add</button></div></form>`, "Custom water");
  $("wCustForm").onsubmit = (ev) => {
    ev.preventDefault();
    const v = Math.round(num($("wCustMl").value));
    if (!(v > 0 && v <= 5000)) return;
    closeModal(); addWater(v);
  };
}
function lastKg(id) {
  const t = today();
  for (const [k, d] of entries().reverse()) if (k < t && d.kg && d.kg[id] > 0 && ((d.done || {})[id] || []).some(Boolean)) return { k, kg: d.kg[id] };
  return null;
}
const startKg = (e) => { const l = lastKg(e.id); return l ? l.kg : e.kg || 0; };
function moveEx(id, d) {
  const e = S.exercises.find((x) => x.id === id), list = live(S.exercises).filter((x) => x.sec === e.sec).sort((a, b) => a.ord - b.ord);
  const i = list.indexOf(e), j = i + d; if (j < 0 || j >= list.length) return;
  list.splice(i, 1); list.splice(j, 0, e);
  list.forEach((x, n) => { if (x.ord !== n + 1) { x.ord = n + 1; x.u = Date.now(); } });
  refreshToday(); commit();
}
async function remove(kind, id) {
  const list = kind === "ex" ? S.exercises : S.foods, x = list.find((y) => y.id === id);
  if (!x || !(await ask("Delete " + x.name + "? Past days keep their records.", "Delete"))) return;
  x.del = true; x.u = Date.now(); refreshToday(); commit();
}

/* ---------- modal and menu ---------- */
let modalDone = null, backTo = null;
function openModal(html, label) {
  if ($("modal").hidden) backTo = document.activeElement;
  $("modalBody").innerHTML = html; $("modal").setAttribute("aria-label", label || "Message"); $("modal").hidden = false; $("modal").scrollTop = 0;
  const b = $("modalBody").querySelector("button,input,a"); if (b) b.focus({ preventScroll: true });
}
function closeModal(v) {
  if ($("modal").hidden) return;
  $("modal").hidden = true; const d = modalDone; modalDone = null;
  if (backTo && backTo.isConnected) backTo.focus({ preventScroll: true });
  if (d) d(v === true);
}
const ask = (text, yes, no = "Cancel") => new Promise((res) => {
  openModal(`<div>${esc(text)}</div><div class="grid2"><button data-act="close">${esc(no)}</button><button class="main" data-act="yes">${esc(yes)}</button></div>`, "Confirm");
  modalDone = res;
});
function menu(open) { $("drawer").hidden = !open; $("menuBtn").setAttribute("aria-expanded", String(open)); (open ? $("menuX") : $("menuBtn")).focus({ preventScroll: true }); }
$("menuBtn").onclick = () => menu(true);
$("menuX").onclick = $("menuShut").onclick = () => menu(false);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("modal").hidden) { if (S.profile.set) closeModal(); } else if (!$("drawer").hidden) menu(false); } });

/* ---------- pages ---------- */
let range = 7, tab = "food", wTab = "today", wRange = "day";
const pct = (x) => Math.max(0, Math.min(100, Math.floor(x * 100 + 1e-6)));
const bar = (x, c = "") => `<div class="bar ${c}"><i style="width:${pct(x)}%"></i></div>`;
function put(name, html) {
  const el = view(name), a = document.activeElement;
  if (a && (a.tagName === "INPUT" || a.tagName === "SELECT") && el.contains(a)) return; // never redraw under someone typing
  const key = a && el.contains(a) && a.dataset.key;
  el.innerHTML = html;
  if (key) { const b = el.querySelector(`[data-key="${CSS.escape(key)}"]`); if (b) b.focus({ preventScroll: true }); }
}
const here = () => { const [v, id] = location.hash.slice(1).split("/"); return { v: view(v || "none") ? v : "status", id: id ? decodeURIComponent(id) : "" }; };
function render() {
  if (!ready) return;
  const { v } = here();
  if (v === "status") drawStatus(); else if (v === "quest") drawQuest(); else if (v === "water") drawWater(); else if (v === "log") drawLog();
  else if (v === "exercises") drawExercises(); else if (v === "foods") drawFoods(); else if (v === "progress") drawProgress(); else if (v === "me") drawMe();
  const bg = S.profile.bg; if (bg) loadPic(bg);
  $("bg").style.backgroundImage = bg && urls[bg] ? `linear-gradient(rgba(2,5,13,.6),rgba(2,5,13,.85)),url("${urls[bg]}")` : "";
  showBanner();
}
const todayScore = () => score({ ...(S.days[today()] || { items: {}, done: {}, water: [] }), t: targets() }, snapEx(today()), today());
function drawStatus() {
  const P = S.profile, L = levelInfo(), s = todayScore(), w = weights(), t = targets();
  const mon = new Date(); mon.setHours(12, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  let gym = 0, did = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon); d.setDate(d.getDate() + i); const k = keyOf(d), day = S.days[k], wo = k < today() && day ? day.wo || [] : snapEx(k);
    if (wo.length) { gym++; if (wo.every((e) => setsDone(day, e) >= e.sets)) did++; }
  }
  const tiles = [["Rank", rank(L.level)], ["Full quests", L.full], ["Weight", (w.length ? w[w.length - 1][1] : P.weight0) + " kg"], ["Height", P.height + " cm"], ["Daily food target", fmt(t.k) + " · " + t.p + " g"], ["Workouts this week", did + " of " + gym]];
  put("status", `<div class="panel">
<div class="row" style="align-items:flex-end"><div class="grow"><span class="mute">Player</span><span class="big">${esc(P.name.toUpperCase())}</span></div><div style="text-align:right"><div class="mute">Level</div><div id="level" style="font:700 60px/1 var(--head);color:var(--accent);text-shadow:0 0 16px var(--edge)">${L.level}</div></div></div>
<div class="row"><strong>Level up bar</strong><strong id="xp">${fmt(L.left)} / ${fmt(L.need)} XP</strong></div>${bar(L.left / L.need, "xp")}
<div class="row"><span>Food quest today</span><span>${pct(s.food)}%</span></div>${bar(s.food)}
<div class="row"><span>Workout quest today</span><span>${s.work === null ? "Rest day" : pct(s.work) + "%"}</span></div>${bar(s.work === null ? 0 : s.work, "pro")}
<div class="row"><span>Water quest today</span><span>${fmt(s.wMl)} / ${fmt(s.wTarget)} ml (${pct(s.wRatio)}%)</span></div>${bar(s.wRatio, "water")}
<div class="mute">Full quest = 100 XP · Daily water goal = +20 Bonus XP.</div></div>
<div style="font-size:14px">Each level needs 10% more XP</div>
<div class="grid4">${[0, 1, 2, 3].map((i) => `<div style="padding:8px 2px;text-align:center;background:var(--well);border:1px solid var(--field)"><div style="font-size:13px;color:var(--mute)">Lv ${L.level + i} → ${L.level + i + 1}</div><div style="font:700 19px var(--head)">${fmt(need(L.level + i))} XP</div></div>`).join("")}</div>
<div class="grid2">${tiles.map(([a, b]) => `<div class="panel" style="gap:0;padding:10px 12px"><span class="mute">${a}</span><span class="big" style="font-size:23px">${esc(b)}</span></div>`).join("")}</div>`);
}
function drawQuest() {
  const k = today(), day = S.days[k], s = todayScore();
  const head = `<div class="panel"><div class="row"><strong>Full quest, ${esc(nice(k))}</strong><span class="big" style="color:var(--accent)" id="dayXp">${s.baseXp} / 100 XP${s.wXp ? " +" + s.wXp : ""}</span></div>${bar(s.baseXp / 100, "xp")}<div class="mute">${s.baseXp >= 100 ? "Full quest complete." : s.work === null ? "Rest day: the food quest alone earns 100 XP." : "Complete both parts to earn 100 XP."}</div></div>
<div class="grid2"><button class="tab" data-act="tab" data-v="food" data-key="t1" aria-pressed="${tab === "food"}"><span>Food quest</span><span>${s.food >= 1 ? "✓ Complete" : pct(s.food) + "% done"}</span></button><button class="tab" data-act="tab" data-v="work" data-key="t2" aria-pressed="${tab === "work"}"><span>Workout quest</span><span>${s.work === null ? "Rest day" : s.work >= 1 ? "✓ Complete" : pct(s.work) + "% done"}</span></button></div>`;
  let body;
  if (tab === "food") {
    const plan = planFood(k), extra = S.foods.filter((f) => !plan.includes(f) && day && day.items[f.id] && units(day.items[f.id]) > 0);
    body = `<div class="grid2"><div class="f"><span>${fmt(s.sum.k)} of ${fmt(s.t.k)} kcal</span>${bar(s.cal)}</div><div class="f"><span>${fmt(s.sum.p)} of ${s.t.p} g protein</span>${bar(s.pro, "pro")}</div></div>
<div class="panel list">${[...plan, ...extra].map((f, i) => {
      const it = day && day.items[f.id], n = it ? units(it) : 0, many = f.ch && f.ch.length;
      const sub = it && it.picks && it.picks.length ? it.picks.map((c) => `${esc(c.name)}, ${fmt(c.k)} kcal, ${fmt(c.p)} g`).join("<br>") : many && !n ? "Tap + to choose" : `${fmt((it || f).k)} kcal · ${fmt((it || f).p)} g protein`;
      return `<div class="item"><span class="grow"><strong style="font-size:15px">${i + 1}. ${esc(f.name)}</strong><span class="mute"${many ? ' style="color:var(--accent)"' : ""}>${sub}</span></span><button class="step" data-act="add" data-id="${esc(f.id)}" data-d="-1" data-key="m-${esc(f.id)}" aria-label="Remove one ${esc(f.name)}">−</button><span class="qty">${n}</span><button class="step" data-act="add" data-id="${esc(f.id)}" data-d="1" data-key="p-${esc(f.id)}" aria-label="Add one ${esc(f.name)}">+</button></div>`;
    }).join("") || '<div class="item">No foods planned today.</div>'}</div><a class="btn" href="#foods">Add another food</a>`;
  } else {
    const plan = planEx(k), card = (e, i) => {
      const last = e.sec === "main" ? lastKg(e.id) : null, kg = day && day.kg && day.kg[e.id] !== undefined ? day.kg[e.id] : startKg(e);
      return `<div class="ex"><button class="pic" data-act="zoom" data-id="${esc(e.id)}" data-key="z-${esc(e.id)}" aria-label="Show ${esc(e.name)} bigger">${picHtml(e.img, e.id)}</button><div class="grow" style="gap:7px"><h3>${i + 1}. ${esc(e.name)}</h3><span class="mute">${e.sets} ${e.sets === 1 ? "set" : "sets"} × ${e.amt} ${e.unit === "sec" ? "sec" : "reps"}</span>${e.sec === "main" ? `<label class="kg"><input inputmode="decimal" data-kg="${esc(e.id)}" value="${kg}" aria-label="Weight for ${esc(e.name)} in kg"> kg</label>${last ? `<span class="mute">Last: ${last.kg} kg, ${esc(nice(last.k))}</span>` : ""}` : ""}<div class="sets">${Array.from({ length: e.sets }, (_, j) => { const on = !!(((day && day.done) || {})[e.id] || [])[j]; return `<button data-act="set" data-id="${esc(e.id)}" data-i="${j}" data-key="s-${esc(e.id)}-${j}" aria-pressed="${on}" aria-label="${esc(e.name)}, set ${j + 1}">${on ? "✓ " : ""}Set ${j + 1}</button>`; }).join("")}</div></div></div>`;
    };
    const w = plan.filter((e) => e.sec === "warmup"), st = plan.filter((e) => e.sec === "stretch"), m = plan.filter((e) => e.sec === "main");
    const fin = (a) => a.filter((e) => setsDone(day, e) >= e.sets).length;
    body = !plan.length ? '<div class="panel quiet"><h2>Rest day</h2><div class="mute">No exercises are planned today. Eat well and sleep.</div></div>'
      : `<div class="panel" style="padding-bottom:4px;gap:4px"><div class="row"><h2 class="caps">Warmup</h2><span class="mute">${fin([...w, ...st])} of ${w.length + st.length} exercises</span></div>${w.map(card).join("")}${st.length ? `<h3 style="padding-top:12px;color:var(--accent)">Stretching</h3>${st.map((e, i) => card(e, w.length + i)).join("")}` : ""}${w.length + st.length ? "" : '<div class="mute" style="padding:8px 0 12px">No warmup exercises today.</div>'}</div>
<div class="panel${m.length ? "" : " quiet"}" style="gap:4px"><div class="row"><h2 class="caps">Main</h2><span class="mute">${m.length ? fin(m) + " of " + m.length + " exercises" : k < "2027-01-08" ? "Starts 8 Jan" : ""}</span></div>${m.map(card).join("") || '<div class="mute">No main exercises yet. Add them with sets, reps and weight.</div>'}</div>`;
    body += '<a class="btn main" href="#ex">+ Add exercise</a>';
  }
  put("quest", head + body);
}

/* ---------- Water view (v1.6) ---------- */
function drawWater() {
  const k = today(), day = S.days[k], C = wCfg(), info = waterTargetInfo(k);
  const ml = waterTotal(day), ratio = info.total > 0 ? ml / info.total : 0, p = pct(ratio), done = ml >= info.total && info.total > 0;
  const streak = waterStreak(), sched = nextWaterSlot();
  const subtabs = `<div class="grid3 w-subtabs">
    <button data-act="wtab" data-v="today" data-key="wt-today" aria-pressed="${wTab === "today"}">Today</button>
    <button data-act="wtab" data-v="history" data-key="wt-hist" aria-pressed="${wTab === "history"}">History</button>
    <button data-act="wtab" data-v="setup" data-key="wt-setup" aria-pressed="${wTab === "setup"}">Setup</button>
  </div>`;

  let body = "";
  if (wTab === "today") {
    const waveH = Math.min(100, Math.max(8, Math.round(ratio * 100)));
    const logs = (day && Array.isArray(day.water) ? day.water : []);
    body = `
    <div class="panel w-hero">
      <div class="w-wave-wrap"><div class="w-fill" style="height:${waveH}%"><div class="w-wave"></div><div class="w-wave w2"></div></div></div>
      <div class="row">
        <span class="w-badge">🔥 ${streak}-day streak</span>
        <span class="w-badge${done ? " done" : ""}">${done ? "✓ Goal Hit · Bonus Hydration" : "+20 Bonus XP at 100%"}</span>
      </div>
      <div style="text-align:center;padding:12px 0">
        <div class="w-num">${fmt(ml)}<small>ml</small></div>
        <div class="mute" style="color:var(--ink)">Target: <strong>${fmt(info.total)} ml</strong> (${p}%)</div>
        ${info.workout ? `<div class="mute" style="color:var(--pro);margin-top:4px">⚡ Workout day boost: +${fmt(info.workout)} ml included</div>` : `<div class="mute" style="margin-top:4px">Rest day base target · Log a workout to boost +${fmt(C.workoutBonus)} ml</div>`}
      </div>
      <div class="row" style="font-size:13px;background:rgba(2,5,13,.65);padding:8px 10px;border:1px solid var(--field)">
        <span class="mute">Next drink</span>
        <strong style="color:var(--pro)">${esc(sched.leftText)}</strong>
      </div>
    </div>

    <div class="grid3">
      ${C.cups.map((c, i) => `<button class="w-cup" data-act="wadd" data-ml="${c}" data-key="wc-${i}"><strong>+${c} ml</strong><span>Cup ${i + 1}</span></button>`).join("")}
    </div>
    <div class="grid2">
      <button class="main" data-act="wcustom" data-key="w-cust">+ Custom ml</button>
      <button class="dim" data-act="wundo" data-key="w-undo" ${logs.length ? "" : "disabled"}>Undo last</button>
    </div>

    <div class="panel" style="gap:6px">
      <div class="row"><h2 class="caps">Today's schedule</h2><span class="mute">${C.smartSkip ? "Smart Skip ON" : "Smart Skip OFF"}</span></div>
      ${sched.slots.map((s) => `<div class="w-slot${s.isNext ? " next" : s.skipped ? " skip" : s.past ? " past" : ""}">
        <span>${esc(s.label)}</span>
        <strong>${fmtMin(s.min)}${s.isNext ? " · NEXT" : s.skipped ? " · SKIPPED" : ""}</strong>
      </div>`).join("")}
      <div class="mute">Keeps reminding until bedtime (${fmtMin(toMin(C.sleep))}) even after hitting 100%.</div>
    </div>`;
  } else if (wTab === "history") {
    const logs = (day && Array.isArray(day.water) ? day.water : []).slice().reverse();
    let chart = "", avgTxt = "";
    const W = 320, H = 140;
    if (wRange === "day") {
      const bins = [0, 0, 0, 0, 0, 0]; // 0-4, 4-8, 8-12, 12-16, 16-20, 20-24
      for (const r of (day && day.water) || []) { const h = new Date(r.ts).getHours(); bins[Math.min(5, Math.floor(h / 4))] += r.ml; }
      const max = Math.max(600, ...bins) * 1.15, st = W / 6, y = (v) => H - (v / max) * H;
      const lbls = ["0-4", "4-8", "8-12", "12-16", "16-20", "20-24"];
      chart = `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Hourly water intake today">${bins.map((v, i) => `<rect x="${i * st + st * 0.16}" y="${y(v)}" width="${st * 0.68}" height="${H - y(v)}" fill="#4CC3FF"><title>${lbls[i]}h: ${fmt(v)} ml</title></rect><text x="${i * st + st / 2}" y="${H + 14}" text-anchor="middle" font-size="11" fill="#93B4DA">${lbls[i]}</text>`).join("")}</svg>`;
      avgTxt = `Today: ${fmt(ml)} / ${fmt(info.total)} ml`;
    } else {
      const n = wRange === "week" ? 7 : 30, vals = [];
      for (let i = n - 1; i >= 0; i--) { const dk = daysAgo(i); vals.push([dk, waterTotal(S.days[dk])]); }
      const have = vals.filter((v) => v[1] > 0).map((v) => v[1]);
      const max = Math.max(info.total, ...have, 1000) * 1.1, st = W / n, y = (v) => H - (v / max) * H;
      chart = `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Water intake for the last ${n} days">${vals.map(([dk, v], i) => `<rect x="${i * st + st * 0.14}" y="${y(v)}" width="${st * 0.72}" height="${H - y(v)}" fill="#4CC3FF"><title>${dk}: ${fmt(v)} ml</title></rect>${n === 7 || i % 7 === 1 ? `<text x="${i * st + st / 2}" y="${H + 14}" text-anchor="middle" font-size="11" fill="#93B4DA">${n === 7 ? DAYS[dateOf(dk).getDay()] : dateOf(dk).getDate()}</text>` : ""}`).join("")}<line x1="0" x2="${W}" y1="${y(info.total)}" y2="${y(info.total)}" stroke="#8FE3FF" stroke-width="1.5" stroke-dasharray="5 4"/></svg>`;
      avgTxt = have.length ? `Average: ${fmt(avg(have))} ml` : "No logs in this period yet";
    }
    body = `
    <div class="grid3">
      <button data-act="wrange" data-v="day" data-key="wr-d" aria-pressed="${wRange === "day"}">Day</button>
      <button data-act="wrange" data-v="week" data-key="wr-w" aria-pressed="${wRange === "week"}">Week</button>
      <button data-act="wrange" data-v="month" data-key="wr-m" aria-pressed="${wRange === "month"}">Month</button>
    </div>
    <div class="panel">
      <div class="row"><h2 class="caps">Intake chart</h2><span class="mute">${esc(avgTxt)}</span></div>
      ${chart}
      ${wRange !== "day" ? '<div class="mute">Dashed line is your current daily target.</div>' : ""}
    </div>
    <div class="panel list">
      <div class="row" style="padding:10px 0 4px"><h2 class="caps">Today's records</h2><span class="mute">${logs.length} ${logs.length === 1 ? "drink" : "drinks"}</span></div>
      ${logs.map((r) => {
        const tm = new Date(r.ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
        return `<div class="item"><span class="grow"><strong>${fmt(r.ml)} ml</strong><span class="mute">${esc(tm)}</span></span><button class="small" data-act="wedit" data-id="${esc(r.id)}" aria-label="Edit ${r.ml} ml">Edit</button><button class="small dim" data-act="wdel" data-id="${esc(r.id)}" aria-label="Delete ${r.ml} ml">Del</button></div>`;
      }).join("") || '<div class="item mute">No drinks logged today yet.</div>'}
    </div>`;
  } else {
    body = `
    <form class="panel" id="wSetupForm" novalidate>
      <h2 class="caps">Auto-Target Calculator</h2>
      <div class="mute">Uses your profile weight (${avgWeight().toFixed(1)} kg) & age (${S.profile.age}).</div>
      <div class="grid2">
        <label class="f">Gender<select id="wsGender"><option value="male"${C.gender === "male" ? " selected" : ""}>Male</option><option value="female"${C.gender === "female" ? " selected" : ""}>Female</option></select></label>
        <label class="f">Climate<select id="wsClimate"><option value="hot"${C.climate === "hot" ? " selected" : ""}>Hot / Humid</option><option value="moderate"${C.climate === "moderate" ? " selected" : ""}>Moderate</option><option value="cold"${C.climate === "cold" ? " selected" : ""}>Cold</option></select></label>
      </div>
      <div class="grid2">
        <label class="f">Workout boost (ml)<input id="wsWorkout" inputmode="numeric" value="${C.workoutBonus}"></label>
        <label class="f">Manual base (blank=auto)<input id="wsManual" inputmode="numeric" value="${C.manual || ""}" placeholder="${baseWaterTarget()}"></label>
      </div>
      <div class="mute">Rest day: <strong>${fmt(baseWaterTarget())} ml</strong> · Workout day: <strong>${fmt(baseWaterTarget() + Number(C.workoutBonus || 0))} ml</strong></div>

      <h2 class="caps" style="padding-top:8px">Meal-Aware Schedule</h2>
      <div class="grid2">
        <label class="f">Wake up<input type="time" id="wsWake" value="${esc(C.wake)}"></label>
        <label class="f">Breakfast<input type="time" id="wsBf" value="${esc(C.breakfast)}"></label>
      </div>
      <div class="grid2">
        <label class="f">Lunch<input type="time" id="wsLunch" value="${esc(C.lunch)}"></label>
        <label class="f">Dinner<input type="time" id="wsDinner" value="${esc(C.dinner)}"></label>
      </div>
      <div class="grid2">
        <label class="f">Bedtime<input type="time" id="wsSleep" value="${esc(C.sleep)}"></label>
        <label class="f">Smart Skip<select id="wsSkip"><option value="1"${C.smartSkip ? " selected" : ""}>On</option><option value="0"${!C.smartSkip ? " selected" : ""}>Off</option></select></label>
      </div>

      <h2 class="caps" style="padding-top:8px">Quick-Add Cups (ml)</h2>
      <div class="grid3">
        <label class="f">Cup 1<input id="wsCup0" inputmode="numeric" value="${C.cups[0]}"></label>
        <label class="f">Cup 2<input id="wsCup1" inputmode="numeric" value="${C.cups[1]}"></label>
        <label class="f">Cup 3<input id="wsCup2" inputmode="numeric" value="${C.cups[2]}"></label>
      </div>
      <button class="main">Save water settings</button>
      <div class="mute" id="wsMsg" role="status"></div>
    </form>`;
  }
  put("water", subtabs + body);
  if (wTab === "setup" && $("wSetupForm")) {
    $("wSetupForm").onsubmit = (ev) => {
      ev.preventDefault(); if (!ready) return;
      const wb = Math.max(0, Math.min(3000, Math.round(num($("wsWorkout").value) || 0)));
      const manRaw = $("wsManual").value.trim(), man = manRaw ? Math.round(num(manRaw)) : null;
      if (man !== null && !(man >= 500 && man <= 8000)) { $("wsMsg").textContent = "Manual base must be 500 to 8000 ml (or blank for auto)."; return; }
      const cups = [0, 1, 2].map((i) => Math.round(num($("wsCup" + i).value)));
      if (cups.some((c) => !(c >= 50 && c <= 2000))) { $("wsMsg").textContent = "Cup sizes must be 50 to 2000 ml."; return; }
      S.profile.water = {
        gender: $("wsGender").value === "female" ? "female" : "male",
        climate: ["hot", "moderate", "cold"].includes($("wsClimate").value) ? $("wsClimate").value : "hot",
        workoutBonus: wb,
        manual: man,
        wake: $("wsWake").value || DEFAULT_WATER.wake,
        breakfast: $("wsBf").value || DEFAULT_WATER.breakfast,
        lunch: $("wsLunch").value || DEFAULT_WATER.lunch,
        dinner: $("wsDinner").value || DEFAULT_WATER.dinner,
        sleep: $("wsSleep").value || DEFAULT_WATER.sleep,
        smartSkip: $("wsSkip").value === "1",
        cups
      };
      S.profile.u = Date.now();
      refreshToday(); commit();
      if ($("wsMsg")) $("wsMsg").textContent = "Water settings saved.";
    };
  }
}

function drawLog() {
  const past = entries().filter(([k]) => k < today()).reverse().slice(0, 90);
  put("log", past.map(([k, d]) => {
    const s = score(d, null, k), its = Object.entries(d.items).filter(([, i]) => units(i) > 0);
    const ate = its.map(([, i]) => [i.n ? `${esc(i.name)} × ${i.n}` : "", ...(i.picks || []).map((c) => esc(c.name))].filter(Boolean).join(", "));
    const skipped = (d.plan || []).filter((f) => !(d.items[f.id] && units(d.items[f.id]) > 0)).map((f) => esc(f.name));
    const wo = (d.wo || []).map((e) => { const n = setsDone(d, e), kg = (d.kg || {})[e.id]; return `${esc(e.name)} ${n}/${e.sets}${n && kg > 0 ? " at " + kg + " kg" : ""}`; });
    return `<div class="panel" style="gap:5px"><div class="row"><h2>${esc(nice(k))}</h2><strong style="color:var(--accent)">${s.xp} XP</strong></div><div>${fmt(s.sum.k)} kcal · ${fmt(s.sum.p)} g protein${s.wMl ? " · " + fmt(s.wMl) + " ml water" : ""}${d.w ? " · " + d.w + " kg" : ""}</div><div class="mute">Ate: ${ate.join(", ") || "nothing logged"}</div>${skipped.length ? `<div class="mute">Skipped: ${skipped.join(", ")}</div>` : ""}<div style="font-size:14px;color:var(--pro)">Workout: ${wo.length ? wo.join(", ") : "rest day"}</div></div>`;
  }).join("") || '<div class="panel quiet">No past days yet. Tomorrow you will see today here.</div>');
}
function drawExercises() {
  const list = (sec) => live(S.exercises).filter((e) => e.sec === sec).sort((a, b) => a.ord - b.ord);
  const rows = (a) => a.map((e, i) => `<div class="item" style="flex-direction:column;align-items:stretch"><div class="grow" style="flex:none"><h3>${esc(e.name)}</h3><span class="mute">${e.sets} × ${e.amt} ${e.unit === "sec" ? "sec" : "reps"}${e.sec === "main" && e.kg ? " · " + e.kg + " kg" : ""} · ${esc(dayNames(e.days))}</span></div><div style="display:grid;grid-template-columns:44px 44px 1fr 1fr;gap:8px"><button class="dim step" data-act="move" data-id="${esc(e.id)}" data-d="-1" data-key="u-${esc(e.id)}" aria-label="Move ${esc(e.name)} up" ${i ? "" : "disabled"}>↑</button><button class="dim step" data-act="move" data-id="${esc(e.id)}" data-d="1" data-key="d-${esc(e.id)}" aria-label="Move ${esc(e.name)} down" ${i < a.length - 1 ? "" : "disabled"}>↓</button><a class="btn" href="#ex/${esc(e.id)}" aria-label="Edit ${esc(e.name)}">Edit</a><button data-act="del" data-kind="ex" data-id="${esc(e.id)}" aria-label="Delete ${esc(e.name)}">Delete</button></div></div>`).join("");
  const w = list("warmup"), s = list("stretch"), m = list("main");
  put("exercises", `<a class="btn main" href="#ex">+ Add exercise</a><div class="panel" style="gap:4px"><div class="row"><h2 class="caps">Warmup</h2><span class="mute">${w.length + s.length} saved</span></div>${rows(w)}${s.length ? `<h3 style="padding-top:12px;color:var(--accent)">Stretching</h3>${rows(s)}` : ""}${w.length + s.length ? "" : '<div class="mute">Nothing here yet.</div>'}</div><div class="panel${m.length ? "" : " quiet"}" style="gap:4px"><div class="row"><h2 class="caps">Main</h2><span class="mute">${m.length} saved</span></div>${rows(m) || '<div class="mute">Add main exercises here when you start lifting.</div>'}</div><div class="mute">Deleting an exercise keeps its past records.</div>`);
}
function drawFoods() {
  const plan = planFood(today());
  put("foods", `<a class="btn main" href="#food">+ Add food</a><div class="panel list"><h2 class="caps" style="padding:10px 0 4px">Saved foods</h2>${live(S.foods).map((f) => {
    const c = f.ch && f.ch.length ? f.ch.map((x) => x.k) : null;
    return `<div class="item wrap"><span class="grow"><strong style="font-size:15px">${esc(f.name)}</strong><span class="mute">${c ? `<span style="color:var(--accent)">${c.length} ${c.length === 1 ? "choice" : "choices"} · ${fmt(Math.min(...c))} to ${fmt(Math.max(...c))} kcal</span>` : `${fmt(f.k)} kcal · ${fmt(f.p)} g`}<br>${esc(dayNames(f.days))}</span></span>${plan.includes(f) ? "" : `<button class="small" data-act="addNow" data-id="${esc(f.id)}" data-key="a-${esc(f.id)}" aria-label="Add ${esc(f.name)} to today">Add</button>`}<a class="btn small" href="#food/${esc(f.id)}" aria-label="Edit ${esc(f.name)}">Edit</a><button class="small" data-act="del" data-kind="food" data-id="${esc(f.id)}" aria-label="Delete ${esc(f.name)}">Delete</button></div>`;
  }).join("")}</div><div class="mute">Food values are estimates, so edit them to match your portions. Deleting a food keeps its past records.</div>`);
}
function weekRate() {
  const w = weights(), a = daysAgo(6), b = daysAgo(13);
  const now = w.filter(([k]) => k >= a).map((x) => x[1]), before = w.filter(([k]) => k >= b && k < a).map((x) => x[1]);
  return now.length >= 3 && before.length >= 3 ? avg(now) - avg(before) : null;
}
function drawProgress() {
  const t = targets(), vals = [];
  for (let i = range - 1; i >= 0; i--) { const k = daysAgo(i); vals.push([k, totals(S.days[k]).k]); }
  const have = vals.filter((v) => v[1] > 0).map((v) => v[1]), max = Math.max(t.k, ...have) * 1.08, W = 320, H = 140, st = W / range, y = (v) => H - (v / max) * H;
  const cal = `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Calories per day for the last ${range} days">${vals.map(([k, v], i) => `<rect x="${i * st + st * 0.12}" y="${y(v)}" width="${st * 0.76}" height="${H - y(v)}" fill="#2FA8FF"><title>${k}: ${fmt(v)}</title></rect>${range === 7 || i % 7 === 1 ? `<text x="${i * st + st / 2}" y="${H + 14}" text-anchor="middle" font-size="11" fill="#93B4DA">${range === 7 ? DAYS[dateOf(k).getDay()] : dateOf(k).getDate()}</text>` : ""}`).join("")}<line x1="0" x2="${W}" y1="${y(t.k)}" y2="${y(t.k)}" stroke="#8FE3FF" stroke-width="1.5" stroke-dasharray="5 4"/></svg>`;
  const weeks = [];
  for (let i = 7; i >= 0; i--) { const a = weights().filter(([k]) => k >= daysAgo(i * 7 + 6) && k <= daysAgo(i * 7)).map((x) => x[1]); if (a.length) weeks.push([daysAgo(i * 7), avg(a)]); }
  let wt = '<div class="mute">Save your weight in Me to start this chart.</div>';
  if (weeks.length) {
    const lo = Math.min(...weeks.map((w) => w[1])) - 0.5, hi = Math.max(...weeks.map((w) => w[1])) + 0.5, x = (i) => (weeks.length === 1 ? 160 : 24 + (i * 272) / (weeks.length - 1)), yy = (v) => 100 - ((v - lo) / (hi - lo)) * 76;
    wt = `<svg class="chart" viewBox="0 0 320 122" role="img" aria-label="Weekly average weight"><polyline fill="none" stroke="#4CC3FF" stroke-width="2.5" points="${weeks.map((w, i) => x(i) + "," + yy(w[1])).join(" ")}"/>${weeks.map((w, i) => `<circle cx="${x(i)}" cy="${yy(w[1])}" r="4" fill="#8FE3FF"/><text x="${x(i)}" y="${yy(w[1]) - 9}" text-anchor="middle" font-size="11" fill="#E6F4FF">${w[1].toFixed(1)}</text><text x="${x(i)}" y="118" text-anchor="middle" font-size="10" fill="#93B4DA">${dateOf(w[0]).getDate()}/${dateOf(w[0]).getMonth() + 1}</text>`).join("")}</svg>`;
  }
  const r = weekRate();
  put("progress", `<div class="grid2">${[7, 30].map((n) => `<button data-act="range" data-v="${n}" data-key="r${n}" aria-pressed="${range === n}">${n} days</button>`).join("")}</div><div class="panel"><h2>Calories${have.length ? ", average " + fmt(avg(have)) : ""}</h2>${cal}<div class="mute">Dashed line is your current target.</div></div><div class="panel"><h2>Weight, weekly average</h2>${wt}</div><div class="panel quiet mute">${r === null ? "Log your weight at least 3 times a week for two weeks to see your trend." : "Change over the last week: " + (r >= 0 ? "+" : "") + r.toFixed(2) + " kg. " + (r < 0.25 ? "Slower than the 0.25 to 0.5 kg goal." : r > 0.5 ? "Faster than the 0.25 to 0.5 kg goal." : "On track.")}</div>`);
}
function drawMe() {
  const P = S.profile, t = targets(), w = weights();
  $("tNow").textContent = fmt(t.k) + " kcal · " + t.p + " g protein";
  $("tWhy").textContent = P.manual ? "You set these yourself." : "From " + avgWeight().toFixed(1) + " kg (7-day average), " + P.height + " cm, age " + P.age + ", with a bulking surplus. Trend adjustment: " + (P.adjust >= 0 ? "+" : "") + P.adjust + " kcal.";
  for (const [id, v] of [["mw", w.length ? w[w.length - 1][1] : P.weight0], ["mh", P.height], ["ma", P.age], ["mn", P.name], ["tk", t.k], ["tp", t.p]]) if (document.activeElement !== $(id) && !$(id).dataset.typed) $(id).value = v;
  const when = meta.lastSync ? new Date(meta.lastSync).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
  $("driveInfo").textContent = !GOOGLE_CLIENT_ID ? "Not set up yet. Add your Google Client ID in config.js (README, part 2). Until then your data is only on this device."
    : meta.lastSync ? (meta.email ? "Signed in as " + meta.email + ". " : "") + "Last synced " + when + (meta.dirty ? ". You have changes waiting to sync." : ". Everything is saved.")
    : "Sign in to keep your data in your own Drive and open it on any phone or browser.";
  $("driveSync").textContent = meta.lastSync ? "Sync now" : "Sign in with Google";
  $("driveSync").disabled = !GOOGLE_CLIENT_ID || syncing; $("driveOut").disabled = !acct || syncing;
}
const TITLES = { status: "Status", quest: "Daily quest", water: "Water", skincare: "Skincare", log: "Past days", exercises: "Exercises", foods: "Foods", ex: "Add exercise", food: "Add food", progress: "Progress", me: "Me" };
const LINKS = { status: ["#quest", "Today's quest"], quest: ["#log", "Past days"], water: ["#quest", "Today's quest"], skincare: ["#quest", "Today's quest"], log: ["#quest", "‹ Quest"], exercises: ["#quest", "Today"], foods: ["#quest", "Today"], ex: ["#exercises", "‹ Exercises"], food: ["#foods", "‹ Foods"], progress: ["#log", "Past days"], me: ["#status", "Status"] };
function route() {
  const { v, id } = here();
  for (const s of document.querySelectorAll("section[data-view]")) s.hidden = s.dataset.view !== v;
  const on = { log: "quest", ex: "exercises", food: "foods" }[v] || v;
  for (const a of document.querySelectorAll("#drawer nav a")) if (a.hash === "#" + on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  $("title").textContent = id ? TITLES[v].replace("Add", "Edit") : TITLES[v];
  [$("headLink").hash, $("headLink").textContent] = LINKS[v];
  if (!$("drawer").hidden) menu(false);
  window.scrollTo(0, 0);
  if (!ready) return;
  if (v === "ex") openEx(id); if (v === "food") openFood(id);
  render();
}
function showBanner() {
  if (!ready) return;
  const last = Math.max(meta.lastSync, meta.lastBackup), old = Date.now() - (last || meta.firstUse || Date.now()) > 7 * 864e5, onMe = here().v === "me";
  let text = "", btn = "";
  if (storeError) text = "Your last change couldn't be saved on this device. Free some space, then change it again.";
  else if (syncing) text = "";
  else if (GOOGLE_CLIENT_ID && meta.lastSync && meta.dirty && !token && navigator.onLine && !onMe) { text = syncFail || "Saved on this phone. Tap Sync to update Drive."; btn = "sync"; }
  else if (syncFail && !onMe) { text = syncFail; btn = "sync"; }
  else if (old && Object.keys(S.days).length && !onMe) { text = "No backup for over 7 days."; btn = "me"; }
  $("banner").hidden = !text; $("bannerText").textContent = text; $("bannerBtn").hidden = !btn; $("bannerBtn").textContent = btn === "me" ? "Back up" : "Sync"; $("bannerBtn").dataset.do = btn;
}
$("bannerBtn").onclick = () => { if ($("bannerBtn").dataset.do === "me") location.hash = "me"; else sync(true); };

/* ---------- clicks ---------- */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const { act, id } = b.dataset;
  if (act === "close") { closeModal(); return; }
  if (act === "yes") { closeModal(true); return; }
  if (!ready) return;
  if (act === "tab") { tab = b.dataset.v; render(); }
  else if (act === "wtab") { wTab = b.dataset.v; render(); }
  else if (act === "wrange") { wRange = b.dataset.v; render(); }
  else if (act === "wadd") addWater(b.dataset.ml);
  else if (act === "wcustom") customWaterModal();
  else if (act === "wundo") undoWater();
  else if (act === "wedit") editWaterModal(id);
  else if (act === "wdel") delWater(id);
  else if (act === "range") { range = +b.dataset.v; render(); }
  else if (act === "add") addServing(id, +b.dataset.d);
  else if (act === "addNow") { addServing(id, 1); if ($("modal").hidden) { b.isConnected && (b.textContent = "Added"); const n = view("foods").querySelector(`[data-key="a-${CSS.escape(id)}"]`); if (n) n.textContent = "Added"; } }
  else if (act === "pick") pick(id, +b.dataset.i);
  else if (act === "set") tickSet(id, +b.dataset.i);
  else if (act === "move") moveEx(id, +b.dataset.d);
  else if (act === "del") remove(b.dataset.kind, id);
  else if (act === "zoom") { const x = S.exercises.find((y) => y.id === id); openModal(`<h2>${esc(x.name)}</h2><div style="background:var(--well);border:1px solid var(--field)">${picHtml(x.img, x.id).replace("<img ", '<img style="width:100%;max-height:70vh;object-fit:contain;display:block" ')}</div><button data-act="close">Close</button>`, x.name); }
});
document.addEventListener("change", (e) => {
  const id = e.target.dataset && e.target.dataset.kg; if (!id || !ready) return;
  const v = num(e.target.value); e.target.blur();
  if (v >= 0 && v <= 500) { editDay(today()).kg[id] = v; commit(); } else render();
});
document.addEventListener("focusout", (e) => { if (e.target.dataset && e.target.dataset.kg) setTimeout(render, 0); });
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.kg) e.target.blur(); });

/* ---------- forms ---------- */
const segSet = (box, v) => { for (const b of $(box).children) b.setAttribute("aria-pressed", String(b.dataset.v === String(v))); };
const segGet = (box) => { const b = [...$(box).children].find((x) => x.getAttribute("aria-pressed") === "true"); return b ? b.dataset.v : ""; };
const segOn = (box, fn) => $(box).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { segSet(box, b.dataset.v); if (fn) fn(b.dataset.v); } });
for (const id of ["exDays", "fdDays"]) {
  $(id).innerHTML = WEEK.map((d) => `<button type="button" data-v="${d}" aria-pressed="false">${DAYS[d]}</button>`).join("");
  $(id).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); });
}
const setDays = (id, a) => { for (const b of $(id).children) b.setAttribute("aria-pressed", String(a.includes(+b.dataset.v))); };
const getDays = (id) => [...$(id).children].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => +b.dataset.v);

let exId = "", exImg; // exImg: undefined = keep, null = remove, Blob = new
const exSecUi = (v) => { $("exKgBox").hidden = v !== "main"; };
const exUnitUi = (v) => { $("exAmtL").textContent = v === "sec" ? "Seconds per set" : "Reps per set"; };
segOn("exSec", exSecUi); segOn("exUnit", exUnitUi);
let formUrl = "";
function drawFormPic() {
  const e = S.exercises.find((x) => x.id === exId);
  if (exImg) { if (!formUrl) formUrl = URL.createObjectURL(exImg); $("exPic").innerHTML = `<img src="${formUrl}" alt="Chosen image">`; }
  else $("exPic").innerHTML = picHtml(exImg === undefined && e ? e.img : null, exId);
}
function openEx(id) {
  const e = S.exercises.find((x) => x.id === id && !x.del) || { sec: "warmup", name: "", sets: 2, amt: 10, unit: "reps", kg: "", days: [1, 3, 5] };
  exId = e.id || ""; exImg = undefined; if (formUrl) URL.revokeObjectURL(formUrl); formUrl = "";
  segSet("exSec", e.sec); exSecUi(e.sec); segSet("exUnit", e.unit); exUnitUi(e.unit); setDays("exDays", e.days);
  $("exName").value = e.name; $("exSets").value = e.sets; $("exAmt").value = e.amt; $("exKg").value = e.kg || ""; $("exMsg").textContent = "";
  drawFormPic();
}
$("exFile").onchange = async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
  try { const b = await readImage(f, 900); if (formUrl) URL.revokeObjectURL(formUrl); formUrl = ""; exImg = b; $("exMsg").textContent = ""; drawFormPic(); } catch (e) { $("exMsg").textContent = e.message; }
};
$("exPicDel").onclick = () => { if (formUrl) URL.revokeObjectURL(formUrl); formUrl = ""; exImg = null; drawFormPic(); };
$("exForm").onsubmit = async (ev) => {
  ev.preventDefault(); if (!ready) return;
  const name = $("exName").value.trim(), sec = segGet("exSec"), sets = num($("exSets").value), amt = num($("exAmt").value), kg = sec === "main" && $("exKg").value.trim() ? num($("exKg").value) : 0, days = getDays("exDays");
  const bad = !name ? "Enter the exercise name." : !(Number.isInteger(sets) && sets >= 1 && sets <= 10) ? "Sets must be 1 to 10." : !(Number.isInteger(amt) && amt >= 1 && amt <= 3600) ? "Enter the reps or seconds as a whole number." : !(kg >= 0 && kg <= 500) ? "Weight must be 0 to 500 kg." : !days.length ? "Choose at least one day." : "";
  if (bad) { $("exMsg").textContent = bad; return; }
  let e = S.exercises.find((x) => x.id === exId), img = e ? e.img : null;
  if (exImg === null) img = null;
  if (exImg) { img = newId("img"); try { await dbSet("media", img, exImg); } catch (x) { $("exMsg").textContent = "The image couldn't be saved. Your phone may be low on space."; return; } }
  if (!e) { e = { id: newId("e") }; S.exercises.push(e); }
  if (e.sec !== sec) e.ord = 1 + Math.max(0, ...live(S.exercises).filter((x) => x !== e && x.sec === sec).map((x) => x.ord));
  Object.assign(e, { name, sec, sets, amt, unit: segGet("exUnit"), kg, days, img, u: Date.now() });
  refreshToday(); commit(); location.hash = "exercises"; checkLevel();
};

let fdId = "";
const fdTypeUi = (v) => { $("fdOne").hidden = v === "many"; $("fdMany").hidden = v !== "many"; if (v === "many" && !$("fdRows").children.length) addRow(); };
segOn("fdType", fdTypeUi); segOn("fdPortion");
function addRow(c = { name: "", k: "", p: "" }) {
  const d = document.createElement("div"); d.className = "chrow";
  d.innerHTML = `<input aria-label="Choice name" maxlength="60" value="${esc(c.name)}"><input aria-label="Choice calories" inputmode="decimal" value="${esc(c.k)}"><input aria-label="Choice protein" inputmode="decimal" value="${esc(c.p)}"><button type="button" class="dim" aria-label="Remove choice">×</button>`;
  d.querySelector("button").onclick = () => d.remove(); $("fdRows").append(d); return d;
}
$("fdAddRow").onclick = () => addRow().querySelector("input").focus();
function openFood(id) {
  const f = S.foods.find((x) => x.id === id && !x.del) || { name: "", k: "", p: "", days: [] };
  fdId = f.id || ""; const many = !!(f.ch && f.ch.length);
  $("fdRows").innerHTML = ""; if (many) f.ch.forEach((c) => addRow(c));
  segSet("fdType", many ? "many" : "one"); fdTypeUi(many ? "many" : "one"); segSet("fdPortion", 0); $("fdNow").hidden = !!fdId;
  $("fdName").value = f.name; $("fdK").value = f.k; $("fdP").value = f.p; setDays("fdDays", f.days); $("fdMsg").textContent = "";
}
const okFood = (k, p) => k >= 0 && k <= 5000 && p >= 0 && p <= 300;
$("foodForm").onsubmit = (ev) => {
  ev.preventDefault(); if (!ready) return;
  const name = $("fdName").value.trim(), many = segGet("fdType") === "many"; let k = num($("fdK").value), p = num($("fdP").value), ch = [];
  if (!name) { $("fdMsg").textContent = "Enter the food name."; return; }
  if (many) {
    ch = [...$("fdRows").children].map((r) => { const i = r.querySelectorAll("input"); return { name: i[0].value.trim(), k: num(i[1].value), p: num(i[2].value) }; }).filter((c) => c.name || !Number.isNaN(c.k) || !Number.isNaN(c.p));
    if (!ch.length || ch.some((c) => !c.name || !okFood(c.k, c.p))) { $("fdMsg").textContent = "Give each choice a name, calories (0 to 5000) and protein (0 to 300 g)."; return; }
    k = ch[0].k; p = ch[0].p;
  } else if (!okFood(k, p)) { $("fdMsg").textContent = "Enter calories (0 to 5000) and protein (0 to 300 g)."; return; }
  let f = S.foods.find((x) => x.id === fdId); const isNew = !f;
  if (!f) { f = { id: newId("f") }; S.foods.push(f); }
  Object.assign(f, { name, k, p, days: getDays("fdDays"), u: Date.now() }); if (many) f.ch = ch; else delete f.ch;
  const t = S.days[today()], it = t && t.items[f.id]; if (it) Object.assign(it, { name, k, p });
  refreshToday(); commit();
  const n = isNew ? +segGet("fdPortion") : 0;
  if (n && many) { location.hash = "quest"; tab = "food"; askChoice(f); } else { if (n) addServing(f.id, n); location.hash = "foods"; }
  checkLevel();
};

for (const id of ["mw", "mh", "ma", "mn", "tk", "tp"]) $(id).addEventListener("input", () => { $(id).dataset.typed = "1"; });
const clearTyped = (...ids) => ids.forEach((id) => delete $(id).dataset.typed);
const badBody = (w, h, a) => !(w >= 30 && w <= 250) || !(h >= 120 && h <= 230) || !(a >= 14 && a <= 90);
const BODY_MSG = "Check the numbers: weight in kg, height in cm, age in years.";
function autoAdjust() {
  const P = S.profile;
  if (!P.lastAdjust) { P.lastAdjust = today(); return; }
  if ((dateOf(today()) - dateOf(P.lastAdjust)) / 864e5 < 13.9) return;
  const r = weekRate(); if (r === null) return;
  if (r < 0.25) P.adjust = Math.min(700, P.adjust + 175); else if (r > 0.5) P.adjust = Math.max(-500, P.adjust - 175);
  P.lastAdjust = today();
}
$("checkForm").onsubmit = (e) => {
  e.preventDefault(); if (!ready) return;
  const w = num($("mw").value), h = num($("mh").value), a = num($("ma").value);
  if (badBody(w, h, a)) { $("checkMsg").textContent = BODY_MSG; return; }
  Object.assign(S.profile, { height: h, age: a, name: $("mn").value.trim() || "Player", u: Date.now() });
  editDay(today()).w = w; autoAdjust(); editDay(today());
  clearTyped("mw", "mh", "ma", "mn"); if (document.activeElement) document.activeElement.blur();
  commit(); checkLevel(); $("checkMsg").textContent = "Saved for today.";
};
function retarget(t) { S.profile.manual = t; S.profile.u = Date.now(); refreshToday(); clearTyped("tk", "tp"); if (document.activeElement) document.activeElement.blur(); commit(); checkLevel(); }
$("targetForm").onsubmit = (e) => {
  e.preventDefault(); if (!ready) return;
  const k = num($("tk").value), p = num($("tp").value);
  if (!(k >= 1500 && k <= 6000) || !(p >= 40 && p <= 300)) { $("targetMsg").textContent = "Use 1500 to 6000 kcal and 40 to 300 g protein."; return; }
  retarget({ k: Math.round(k), p: Math.round(p) }); $("targetMsg").textContent = "Your targets are set.";
};
$("tAuto").onclick = () => { if (ready) { retarget(null); $("targetMsg").textContent = "Back to automatic."; } };
$("photo").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !ready) return;
  try { const b = await readImage(f, 1600), id = newId("img"); await dbSet("media", id, b); S.profile.bg = id; S.profile.u = Date.now(); commit(); $("photoMsg").textContent = "Background set."; } catch (x) { $("photoMsg").textContent = x.message || "That photo couldn't be saved."; }
};
$("photoClear").onclick = () => { if (ready) { S.profile.bg = null; S.profile.u = Date.now(); commit(); $("photoMsg").textContent = ""; } };

/* ---------- checking data that comes from a file or Drive ---------- */
const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const okNum = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
const str = (v, n = 80) => String(v === undefined || v === null ? "" : v).slice(0, n);
const okDays = (a) => (Array.isArray(a) ? ALL.filter((d) => a.includes(d)) : []);
const okId = (v) => typeof v === "string" && /^[\w-]{1,40}$/.test(v);
const okTime = (v) => typeof v === "string" && /^\d{2}:\d{2}$/.test(v);
const stamp = (v) => (okNum(v) ? Math.min(v, Date.now()) : 0);
function cleanWaterCfg(w) {
  const o = copy(DEFAULT_WATER);
  if (!isObj(w)) return o;
  if (w.gender === "male" || w.gender === "female") o.gender = w.gender;
  if (["hot", "moderate", "cold"].includes(w.climate)) o.climate = w.climate;
  if (okNum(w.workoutBonus) && w.workoutBonus <= 3000) o.workoutBonus = Math.round(w.workoutBonus);
  if (okNum(w.manual) && w.manual >= 500 && w.manual <= 8000) o.manual = Math.round(w.manual);
  for (const k of ["wake", "breakfast", "lunch", "dinner", "sleep"]) if (okTime(w[k])) o[k] = w[k];
  if (typeof w.smartSkip === "boolean") o.smartSkip = w.smartSkip;
  if (Array.isArray(w.cups) && w.cups.length === 3 && w.cups.every((c) => okNum(c) && c >= 50 && c <= 2000)) o.cups = w.cups.map(Math.round);
  return o;
}
function cleanDay(d) {
  if (!isObj(d) || !isObj(d.items)) return null;
  const o = { items: {}, done: {}, kg: {}, water: [], log: Array.isArray(d.log) ? d.log.filter(Array.isArray).slice(-60) : [], plan: [], wo: [], u: stamp(d.u) };
  for (const [id, i] of Object.entries(d.items)) if (okId(id) && isObj(i) && okNum(i.n) && okNum(i.k) && okNum(i.p)) {
    o.items[id] = { n: i.n, name: str(i.name), k: i.k, p: i.p };
    if (Array.isArray(i.picks)) o.items[id].picks = i.picks.filter((c) => isObj(c) && okNum(c.k) && okNum(c.p)).map((c) => ({ name: str(c.name), k: c.k, p: c.p }));
  }
  if (Array.isArray(d.plan)) o.plan = d.plan.map((f) => (isObj(f) ? { id: str(f.id, 40), name: str(f.name) } : { id: str(f, 40), name: "" }));
  if (Array.isArray(d.wo)) o.wo = d.wo.filter((e) => isObj(e) && okId(e.id) && Number.isInteger(e.sets) && e.sets > 0 && e.sets <= 10).map((e) => ({ id: e.id, name: str(e.name), sec: secs.includes(e.sec) ? e.sec : "warmup", sets: e.sets, amt: okNum(e.amt) ? e.amt : 1, unit: e.unit === "sec" ? "sec" : "reps", kg: okNum(e.kg) ? e.kg : 0 }));
  if (isObj(d.done)) for (const [id, a] of Object.entries(d.done)) if (okId(id) && Array.isArray(a)) o.done[id] = a.slice(0, 10).map(Boolean);
  if (isObj(d.kg)) for (const [id, v] of Object.entries(d.kg)) if (okId(id) && okNum(v)) o.kg[id] = v;
  if (Array.isArray(d.water)) o.water = d.water.filter((r) => isObj(r) && okNum(r.ml) && r.ml > 0 && r.ml <= 5000).slice(-100).map((r) => ({ id: okId(r.id) ? r.id : newId("w"), ml: Math.round(r.ml), ts: okNum(r.ts) ? r.ts : Date.now() }));
  if (okNum(d.wt) && d.wt > 0) o.wt = Math.round(d.wt);
  if (okNum(d.waterBonus) && d.waterBonus > 0) o.waterBonus = Math.round(d.waterBonus);
  if (isObj(d.t) && d.t.k > 0 && d.t.p > 0) o.t = { k: +d.t.k, p: +d.t.p };
  if (okNum(d.w) && d.w > 0) o.w = d.w;
  return o;
}
function clean(data) {
  if (!isObj(data) || data.app !== "bulk-tracker" || !isObj(data.profile) || !Array.isArray(data.foods)) throw new Error("That file isn't a Bulk tracker backup.");
  if (![1, 2].includes(data.v)) throw new Error("This data was made by a newer version. Reload the app to update it first.");
  const old = data.v === 1, out = { profile: copy(DEFAULT_PROFILE), foods: [], exercises: [], days: {}, reset: stamp(data.reset), resetAll: stamp(data.resetAll) }, src = data.profile, P = out.profile;
  for (const k of ["age", "height", "weight0"]) if (okNum(src[k]) && src[k] > 0) P[k] = src[k];
  if (Number.isFinite(src.adjust)) P.adjust = src.adjust;
  if (typeof src.name === "string" && src.name) P.name = str(src.name, 30);
  if (isObj(src.manual) && src.manual.k > 0 && src.manual.p > 0) P.manual = { k: +src.manual.k, p: +src.manual.p };
  if (/^\d{4}-\d\d-\d\d$/.test(src.lastAdjust)) P.lastAdjust = src.lastAdjust;
  if (!old && okId(src.bg)) P.bg = src.bg;
  P.water = cleanWaterCfg(src.water);
  P.set = old || !!src.set; P.u = stamp(src.u);
  for (const f of data.foods) if (isObj(f) && okId(f.id) && typeof f.name === "string" && okNum(f.k) && okNum(f.p)) {
    const g = { id: f.id, name: str(f.name), k: f.k, p: f.p, days: old ? (f.daily ? (f.days ? okDays(f.days) : ALL.slice()) : []) : okDays(f.days), u: stamp(f.u) };
    let ch = Array.isArray(f.ch) ? f.ch.filter((c) => isObj(c) && okNum(c.k) && okNum(c.p)).map((c) => ({ name: str(c.name), k: c.k, p: c.p })) : [];
    if (old && f.id === "dinner") ch = copy(DINNER);
    if (ch.length) g.ch = ch; if (f.del || f.deleted) g.del = true; out.foods.push(g);
  }
  for (const e of old ? [] : Array.isArray(data.exercises) ? data.exercises : []) if (isObj(e) && okId(e.id) && Number.isInteger(e.sets) && e.sets > 0 && e.sets <= 10) out.exercises.push({ id: e.id, name: str(e.name), sec: secs.includes(e.sec) ? e.sec : "warmup", sets: e.sets, amt: okNum(e.amt) ? e.amt : 1, unit: e.unit === "sec" ? "sec" : "reps", kg: okNum(e.kg) ? e.kg : 0, days: okDays(e.days), img: okId(e.img) ? e.img : null, ord: okNum(e.ord) ? e.ord : 1, u: stamp(e.u), ...(e.del ? { del: true } : {}) });
  const days = {};
  if (old && isObj(data.months)) { for (const [m, ds] of Object.entries(data.months)) if (isObj(ds)) for (const [d, day] of Object.entries(ds)) days[m + "-" + d] = day; }
  else if (isObj(data.days)) Object.assign(days, data.days);
  const names = Object.fromEntries(out.foods.map((f) => [f.id, f.name]));
  for (const [k, d] of Object.entries(days)) if (/^\d{4}-\d\d-\d\d$/.test(k) && !Number.isNaN(+dateOf(k))) { const c = cleanDay(d); if (c) { c.plan.forEach((f) => { f.name = f.name || names[f.id] || f.id; }); out.days[k] = c; } }
  return out;
}
/* Newest change wins, for each day, food and exercise. */
function merge(into, from) {
  const all = Math.max(into.resetAll || 0, from.resetAll || 0), prog = Math.max(all, into.reset || 0, from.reset || 0);
  for (const d of [into, from]) {
    if (all) {
      const keep = (list, start) => { const a = list.filter((x) => x.u > all); return [...a, ...copy(start).filter((x) => !a.some((y) => y.id === x.id))]; };
      d.foods = keep(d.foods, DEFAULT_FOODS); d.exercises = keep(d.exercises, DEFAULT_EX);
      if (d.profile.u <= all) d.profile = copy(DEFAULT_PROFILE);
    }
    if (prog) for (const k of Object.keys(d.days)) if (d.days[k].u <= prog) delete d.days[k];
    d.resetAll = all; d.reset = Math.max(d.reset || 0, from.reset || 0, into.reset || 0);
  }
  const byId = (a, b) => { for (const x of b) { const i = a.findIndex((y) => y.id === x.id); if (i < 0) a.push(x); else if (x.u > a[i].u) a[i] = x; } };
  if (from.profile.u > into.profile.u) into.profile = from.profile;
  byId(into.foods, from.foods); byId(into.exercises, from.exercises);
  for (const [k, d] of Object.entries(from.days)) if (!into.days[k] || d.u > into.days[k].u) into.days[k] = d;
}
const pack = () => ({ app: "bulk-tracker", v: 2, savedAt: new Date().toISOString(), ...copy(S) });
const usedImages = () => [...new Set([S.profile.bg, ...live(S.exercises).map((e) => e.img)].filter(Boolean))];

/* ---------- backup file ---------- */
const toData = (b) => new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => j(f.error); f.readAsDataURL(b); });
function fromData(u) {
  const m = /^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(u); if (!m) return null;
  return new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
}
$("export").onclick = async () => {
  if (!ready) return;
  const media = {};
  for (const id of usedImages()) { const b = await dbGet("media", id).catch(() => null); if (b) media[id] = await toData(b); }
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify({ ...pack(), media })], { type: "application/json" }));
  a.href = url; a.download = "bulk-tracker-" + today() + ".json"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  meta.lastBackup = Date.now(); persist(); $("backupMsg").textContent = "Saved to your Downloads as " + a.download + ".";
};
async function restore(file) {
  const say = (t) => { $("backupMsg").textContent = t; };
  try {
    let raw; try { raw = JSON.parse(await file.text()); } catch (e) { throw new Error("That file isn't a Bulk tracker backup."); }
    const d = clean(raw), n = Object.keys(d.days).length;
    if (!(await ask("Restore " + n + " day(s)? Days with the same date, matching foods and exercises, and your settings will be replaced.", "Restore"))) return;
    if (isObj(raw.media)) for (const [id, u] of Object.entries(raw.media)) { const b = okId(id) && typeof u === "string" && fromData(u); if (b) await dbSet("media", id, b); }
    const now = Date.now(); d.reset = d.resetAll = 0; d.profile.u = now; d.profile.set = true;
    for (const x of [...d.foods, ...d.exercises, ...Object.values(d.days)]) x.u = now;
    if (!d.profile.bg) d.profile.bg = S.profile.bg;
    S.reset = Math.min(S.reset || 0, now - 1); S.resetAll = Math.min(S.resetAll || 0, now - 1);
    for (const k of Object.keys(d.days)) if (S.days[k] && S.days[k].u >= now) S.days[k].u = now - 1;
    for (const x of [S.profile, ...S.foods, ...S.exercises]) if (x.u >= now) x.u = now - 1;
    merge(S, d); refreshToday(); meta.seen = levelInfo().level; closeModal(); commit(); say("Restored " + n + " day(s).");
  } catch (e) { say(e.message || "That file couldn't be restored."); }
}
$("import").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f && ready) restore(f); };

/* ---------- Google Drive ---------- */
const SCOPE = "https://www.googleapis.com/auth/drive.file", API = "https://www.googleapis.com/drive/v3/files", UP = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER = "Bulk Tracker", DATA = "bulk-tracker-data.json", FOLDER_TYPE = "application/vnd.google-apps.folder";
let token = "", tokenEnd = 0, tokenFor = "", syncing = false, again = false, syncFail = "", timer = 0, gisLoad = null;
const loadGis = () => gisLoad || (gisLoad = new Promise((res, rej) => {
  const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => res(); s.onerror = () => { gisLoad = null; s.remove(); rej(new Error("Google couldn't be reached. Check your internet.")); };
  document.head.append(s);
}));
async function signIn() {
  if (token && Date.now() < tokenEnd && tokenFor === acct) return;
  token = ""; await loadGis();
  await new Promise((res, rej) => {
    const c = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: SCOPE, ...(acct ? { login_hint: acct } : {}),
      callback: (r) => {
        if (r.error) return rej(new Error("Google sign-in didn't finish (" + r.error + ")."));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return rej(new Error("Drive access wasn't allowed. Sign in again and tick the Drive box."));
        token = r.access_token; tokenEnd = Date.now() + (Number(r.expires_in) - 120) * 1000; res();
      },
      error_callback: (e) => rej(new Error(e && e.type === "popup_failed_to_open" ? "Your browser blocked the Google window. Allow pop-ups for this page." : "Google sign-in was closed."))
    });
    c.requestAccessToken({ prompt: acct ? "" : "select_account" });
  });
  const who = String(((await (await api("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)")).json()).user || {}).emailAddress || "").toLowerCase();
  if (!who) { token = ""; throw new Error("Google didn't say which account this is. Try again."); }
  if (who !== acct) {
    const mine = !acct && S.profile.set ? copy(S) : null;
    const add = mine ? await ask("Is the data on this phone yours? If yes, it is added to " + who + ".", "Yes, add it", "No, keep separate") : false;
    await useAccount(who);
    if (add) {
      merge(S, mine); refreshOnlyIfChanged(); meta.dirty = true; meta.seen = Math.max(meta.seen, levelInfo().level); await persist();
      await tx("kv", "readwrite", (o) => { o.delete("state"); o.delete("meta"); });
    }
  }
  tokenFor = who;
}
async function api(url, opt = {}) {
  let r;
  try { r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: "Bearer " + token } }); } catch (e) { throw new Error("No internet. Your data is safe on this phone."); }
  if (r.status === 401) { token = ""; throw new Error("Your Google sign-in ended. Tap Sync."); }
  if (!r.ok) { let why = ""; try { why = (await r.json()).error.message; } catch (e) {} throw new Error("Drive didn't accept that (" + r.status + (why ? ": " + why : "") + ")."); }
  return r;
}
async function find(q) {
  const out = []; let page = "";
  do {
    const r = await (await api(API + "?" + new URLSearchParams({ q: q + " and trashed = false", fields: "nextPageToken,files(id,name,createdTime)", orderBy: "createdTime", pageSize: "1000", ...(page ? { pageToken: page } : {}) }))).json();
    out.push(...(r.files || [])); page = r.nextPageToken || "";
  } while (page);
  return out;
}
async function upload(name, folder, blob) {
  const b = "bulk" + newId(""), head = JSON.stringify({ name, parents: [folder] });
  return (await api(UP + "?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + b }, body: new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${head}\r\n--${b}\r\nContent-Type: ${blob.type || "application/octet-stream"}\r\n\r\n`, blob, `\r\n--${b}--`]) })).json();
}
async function doSync() {
  let folders = await find(`name = '${FOLDER}' and mimeType = '${FOLDER_TYPE}'`);
  if (!folders.length) folders = [await (await api(API + "?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: FOLDER_TYPE }) })).json()];
  let files = []; for (const f of folders) files = files.concat(await find(`'${f.id}' in parents`));
  const folder = folders[0].id, datas = files.filter((f) => f.name === DATA), before = levelInfo().level;
  const remote = [];
  for (const f of datas) {
    let raw; try { raw = JSON.parse(await (await api(API + "/" + f.id + "?alt=media")).text()); } catch (e) { if (e instanceof SyntaxError) throw new Error("The data file in Drive is damaged. In Drive, open its version history or move it to the bin, then sync again."); throw e; }
    remote.push(clean(raw));
  }
  // From here to pack() nothing waits, so no tap can be lost between merging and saving.
  const mine = JSON.stringify(S);
  for (const r of remote) merge(S, r);
  if (JSON.stringify(S) !== mine) refreshOnlyIfChanged();
  meta.dirty = false; const body = pack(), sent = JSON.stringify(body);
  const same = datas.length === 1 && remote.length === 1 && canon(remote[0]) === canon(body);
  await persist(); render();
  try {
    const have = new Map(files.filter((f) => /^img[\w-]+$/.test(f.name)).map((f) => [f.name, f.id]));
    for (const id of usedImages()) {
      const b = await dbGet("media", id).catch(() => null);
      if (b && !have.has(id)) await upload(id, folder, b);
      else if (!b && have.has(id)) { const got = await (await api(API + "/" + have.get(id) + "?alt=media")).blob(); if (/^image\/(jpeg|png|gif|webp)$/.test(got.type)) { await dbSet("media", id, got); delete urls[id]; render(); } }
    }
    if (!same) {
      const blob = new Blob([sent], { type: "application/json" });
      if (datas.length) await api(UP + "/" + datas[0].id + "?uploadType=media&fields=id", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: blob });
      else await upload(DATA, folder, blob);
    }
  } catch (e) { meta.dirty = true; throw e; }
  meta.lastSync = Date.now();
  if (levelInfo().level > before) meta.seen = Math.max(meta.seen, levelInfo().level);
}
const canon = (d) => JSON.stringify([d.profile, [...d.foods].sort((a, b) => (a.id < b.id ? -1 : 1)), [...d.exercises].sort((a, b) => (a.id < b.id ? -1 : 1)), Object.entries(d.days).sort((a, b) => (a[0] < b[0] ? -1 : 1)), d.reset || 0, d.resetAll || 0], (k, v) => (isObj(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => (a[0] < b[0] ? -1 : 1))) : v));
/* After a merge, today's saved plan may be out of step with the merged lists. */
function refreshOnlyIfChanged() { const d = S.days[today()]; if (d && (JSON.stringify(d.wo) !== JSON.stringify(snapEx(today())) || JSON.stringify(d.t) !== JSON.stringify(targets()) || d.wt !== waterTargetInfo(today()).total)) editDay(today()); }
async function sync(tapped) {
  if (!GOOGLE_CLIENT_ID || !ready) return;
  if (syncing) { again = true; return; }
  if (!tapped && !(token && Date.now() < tokenEnd && tokenFor === acct)) { token = ""; showBanner(); return; }
  syncing = true; again = false; syncFail = ""; if (tapped) $("driveMsg").textContent = "Syncing with Google Drive…"; render();
  try { await signIn(); await doSync(); $("driveMsg").textContent = "Synced."; if (!S.profile.set) { if (Object.keys(S.days).length) S.profile.set = true; } if (S.profile.set && !$("modal").hidden && $("setup")) closeModal(); else if ($("setupMsg")) $("setupMsg").textContent = "Signed in. No earlier data in this Drive, so fill in the form to start."; else if (!S.profile.set && $("modal").hidden) setup(); }
  catch (e) { syncFail = e.message || "Sync didn't work."; $("driveMsg").textContent = syncFail; if ($("setupMsg")) $("setupMsg").textContent = syncFail; }
  syncing = false; await persist(); render();
  if (again || (meta.dirty && !syncFail)) syncSoon();
}
function syncSoon() { if (!GOOGLE_CLIENT_ID) return; clearTimeout(timer); timer = setTimeout(() => sync(false), 2500); }
$("driveSync").onclick = () => sync(true);
$("driveOut").onclick = async () => {
  if (!(await ask(meta.dirty ? "Some changes haven't synced yet. They stay on this phone and sync when you sign in again. Sign out?" : "Sign out? Your data is in your Drive and comes back when you sign in again.", "Sign out"))) return;
  token = tokenFor = ""; tokenEnd = 0; syncFail = ""; $("driveMsg").textContent = "";
  try { await useAccount(""); } catch (e) { $("driveMsg").textContent = "Couldn't sign out. Try again."; return; }
  location.hash = "status"; if (!S.profile.set) setup();
};
/* ---------- start again ---------- */
async function reset(all) {
  if (!ready || syncing) return;
  if (!(await ask(all ? "Reset everything? Your logs, levels, foods, exercises, targets and profile go back to the start, here and in your Drive. This can't be undone." : "Reset progress? All food, workout, water and weight logs and your level are cleared, here and in your Drive. Your foods, exercises and profile stay. This can't be undone.", "Reset"))) return;
  const now = Date.now(), w = weights();
  if (all) { S = fresh(); S.resetAll = now; } else { if (w.length) S.profile.weight0 = w[w.length - 1][1]; Object.assign(S.profile, { adjust: 0, lastAdjust: null, u: now }); S.days = {}; }
  S.reset = now; meta.seen = 1; meta.lastBackup = 0; meta.firstUse = now;
  clearTyped("mw", "mh", "ma", "mn", "tk", "tp"); commit(); location.hash = "status"; if (all) setup();
}
if ($("resetRun")) { $("resetRun").onclick = () => reset(false); $("resetAll").onclick = () => reset(true); }
addEventListener("online", () => syncSoon());

/* ---------- first use ---------- */
function setup() {
  openModal(`<form id="setup" novalidate style="display:flex;flex-direction:column;gap:12px"><h2 class="caps">New player</h2><label class="f">Name<input id="s1" maxlength="30" autocomplete="off"></label><div class="grid3"><label class="f">Weight (kg)<input id="s2" inputmode="decimal"></label><label class="f">Height (cm)<input id="s3" inputmode="decimal"></label><label class="f">Age<input id="s4" inputmode="numeric"></label></div><button class="main">Start</button><div class="mute" id="setupMsg" role="status"></div></form>
<div class="mute">Already have data?</div><div class="grid2"><button id="setupDrive"${GOOGLE_CLIENT_ID ? "" : " disabled"}>Sign in with Google</button><label class="btn">Restore file<input type="file" id="setupFile" accept=".json,application/json"></label></div>`, "Set up");
  $("setup").onsubmit = (e) => {
    e.preventDefault(); const w = num($("s2").value), h = num($("s3").value), a = num($("s4").value);
    if (badBody(w, h, a)) { $("setupMsg").textContent = BODY_MSG; return; }
    Object.assign(S.profile, { name: $("s1").value.trim() || "Player", weight0: w, height: h, age: a, set: true, u: Date.now() }); closeModal(); refreshToday(); commit();
  };
  $("setupDrive").onclick = () => { $("setupMsg").textContent = "Opening Google…"; sync(true); };
  $("setupFile").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; await restore(f); if (!S.profile.set) { const t = $("backupMsg").textContent; setup(); $("setupMsg").textContent = t; } };
}
async function start() {
  for (const el of document.querySelectorAll("#drawer [data-app-version]")) el.textContent = typeof APP_VERSION === "string" ? APP_VERSION : "v1.6.3";
  route();
  try {
    idb = await openDb();
    acct = (await dbGet("kv", "current")) || "";
    const s = await dbGet("kv", slot("state", acct)), m = await dbGet("kv", slot("meta", acct));
    if (s) { S = { ...fresh(), ...s }; S.profile.water = cleanWaterCfg(S.profile.water); }
    if (m) meta = { ...meta, ...m };
  } catch (e) { $("bannerText").textContent = "Your saved data can't be opened. Private mode or a full phone can cause this. Nothing was changed."; return; }
  ready = true; route();
  if (!S.profile.set) setup();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (GOOGLE_CLIENT_ID && navigator.onLine) loadGis().catch(() => {});
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); if (token) syncSoon(); } });
setInterval(() => { if (ready && !document.hidden && here().v === "water" && wTab === "today") drawWater(); }, 60000);
start();
