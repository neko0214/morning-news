"use strict";
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

const VERSION = 12;
/* 오류 기록: 짐작하지 않고 실제 메시지를 남긴다 */
const LOGKEY = "morning.log";
function log(where, err) {
  const line = `${new Date().toLocaleString("ko-KR")} [${where}] ${err && err.name ? err.name + ": " : ""}${err && err.message || err}`;
  try { const a = JSON.parse(localStorage.getItem(LOGKEY) || "[]"); a.push(line); localStorage.setItem(LOGKEY, JSON.stringify(a.slice(-60))); } catch (e) { console.error(e); }
  console.warn(line);
}
const readLog = () => { try { return JSON.parse(localStorage.getItem(LOGKEY) || "[]"); } catch { return []; } };
addEventListener("error", e => log("화면", e.error || `${e.message} (${e.filename}:${e.lineno})`));
addEventListener("unhandledrejection", e => log("비동기", e.reason));

/* 저장 */
const KEY = "morning.v1";
const DEFAULT = () => ({ groups: [{ id: "g1", name: "글귀와 노래", kind: "music" }, { id: "g2", name: "카드와 날씨", kind: "card" }], cur: "g1", edits: {}, songs: [], history: [] });
function parseStore(raw) {
  if (!raw) return DEFAULT();
  const s = JSON.parse(raw);
  if (!Array.isArray(s.groups) || !s.groups.length || typeof s.edits !== "object") throw new Error("저장 내용의 모양이 맞지 않음");
  if (s.history && !Array.isArray(s.history)) s.history = [];
  return Object.assign(DEFAULT(), s);
}
let S;
try { S = parseStore(localStorage.getItem(KEY)); }
catch (e) { log("저장 읽기", e); try { localStorage.setItem(KEY + ".broken", localStorage.getItem(KEY)); } catch {} S = DEFAULT(); }
S.cur = "home";
function save() {
  const keep = Object.keys(S.edits).sort().slice(-200); // 지난 수정은 200개까지만
  S.history = S.history.slice(-150);
  S.edits = Object.fromEntries(keep.map(k => [k, S.edits[k]]));
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { log("저장", e); toast("저장하지 못했습니다. 상태 점검을 확인해 주세요."); }
}

/* 날짜 */
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayNo = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
let D = today(), openedOn = ymd(D);

/* 글 만들기 */
const mod = (a, n) => ((a % n) + n) % n;
function shuffled(arr, seed) { const a = [...arr], r = rng(seed); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const season = d => ["겨울", "겨울", "봄", "봄", "봄", "여름", "여름", "여름", "가을", "가을", "가을", "겨울"][d.getMonth()];
const occasion = d => d.getMonth() === 11 && d.getDate() >= 26 ? "연말" : d.getMonth() === 0 && d.getDate() <= 7 ? "새해" : "";
// 태양 황경(도). 절기는 황경이 15도 단위를 지나는 날이다 (Meeus의 간단식, 오차 약 0.01도)
function sunLon(ms) {
  const T = (ms / 864e5 + 2440587.5 + 69 / 86400 - 2451545) / 36525, r = Math.PI / 180, M = (357.52911 + 35999.05029 * T) * r, om = (125.04 - 1934.136 * T) * r;
  return mod(280.46646 + 36000.76983 * T + (1.914602 - .004817 * T) * Math.sin(M) + .019993 * Math.sin(2 * M) + .000289 * Math.sin(3 * M) - .00569 - .00478 * Math.sin(om), 360);
}
const termOf = d => { const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - 9 * 36e5, a = sunLon(t), b = sunLon(t + 864e5), k = mod(Math.ceil(a / 15) * 15, 360); return mod(b - k, 360) < 2 && a !== k ? k : -1; };
// 오늘이 특별한 날이면 그날의 글. 설과 추석이 먼저이고, 그다음 국경일과 기념일, 다른 음력 명절, 절기 순서
const SPECIAL = {}; // 음력 계산이 느려서 날짜마다 한 번만 한다
function special(d) { const k = ymd(d); return k in SPECIAL ? SPECIAL[k] : SPECIAL[k] = findSpecial(d); }
function findSpecial(d) {
  const lk = x => { const l = lunar(x); return l.leap ? "" : `${l.m}-${l.d}`; }, l = lk(d), big = l === "1-1" || l === "8-15" ? "L" + l : lk(plus(d, 1)) === "1-1" ? "L0-0" : l === "8-14" ? "L8-14" : "";
  return DAY_TEXT[big] || DAY_TEXT[`${d.getMonth() + 1}-${d.getDate()}`] || DAY_TEXT["L" + l] || DAY_TEXT["T" + termOf(d)] || null;
}
// gi: 몇 번째 그룹인지. 평소에는 계절 글귀 하나와 늘 쓰는 글귀 둘, 32일에 한 바퀴 돈다
function quotesFor(d, turn, gi = 0) {
  const oc = occasion(d), take = (pool, seed, at) => { const [q, a, m] = shuffled(pool, seed)[mod(at, pool.length)]; return { q, a, m }; };
  const sp = turn === 0 && special(d); if (sp) return [0, 1, 2].map(i => { const [q, m, open, wish] = sp.s[mod(i + gi, 3)]; return { q, a: "", m, open, wish }; });
  if (oc) { const at = (dayNo(d) + turn + gi) * 3; return [0, 1, 2].map(i => take(oc === "연말" ? QUOTES_YEAREND : QUOTES_NEWYEAR, 7, at + i)); }
  const n = dayNo(d) + turn * 13 + gi * 5; // '다른 글귀 셋'은 내일 나올 글이 아니라 13일 뒤 글을 보여 준다
  return [take(QUOTES_SEASON[season(d)], 5, n), take(QUOTES, 8, n * 2), take(QUOTES, 8, n * 2 + 1)];
}
const COUNT = ["", "하루", "이틀", "사흘", "나흘", "닷새", "엿새"];
function openers(d) {
  const out = [], md = `${d.getMonth() + 1}-${d.getDate()}`, l = lunar(d);
  if (OPEN_FIXED[md]) out.push(OPEN_FIXED[md]);
  if (!l.leap && LUNAR_DAYS[`${l.m}-${l.d}`]) out.push(LUNAR_DAYS[`${l.m}-${l.d}`]);
  if (occasion(d) === "연말") out.push(d.getDate() === 31 ? "올해의 마지막 날입니다.\n한 해 동안 참 애쓰셨습니다." : `어느덧 올해도 ${COUNT[32 - d.getDate()]}밖에 남지 않았습니다.`);
  if (occasion(d) === "새해" && d.getDate() > 1) out.push(`새해가 밝고 ${["", "이튿날", "사흘째", "나흘째", "닷새째", "엿새째", "이레째"][d.getDate() - 1]} 아침입니다.`);
  const n = dayNo(d), oc = occasion(d) && (occasion(d) === "연말" ? OPEN_YEAREND : OPEN_NEWYEAR);
  if (oc) out.push(oc[mod(n * 2, oc.length)], oc[mod(n * 2 + 1, oc.length)]);
  const w = OPEN_DAY[d.getDay()], m = OPEN_MONTH[d.getMonth()];
  out.push(w[Math.floor(n / 7) % 2], m[n % 2], w[(Math.floor(n / 7) + 1) % 2]);
  return out.slice(0, 3);
}
const hello = d => lineOf(d) || "좋은 아침입니다 ☀️"; // 인사 자리: 날씨 문구, 없으면 원래 인사
const quoteLine = s => `“${s.q}”${s.a ? `\n- ${s.a}` : ""}`;
function bodyFor(d, s, i) {
  const w = WISH[s.m];
  return `🌿 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일 🌿\n${hello(d)}\n\n${quoteLine(s)}\n\n${s.open || openers(d)[i]}\n\n${s.wish || w[(dayNo(d) + i) % w.length]}`;
}
function songsFor(d, mood, turn) {
  const sea = season(d), oc = occasion(d) || (d.getMonth() === 11 && d.getDate() >= 20 ? "연말" : ""), seasons = ["봄", "여름", "가을", "겨울"];
  const r = rng(dayNo(d) * 13 + turn * 101 + mood.length);
  return SONGS.filter(s => { const ss = s.m.filter(x => seasons.includes(x)); return !ss.length || ss.includes(sea); })
    .filter(s => oc === "연말" || !(s.m[0] === "연말" && s.m.length === 1))
    .map(s => ({ s, v: r() * 2.4 + (s.m.includes(mood) ? 2 : 0) + (oc && s.m.includes(oc) ? 1 : 0) + (s.m.includes(sea) ? 1 : 0) }))
    .sort((a, b) => b.v - a.v).slice(0, 3).map(x => x.s);
}
const songUrl = s => `https://youtu.be/${s.id}`;
const songText = s => s ? `\n\n🎧 오늘의 노래는\n${s.t}${s.a ? ` - ${s.a}` : ""}\n${songUrl(s)}` : "";
function ytId(u) { const m = String(u).trim().match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})(?![\w-])/); return m && /youtu/.test(u) ? m[1] : null; }

/* 날씨 */
const WKEY = "morning.weather";
let W = null, wErr = "", wWait = null;
function shapeWeather(j) {
  const out = {};
  j.forEach((c, i) => c.daily.time.forEach((t, k) => {
    if (c.daily.temperature_2m_min[k] == null || c.daily.temperature_2m_max[k] == null) return;
    (out[t] ||= [])[i] = { name: CITIES[i][0], min: Math.round(c.daily.temperature_2m_min[k]) + 0, max: Math.round(c.daily.temperature_2m_max[k]) + 0, amCode: c.hourly.weather_code[k * 24 + 8], pmCode: c.hourly.weather_code[k * 24 + 15] };
  }));
  for (const t in out) if (out[t].filter(Boolean).length !== CITIES.length) delete out[t];
  return out;
}
async function loadWeather(force) {
  if (!W) try { W = JSON.parse(localStorage.getItem(WKEY)); } catch (e) { log("날씨 저장본", e); }
  if (!force && W && Date.now() - W.at < 36e5) return W;
  if (wWait) return wWait;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${CITIES.map(c => c[1])}&longitude=${CITIES.map(c => c[2])}&daily=temperature_2m_max,temperature_2m_min&hourly=weather_code&timezone=Asia%2FSeoul&forecast_days=7`;
  return wWait = (async () => {
    for (let n = 1; n <= 3; n++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
        W = { at: Date.now(), days: shapeWeather(await r.json()) }; wErr = "";
        try { localStorage.setItem(WKEY, JSON.stringify(W)); } catch (e) { log("날씨 저장", e); }
        return W;
      } catch (e) { wErr = e.message; log(`날씨 ${n}번째 시도`, e); if (n < 3) await new Promise(s => setTimeout(s, n * 1200)); }
    }
    return W;
  })().finally(() => { wWait = null; });
}
const weatherOf = d => W && W.days && W.days[ymd(d)] || null;
// 날씨 한마디: 전국 예보에서 가장 두드러진 것 하나만, 지역 이름 없이
const isSnow = c => (c >= 71 && c <= 77) || c === 85 || c === 86, isRain = c => c >= 51 && !isSnow(c);
function weatherLine(w) {
  const l = (w || []).filter(Boolean); if (!l.length) return "";
  const share = f => l.filter(f).length / l.length, mid = f => l.map(f).sort((a, b) => a - b)[l.length >> 1];
  const snow = share(x => isSnow(x.amCode) || isSnow(x.pmCode)), rain = share(x => isRain(x.amCode) || isRain(x.pmCode)), wet = share(x => x.amCode >= 51 || x.pmCode >= 51);
  const min = mid(x => x.min), max = mid(x => x.max);
  if (snow >= .5) return "눈 소식이 있습니다. 발밑 조심하세요. ❄️";
  if (rain >= .5) return share(x => isRain(x.amCode)) >= .4 ? "비 오는 아침입니다. 우산 챙기세요. ☔" : "오후에 비 소식이 있습니다. 우산 챙기세요. ☔";
  if (wet >= .5) return "비나 눈이 오는 곳이 많습니다. 우산 챙기세요. ☔";
  if (max >= 33) return "무더운 날입니다. 물 자주 드세요. 💧";
  if (min <= -5) return "많이 추운 아침입니다. 장갑 챙기세요. 🧤";
  if (snow >= .2) return "눈 오는 곳이 있습니다. 길 조심하세요. ❄️";
  if (rain >= .2) return "비 오는 곳이 있습니다. 작은 우산 하나 챙기세요. ☔";
  if (share(x => x.amCode === 45 || x.amCode === 48) >= .3) return "안개 낀 곳이 많습니다. 운전 조심하세요. 🌫️";
  if (max >= 30) return "낮에 덥습니다. 물 한 잔 먼저 드세요. 💧";
  if (min <= 0) return "아침 기온이 영하입니다. 따뜻하게 입으세요. 🧣";
  if (max - min >= 12) return "일교차가 큽니다. 겉옷 하나 챙기세요. 🧥";
  if (share(x => x.amCode <= 1) >= .6) return "맑은 아침입니다. 하늘 한번 올려다보세요. ☀️";
  if (share(x => x.amCode === 3) >= .6) return "하늘이 흐립니다. 마음은 가볍게 시작하세요. ☁️";
  return "";
}
// 화면에 보인 글과 보내는 글이 늘 같도록, 한마디는 화면을 다시 그릴 때만 바꾼다
const LINES = {}, lineTried = {};
const lineOf = d => LINES[ymd(d)] || "";
async function wantLine() {
  const k = ymd(D), d = D;
  if (LINES[k] !== undefined || Date.now() - (lineTried[k] || 0) < 6e4) return;
  lineTried[k] = Date.now(); await loadWeather();
  if (!weatherOf(d)) return;
  const put = () => {
    if (document.activeElement && document.activeElement.tagName === "TEXTAREA") return setTimeout(put, 1500); // 글을 고치는 중에는 기다린다
    LINES[k] = weatherLine(weatherOf(d)); if (LINES[k] && ymd(D) === k) render();
  };
  put();
}

/* 글꼴: 그림에 쓸 글자를 먼저 받는다 */
async function loadFonts(text) {
  const t = text + "0123456789월일요음력윤년오전후날씨아침최저낮고-°" + DAYS + HANJA + CITIES.map(c => c[0]).join("");
  const r = await Promise.allSettled([`700 40px "Pretendard Variable"`, `400 40px ${F.serif}`, `700 40px ${F.serif}`, `400 40px ${F.pen}`, `400 40px ${F.num}`].map(f => Promise.race([document.fonts.load(f, t), new Promise((_, no) => setTimeout(() => no(new Error("8초 안에 받지 못함")), 8000))])));
  r.forEach((x, i) => { if (x.status === "rejected") log("글꼴 " + ["Pretendard", "바탕", "바탕 굵게", "손글씨", "숫자"][i], x.reason); });
}
F.sans = `"Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif`;

/* 화면 */
const photos = {}; // 배경 사진은 앱을 켜 둔 동안만 기억한다
const group = () => S.groups.find(g => g.id === S.cur) || S.groups[0];
const ekey = (g = group()) => `${ymd(D)}|${g.id}`;
const E = (g = group()) => S.edits[ekey(g)] || {};
const setE = (p, g = group()) => { S.edits[ekey(g)] = Object.assign({}, E(g), p); save(); };
let toastT;
function toast(t) { const n = $("#toast"); n.textContent = t; n.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => n.classList.remove("on"), 3200); }

function current(g = group()) {
  const e = E(g), last = g.last || {}, turn = e.turn || 0, sel = e.sel ?? last.sel ?? 0;
  const samples = quotesFor(D, turn, S.groups.indexOf(g));
  if (g.kind === "music") {
    const body = (e.text || {})[`${turn}.${sel}`] ?? bodyFor(D, samples[sel], sel);
    const songs = songsFor(D, samples[sel].m, e.sTurn || 0);
    const song = e.own && e.song === "own" ? e.own : songs[+e.song] || songs[0];
    return { g, e, turn, sel, samples, body, songs, song, full: body + songText(song) };
  }
  const cards = samples.map((s, i) => Object.assign({}, s, (e.card || {})[`${turn}.${i}`]));
  return { g, e, turn, sel, samples, cards, wsel: e.wsel ?? last.wsel ?? 0 };
}

function render() {
  document.documentElement.style.setProperty("--ink", inkOf(D));
  $('meta[name="theme-color"]').content = inkOf(D);
  const l = lunar(D), diff = dayNo(D) - dayNo(today());
  $("#ym").textContent = `${D.getFullYear()}년 ${D.getMonth() + 1}월`;
  $("#day").textContent = D.getDate();
  $("#wd").textContent = `${DAYS[D.getDay()]}요일 · 음력 ${l.leap ? "윤" : ""}${l.m}월 ${l.d}일` + (diff === 0 ? " · 오늘" : diff === 1 ? " · 내일" : "");
  $("#today").hidden = diff === 0;
  const done = S.groups.filter(g => E(g).sent).length, first = el("button", { id: "goHome", onclick: () => { S.cur = "home"; save(); render(); } }, "오늘 보내기", el("small", { textContent: `${S.groups.length}곳 중 ${done}곳 보냄` }));
  first.setAttribute("aria-current", isHome()); $("#editGroup").hidden = isHome();
  $("#groups").replaceChildren(first, ...S.groups.map(g => {
    const sent = E(g).sent;
    const b = el("button", { onclick: () => { S.cur = g.id; save(); render(); } }, g.name, el("small", { textContent: (sent ? `${sent}에 보냄` : g.kind === "music" ? "글과 노래" : "명언과 날씨 카드") }));
    b.setAttribute("aria-current", g.id === S.cur); return b;
  }));
  wantLine();
  if (isHome()) return renderHome();
  group().kind === "music" ? renderMusic() : renderCards();
}
const pick = (on, fn, ...kids) => { const b = el("button", { className: "pick", onclick: fn }, ...kids); b.setAttribute("aria-pressed", on); return b; };

function renderMusic() {
  const c = current(), m = $("#main");
  const bubble = el("div", { className: "bubble", textContent: c.full });
  const ta = el("textarea", { rows: 13, value: c.body, id: "body" });
  ta.setAttribute("aria-label", "보낼 글");
  ta.oninput = () => { setE({ text: Object.assign({}, E().text, { [`${c.turn}.${c.sel}`]: ta.value }) }); bubble.textContent = current().full; };
  const songRow = (s, on, val) => {
    const a = el("a", { href: songUrl(s), target: "_blank", rel: "noopener", textContent: "듣기" }); a.setAttribute("aria-label", `${s.t} 듣기`);
    return el("div", { className: "song" }, pick(on, () => { setE({ song: val }); render(); }, el("b", { textContent: s.t }), el("small", { textContent: s.a || "내가 넣은 노래" })), a);
  };
  const url = el("input", { placeholder: "https://youtu.be/...", id: "ownUrl", inputMode: "url" }), name = el("input", { placeholder: "예: 걱정말아요 그대 - 이적", id: "ownName" });
  const songSec = el("section", {}, el("div", { className: "head" }, el("h2", { textContent: "어울리는 노래 세 곡" }), el("button", { className: "text", id: "moreSong", textContent: "다른 노래", onclick: () => { setE({ sTurn: (c.e.sTurn || 0) + 1, song: 0 }); render(); } })),
    ...c.songs.map((s, i) => songRow(s, c.song === s, i)), ...(c.e.own ? [songRow(c.e.own, c.song === c.e.own, "own")] : []),
    el("details", {}, el("summary", { textContent: "내 노래 넣기", style: "padding:12px;cursor:pointer" }), el("label", {}, "유튜브 주소", url), el("label", {}, "노래 이름", name),
      el("div", { className: "acts" }, el("button", { id: "ownAdd", textContent: "이 노래로 바꾸기", onclick: () => { const id = ytId(url.value); if (!id) return toast("유튜브 주소가 아닙니다. 공유 버튼에서 복사한 주소를 넣어 주세요."); setE({ own: { t: name.value.trim() || "오늘의 노래", a: "", m: [], id }, song: "own" }); render(); } }))));
  m.replaceChildren(el("div", { className: "two" },
    el("div", {},
      el("section", {}, el("div", { className: "head" }, el("h2", { textContent: "글귀 고르기" }), el("button", { className: "text", id: "more", textContent: "다른 글귀 셋", onclick: () => { setE({ turn: c.turn + 1, sel: 0, song: 0 }); render(); } })),
        ...c.samples.map((s, i) => pick(i === c.sel, () => { setE({ sel: i, song: E().song === "own" ? "own" : 0 }); render(); }, el("b", { textContent: s.q }), el("small", { textContent: s.a || "지은이 없음" })))),
      el("section", {}, el("div", { className: "head" }, el("h2", { textContent: "글 고치기" }), el("button", { className: "text", id: "reset", textContent: "처음 글로", onclick: () => { const t = Object.assign({}, E().text); delete t[`${c.turn}.${c.sel}`]; setE({ text: t }); render(); } })), ta), songSec),
    el("section", { className: "sticky" }, el("div", { className: "head" }, el("h2", { textContent: "이렇게 갑니다" })), el("div", { className: "chat" }, el("p", { className: "who", textContent: c.g.name }), bubble))));
  bar([["보내기", () => sendText(), 1], ["글 복사", () => copyText(current().full, "복사했습니다. 단톡방에 붙여 넣으세요.")]]);
}

// 카드 번호: 0~2 명언, 3~5 날씨
let shots = {}, drawNo = 0;
const ALL = [0, 1, 2, 3, 4, 5];
const cardName = i => i < 3 ? DESIGNS[i][1] : WEATHERS[i - 3][1];
const picked = (g = group()) => { const c = current(g); return c.e.pick || (g.last && g.last.pick) || [c.sel, 3 + c.wsel]; };
const hasWeather = () => !!weatherOf(D);
const sendable = list => list.filter(i => i < 3 || hasWeather());
const toPng = cv => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error("그림을 파일로 만들지 못함")), "image/png"));
const cardFile = (blob, d, i) => new File([blob], `${ymd(d)}-${i + 1}-${cardName(i).replace(/[ ·]/g, "")}.png`, { type: "image/png" });
function cardBar() {
  if (isHome() || group().kind !== "card") return;
  const a = sendable(ALL), p = sendable(picked());
  bar([[`모두 보내기 (${a.length}장)`, () => sendCards(ALL), 1], [`고른 ${p.length}장`, () => sendCards()]]);
}
// 체크만 해도 다음 날까지 기억한다. 모두 끈 것은 기억하지 않는다
function togglePick(i, on) {
  const g = group(), pick = ALL.filter(x => x === i ? on : picked().includes(x));
  if (pick.length) g.last = Object.assign({}, g.last, { pick });
  setE({ pick, sentCards: [] }); cardBar();
}
const canvas = () => el("canvas", { width: CW, height: CH });
function renderCards() {
  const c = current(), m = $("#main"), cur = c.cards[c.sel], photo = photos[ekey()];
  const strip = (id, names, sel, fn) => { const s = el("div", { className: "strip", id }, ...names.map((n, i) => { const cv = canvas(); cv.setAttribute("role", "img"); cv.setAttribute("aria-label", n + " 카드"); const b = el("button", { onclick: () => fn(i) }, cv, n); b.setAttribute("aria-pressed", i === sel);
    const no = id === "cards" ? i : i + 3, box = el("input", { type: "checkbox", checked: picked().includes(no), onchange: e => togglePick(no, e.target.checked) });
    box.setAttribute("aria-label", n + " 카드 보내기에 넣기");
    return el("div", { className: "card" }, b, el("label", { className: "check" }, box, "보내기")); })); return s; };
  const sx = $("#cards")?.scrollLeft || 0, wx = $("#weathers")?.scrollLeft || 0;
  const cs = strip("cards", DESIGNS.map(d => d[1]), c.sel, i => { setE({ sel: i }); render(); });
  const ws = strip("weathers", WEATHERS.map(w => w[1]), c.wsel, i => { setE({ wsel: i }); render(); });
  const q = el("textarea", { rows: 3, value: cur.q, id: "cq" }), a = el("input", { value: cur.a, id: "ca", placeholder: "비워 두면 안 나옵니다" });
  let t; const change = () => { const k = `${c.turn}.${c.sel}`; setE({ card: Object.assign({}, E().card, { [k]: { q: q.value, a: a.value } }) }); clearTimeout(t); shots = {}; t = setTimeout(paint, 250); };
  q.oninput = a.oninput = change;
  const canPhoto = c.sel > 0;
  m.replaceChildren(
    el("section", {}, el("div", { className: "head" }, el("h2", { textContent: "명언 카드 고르기" }), el("button", { className: "text", id: "more", textContent: "다른 글귀 셋", onclick: () => { setE({ turn: c.turn + 1 }); render(); } })), cs,
      el("div", { className: "two" }, el("div", {}, el("label", {}, "카드 글귀", q), el("label", {}, "말한 사람", a)),
        el("div", { className: "acts", style: "align-content:end" },
          ...(canPhoto ? [el("button", { id: "pickPhoto", textContent: photo ? "사진 바꾸기" : "내 사진을 배경으로", onclick: () => $("#photo").click() })] : []), ...(canPhoto && photo ? [el("button", { textContent: "사진 빼기", onclick: () => { delete photos[ekey()]; render(); } })] : []),
          el("button", { id: "sendQ", textContent: "이 카드만 보내기", onclick: () => sendCards([c.sel]) }), el("button", { id: "saveQ", textContent: "카드 저장", onclick: () => download(c.sel) }), el("button", { id: "copyQ", textContent: "카드 복사", onclick: () => copyImage(c.sel) })))),
    el("section", {}, el("div", { className: "head" }, el("h2", { textContent: "날씨 카드 고르기" }), el("button", { className: "text", id: "reW", textContent: "날씨 새로 받기", onclick: async () => { toast("날씨를 받고 있습니다."); await loadWeather(true); await paint(); toast(wErr ? "날씨를 받지 못했습니다: " + wErr : "새 날씨로 바꿨습니다."); } })), el("p", { id: "wNote", style: "margin-bottom:8px" }), ws,
      el("div", { className: "acts" }, el("button", { id: "sendW", textContent: "날씨만 보내기", onclick: () => sendCards([3 + c.wsel]) }), el("button", { id: "saveW", textContent: "날씨 저장", onclick: () => download(3 + c.wsel) }), el("button", { id: "copyW", textContent: "날씨 복사", onclick: () => copyImage(3 + c.wsel) }), el("button", { id: "saveAll", textContent: "여섯 장 모두 저장", onclick: async () => { for (const i of sendable(ALL)) await download(i); } }))));
  cs.scrollLeft = sx; ws.scrollLeft = wx;
  cardBar();
  shots = {}; paint();
}
async function paint() {
  if (isHome() || group().kind !== "card") return;
  const no = ++drawNo, c = current(), d = D, photo = photos[ekey()];
  await Promise.all([loadFonts(c.cards.map(x => x.q + x.a).join("")), loadWeather()]);
  if (no !== drawNo || !$("#cards")) return;
  const qs = [...document.querySelectorAll("#cards canvas")], wsx = [...document.querySelectorAll("#weathers canvas")], w = weatherOf(d);
  DESIGNS.forEach(([k], i) => CARD[k](qs[i].getContext("2d"), d, c.cards[i].q, c.cards[i].a, i ? photo : null));
  WEATHERS.forEach(([k], i) => drawWeather(wsx[i].getContext("2d"), k, d, w));
  $("#wNote").textContent = !w ? (wErr ? `날씨를 받지 못했습니다: ${wErr}` : "예보는 오늘부터 이레 동안만 나옵니다.") : `${new Date(W.at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}에 받은 예보${wErr ? " (새로 받지 못해 지난 예보를 씁니다)" : ""}`;
  // 공유 버튼을 누른 순간 바로 쓸 수 있게 미리 만들어 둔다
  const files = await Promise.all([...qs, ...(w ? wsx : [])].map(toPng));
  if (no !== drawNo) return;
  shots = { ready: true }; files.forEach((f, i) => { shots[i] = cardFile(f, d, i); });
  cardBar();
}

/* 오늘 보내기: 그룹마다 지난번 구성으로 미리 준비해 둔다 */
const isHome = () => S.cur === "home";
const outbox = {};
let homeNo = 0;
const summary = list => [[list.filter(i => i < 3).length, "명언"], [list.filter(i => i > 2).length, "날씨"]].filter(x => x[0]).map(([n, t]) => `${t} ${n}장`).join(", ");
// alive: 그사이 화면이 다시 그려졌으면 옛 작업은 결과를 남기지 않고 멈춘다
async function prepare(g, alive) {
  const d = D, c = current(g), photo = photos[ekey(g)] || null;
  await Promise.all([loadFonts(c.cards.map(x => x.q + x.a).join("")), loadWeather()]);
  if (!alive()) return null;
  const w = weatherOf(d), list = picked(g).filter(i => i < 3 || w), key = JSON.stringify([ymd(d), list, c.cards, w && W.at, !!photo]);
  if (outbox[g.id] && outbox[g.id].key === key) return outbox[g.id];
  const box = { key, list, day: ymd(d), ready: true, url: {} }, png = {};
  for (const i of list) {
    const cv = canvas(), x = cv.getContext("2d");
    if (i < 3) CARD[DESIGNS[i][0]](x, d, c.cards[i].q, c.cards[i].a, i ? photo : null); else drawWeather(x, WEATHERS[i - 3][0], d, w);
    png[i] = await toPng(cv); cv.width = cv.height = 0;
    if (!alive()) return null;
  }
  for (const i of list) { box[i] = cardFile(png[i], d, i); box.url[i] = URL.createObjectURL(box[i]); }
  if (outbox[g.id]) Object.values(outbox[g.id].url).forEach(u => URL.revokeObjectURL(u));
  return outbox[g.id] = box;
}
function sendGroup(g) {
  if (g.kind === "music") return sendText(g);
  const b = outbox[g.id];
  if (!b || b.day !== ymd(D)) return toast("카드를 그리고 있습니다. 잠시 뒤 다시 눌러 주세요.");
  return sendCards(b.list, g, b);
}
function homeBar() {
  const left = S.groups.filter(g => !E(g).sent), n = S.groups.length;
  if (left.length) bar([[`${left[0].name} 보내기 (${n - left.length + 1}/${n})`, () => sendGroup(left[0]), 1]]);
  else { bar([["모두 보냈습니다", () => {}, 1]]); $("#bar button").disabled = true; }
}
function renderHome() {
  const no = ++homeNo, d = D, diff = dayNo(D) - dayNo(today());
  drawNo++;
  const rows = S.groups.map(g => {
    const e = E(g), c = current(g), body = g.kind === "music" ? el("p", { className: "peek", textContent: c.full }) : el("div", { className: "thumbs" });
    const note = el("p", { className: "note", textContent: g.kind === "music" ? "글과 노래" : "카드를 그리고 있습니다." });
    const row = el("section", { className: "send" }, el("div", {}, el("h2", { textContent: g.name }), note), body,
      el("div", { className: "acts" }, el("button", { className: e.sent ? "" : "main", textContent: e.sent ? "다시 보내기" : "보내기", onclick: () => sendGroup(g) }), el("button", { textContent: "고치기", onclick: () => { S.cur = g.id; save(); render(); scrollTo(0, 0); } }), ...(e.sent ? [el("span", { className: "done", textContent: `${e.sent}에 보냄` })] : [])));
    row.dataset.g = g.id; return { g, row, body, note };
  });
  const hist = S.history.slice(-60).reverse().map(h => {
    const what = h.text ? h.text.split("\n").find(x => x.startsWith("“")) || h.text.split("\n")[0] : summary(h.list);
    return el("details", { className: "past" }, el("summary", {}, el("b", { textContent: h.name }), el("span", { textContent: `${+h.d.slice(5, 7)}월 ${+h.d.slice(8)}일 ${h.at}` }), el("small", { textContent: what })),
      el("p", { className: "peek all", textContent: h.text || h.cards.filter((x, i) => h.list.includes(i)).map(x => x.q + (x.a ? `\n- ${x.a}` : "")).concat(h.list.filter(i => i > 2).map(i => "날씨 카드: " + cardName(i))).join("\n\n") }),
      el("div", { className: "acts" }, el("button", { textContent: "가져와서 고치기", onclick: () => reuse(h) }), el("button", { className: "text danger", textContent: "이력에서 빼기", onclick: () => { S.history = S.history.filter(x => x !== h); save(); render(); } })));
  });
  $("#main").replaceChildren(el("p", { className: "lead", textContent: diff === 0 ? "오늘 보낼 것이 준비돼 있습니다. 아래 단추를 누르고 단톡방만 고르세요." : `${D.getMonth() + 1}월 ${D.getDate()}일에 보낼 내용입니다.` }), ...rows.map(r => r.row),
    el("section", { id: "history" }, el("h2", { textContent: "보낸 이력" }), ...(hist.length ? hist : [el("p", { textContent: "아직 없습니다. 보내기를 누르면 그룹별로 여기에 쌓입니다." })])));
  homeBar();
  (async () => {
    for (const { g, body, note } of rows) {
      if (g.kind !== "card") continue;
      const b = await prepare(g, () => no === homeNo && isHome()); if (!b) return;
      body.replaceChildren(...b.list.map(i => el("img", { src: b.url[i], alt: cardName(i) + " 카드" })));
      note.textContent = (summary(b.list) || "보낼 카드를 골라 주세요") + (E(g).pick ? "" : g.last ? " · 지난번과 같은 구성" : "") + (hasWeather() ? "" : " · 날씨 예보 없음");
    }
  })().catch(e => { log("미리 준비", e); toast("카드를 준비하지 못했습니다. 상태 점검을 확인해 주세요."); });
}
// 지난 글을 지금 날짜로 가져온다
function reuse(h) {
  const g = S.groups.find(x => x.id === h.gid && x.kind === (h.text ? "music" : "card")) || S.groups.find(x => x.kind === (h.text ? "music" : "card"));
  if (!g) return toast("이 내용을 넣을 그룹이 없습니다. 그룹을 먼저 만들어 주세요.");
  const c = current(g);
  if (h.text) setE({ text: Object.assign({}, E(g).text, { [`${c.turn}.${c.sel}`]: h.body.replace(/\d+월 \d+일 [일월화수목금토]요일/, `${D.getMonth() + 1}월 ${D.getDate()}일 ${DAYS[D.getDay()]}요일`).replace(h.hello || "\0", () => hello(D)) }), own: h.song, song: "own" }, g);
  else setE({ card: Object.assign({}, E(g).card, ...h.cards.map((x, i) => ({ [`${c.turn}.${i}`]: { q: x.q, a: x.a } }))), pick: h.list }, g);
  S.cur = g.id; save(); render(); scrollTo(0, 0); toast("가져왔습니다. 날짜는 바꿨으니 나머지 글을 확인해 주세요.");
}

function bar(items) { $("#bar").replaceChildren(...items.map(([t, fn, main]) => el("button", { textContent: t, className: main ? "main" : "", onclick: fn }))); }
// 보낸 것을 이력에 남기고, 다음 날 쓸 구성으로 기억한다
function mark(g, list) {
  const c = current(g), at = new Date().toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }), h = { d: ymd(D), at, gid: g.id, name: g.name, hello: hello(D) };
  if (g.kind === "music") { S.history.push(Object.assign(h, { text: c.full, body: c.body, song: { t: c.song.t, a: c.song.a, m: [], id: c.song.id } })); g.last = { sel: c.sel }; setE({ sent: at }, g); }
  else {
    const all = ALL.filter(i => list.includes(i) || (c.e.sentCards || []).includes(i)); // 같은 날 나눠 보낸 것은 합친다
    S.history.push(Object.assign(h, { list, cards: c.cards.map(x => ({ q: x.q, a: x.a })) }));
    const keep = picked(g); g.last = { sel: c.sel, wsel: c.wsel, pick: all }; setE({ sent: at, sentCards: all, pick: keep }, g);
  }
  render();
}
async function copyText(t, msg) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) {
    log("글 복사", e);
    const x = el("textarea", { value: t, style: "position:fixed;top:0;opacity:0" }); document.body.append(x); x.select();
    const ok = document.execCommand("copy"); x.remove();
    if (!ok) { toast("복사가 막혀 있습니다. 글을 길게 눌러 복사해 주세요."); return false; }
  }
  if (msg) toast(msg); return true;
}
async function sendText(g = group()) {
  const text = current(g).full;
  if (navigator.share) {
    try { await navigator.share({ text }); mark(g); return; }
    catch (e) { if (e.name === "AbortError") return; log("공유", e); }
  }
  if (await copyText(text, "이 기기는 바로 공유가 안 됩니다. 글을 복사했으니 단톡방에 붙여 넣으세요.")) mark(g);
}
const inKakao = /KAKAOTALK/i.test(navigator.userAgent);
const canFiles = files => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files })); } catch (e) { log("카드 공유 확인", e); return false; } };
// 기기 형편을 기록에 같이 남겨 원인을 바로 알 수 있게 한다
const deviceNote = files => `판 ${VERSION}, 파일 ${files.map(f => Math.round(f.size / 1024) + "KB").join("+")}, 공유 ${!!navigator.share}, 파일공유 ${canFiles(files)}, 카톡 안 ${inKakao}, ${navigator.userAgent}`;
async function sendCards(which = picked(), g = group(), src = shots) {
  if (!src.ready) return toast("카드를 그리고 있습니다. 잠시 뒤 다시 눌러 주세요.");
  const files = which.map(i => src[i]).filter(Boolean);
  if (!files.length) return toast(which.length ? "이 날짜의 날씨 예보가 없습니다." : "보낼 카드를 하나 이상 골라 주세요.");
  if (!canFiles(files)) { log("카드 공유", "이 브라우저는 그림 공유를 지원하지 않음. " + deviceNote(files)); return showCards(which, src, "이 화면에서는 그림을 바로 보낼 수 없습니다."); }
  try { await navigator.share({ files }); log("카드 공유", "공유 창에 넘김. " + deviceNote(files)); mark(g, which.filter(i => src[i])); }
  catch (e) {
    log("카드 공유", new Error(`${e.name}: ${e.message}. ${deviceNote(files)}`));
    if (e.name !== "AbortError") await showCards(which, src, "공유 창이 열리지 않았습니다.");
  }
}
async function showCards(which, src, why) {
  const list = which.filter(i => src[i]), pics = await Promise.all(list.map(i => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(src[i]); })));
  $("#cWhy").textContent = why + (inKakao ? " 카톡 안에서 열린 화면이라 그렇습니다. 아래 단추로 인터넷 앱에서 열어 주세요." : " 그림을 길게 눌러 저장하거나 공유하세요.");
  $("#cOut").hidden = !inKakao;
  $("#cPics").replaceChildren(...list.map((i, k) => el("figure", {}, el("img", { src: pics[k], alt: cardName(i) + " 카드" }), el("button", { type: "button", textContent: "저장", onclick: () => download(i, src) }))));
  $("#dCards").showModal();
}
$("#cOut").onclick = () => { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href); };
async function download(i, src = shots) {
  if (!src.ready) return toast("카드를 그리고 있습니다. 잠시 뒤 다시 눌러 주세요.");
  if (!shots[i]) return toast("이 날짜의 날씨 예보가 없습니다.");
  const u = URL.createObjectURL(src[i]), a = el("a", { href: u, download: src[i].name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10000); await new Promise(r => setTimeout(r, 350)); toast("저장했습니다. 내려받기 폴더를 확인하세요.");
}
async function copyImage(i) {
  if (!shots.ready) return toast("카드를 그리고 있습니다. 잠시 뒤 다시 눌러 주세요.");
  if (!shots[i]) return toast("이 날짜의 날씨 예보가 없습니다.");
  try { await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([shots[i]], { type: "image/png" }) })]); toast("카드를 복사했습니다. 단톡방에서 Ctrl+V로 붙여 넣으세요."); }
  catch (e) { log("카드 복사", e); toast("그림 복사가 막혀 있습니다. 카드 저장을 써 주세요."); }
}

$("#photo").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { photos[ekey()] = await createImageBitmap(f); render(); } catch (x) { log("사진 열기", x); toast("이 사진은 열 수 없습니다. JPG나 PNG로 넣어 주세요."); }
};
const go = n => { D = plus(D, n); render(); };
$("#prev").onclick = () => go(-1); $("#next").onclick = () => go(1); $("#today").onclick = () => { D = today(); render(); };

/* 그룹 */
let editing = null, idNo = 0;
const NAMES = ["가족방", "친구방", "동창회", "직장", "동호회", "모임", "이웃", "고객"];
// 같은 이름이 있으면 뒤에 번호를 붙인다
function freeName(base) { let n = base, k = 2; while (S.groups.some(g => g.name === n)) n = `${base} ${k++}`; return n; }
function addGroup(base, kind) { const g = { id: `g${Date.now()}-${++idNo}`, name: freeName(base), kind }; S.groups.push(g); save(); return g; }
const kindNow = () => document.querySelector("input[name=kind]:checked").value;
function chips() {
  $("#gChips").replaceChildren(...NAMES.map(n => {
    const have = S.groups.filter(g => g.name === n || g.name.startsWith(n + " ")).length;
    return el("button", { type: "button", textContent: n + (!editing && have ? ` (${have})` : ""), onclick: () => {
      if (editing) { $("#gName").value = n; return; }
      const g = addGroup(n, kindNow()); chips(); render(); toast(`'${g.name}' 그룹을 추가했습니다.`);
    } });
  }));
}
function openGroup(g) {
  editing = g; $("#gTitle").textContent = g ? "그룹 고치기" : "그룹 추가"; $("#gName").value = g ? g.name : ""; $("#gDel").hidden = !g || S.groups.length < 2;
  $("#gHint").textContent = g ? "이름을 누르거나 아래에 직접 적으세요." : "이름을 누르면 바로 추가됩니다. 여러 개를 이어서 눌러도 됩니다.";
  $("#gLabel").textContent = g ? "그룹 이름" : "다른 이름으로 추가 (비워 두면 자동으로 붙습니다)"; $("#gSave").textContent = g ? "저장" : "추가"; chips();
  document.querySelector(`input[name=kind][value=${g ? g.kind : "music"}]`).checked = true; $("#dGroup").showModal();
}
$("#addGroup").onclick = () => openGroup(null); $("#editGroup").onclick = () => openGroup(group());
$("#gSave").onclick = () => {
  const name = $("#gName").value.trim(), kind = kindNow();
  if (!name && editing) return toast("그룹 이름을 적어 주세요.");
  if (editing) { if (editing.kind !== kind) for (const k in S.edits) if (k.endsWith("|" + editing.id)) delete S.edits[k]; if (editing.kind !== kind) delete editing.last; Object.assign(editing, { name, kind }); }
  else { const g = addGroup(name || "단톡방", kind); if (!isHome()) S.cur = g.id; toast(`'${g.name}' 그룹을 추가했습니다.`); }
  save(); $("#dGroup").close(); render();
};
$("#gName").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("#gSave").click(); } };
$("#gDel").onclick = () => { if (!confirm(`'${editing.name}' 그룹을 지울까요?`)) return; S.groups = S.groups.filter(g => g !== editing); S.cur = "home"; save(); $("#dGroup").close(); render(); };

/* 여러 그룹 한 번에 삭제 */
function delState() {
  const boxes = [...document.querySelectorAll("#dList input")], n = boxes.filter(b => b.checked).length, all = n === boxes.length;
  $("#dAll").checked = all; $("#dAll").indeterminate = n > 0 && !all;
  $("#dGo").textContent = n ? `고른 ${n}개 삭제` : "삭제"; $("#dGo").disabled = !n || all;
  $("#dHint").textContent = all ? "그룹은 하나 이상 있어야 합니다. 남길 그룹의 체크를 풀어 주세요." : "지울 그룹을 고르세요. 보낸 이력은 그대로 남습니다.";
}
$("#delGroups").onclick = () => {
  $("#dList").replaceChildren(...S.groups.map(g => { const b = el("input", { type: "checkbox", value: g.id, onchange: delState }); return el("label", { className: "opt" }, b, el("span", {}, g.name, el("small", { textContent: g.kind === "music" ? "글과 노래" : "명언과 날씨 카드" }))); }));
  delState(); $("#dDel").showModal();
};
$("#dAll").onchange = e => { document.querySelectorAll("#dList input").forEach(b => { b.checked = e.target.checked; }); delState(); };
$("#dGo").onclick = () => {
  const ids = [...document.querySelectorAll("#dList input:checked")].map(b => b.value), gone = S.groups.filter(g => ids.includes(g.id));
  if (!gone.length || gone.length === S.groups.length) return;
  if (!confirm(`그룹 ${gone.length}개를 지울까요?\n${gone.map(g => g.name).join(", ")}`)) return;
  S.groups = S.groups.filter(g => !ids.includes(g.id));
  for (const k in S.edits) if (ids.includes(k.split("|")[1])) delete S.edits[k];
  if (ids.includes(S.cur)) S.cur = "home";
  save(); $("#dDel").close(); render(); toast(`그룹 ${gone.length}개를 지웠습니다.`);
};

/* 상태 점검: 고칠 수 있는 것은 그 자리에서 다시 해 본다 */
async function healthCheck() {
  const out = [], add = (name, ok, why) => out.push({ name, ok, why });
  try { localStorage.setItem("morning.t", "1"); localStorage.removeItem("morning.t"); add("저장", true, "고친 글이 이 기기에 남습니다."); } catch (e) { add("저장", false, e.message); }
  await loadWeather(!weatherOf(today()) || !!wErr);
  add("날씨", !wErr && !!weatherOf(today()), wErr || (weatherOf(today()) ? `${CITIES.length}개 지역 예보를 받았습니다.` : "오늘 예보가 비어 있습니다."));
  await loadFonts("가나다");
  const miss = [["Pretendard Variable", "본문"], ["Gowun Batang", "바탕"], ["Nanum Pen Script", "손글씨"], ["Black Han Sans", "숫자"]].filter(([f]) => ![...document.fonts].some(x => x.family.replace(/["']/g, "") === f && x.status === "loaded"));
  add("글꼴", !miss.length, miss.length ? `받지 못한 글꼴: ${miss.map(x => x[1]).join(", ")}. 기본 글꼴로 대신 그립니다.` : "네 가지 모두 준비됐습니다.");
  const pic = canFiles([new File([new Uint8Array(8)], "a.png", { type: "image/png" })]);
  add("글 보내기", true, navigator.share ? "공유 창으로 보낼 수 있습니다." : "공유 창이 없어 복사로 대신합니다.");
  add("카드 보내기", true, pic ? "그림도 공유 창으로 보낼 수 있습니다." : inKakao ? "카톡 안에서 열린 화면이라 그림을 못 보냅니다. 인터넷 앱에서 열어 주세요." : "그림 공유가 안 되는 화면이라 저장해서 보내야 합니다.");
  return out;
}
async function showLog() {
  if (!$("#dLog").open) $("#dLog").showModal();
  $("#checks").replaceChildren(el("li", {}, el("b", { textContent: "점검 중" }), "잠시만 기다려 주세요."));
  const r = await healthCheck();
  $("#checks").replaceChildren(...r.map(x => el("li", {}, el("b", { className: x.ok ? "ok" : "bad", textContent: x.ok ? "정상" : "문제" }), `${x.name}: ${x.why}`)));
  $("#log").textContent = `판 ${VERSION} · 바로 추가 ${askInstall ? "됨" : "안 됨"} · ${navigator.userAgent}\n` + (readLog().slice().reverse().join("\n") || "기록된 오류가 없습니다.");
}
$("#openLog").onclick = showLog; $("#recheck").onclick = showLog;
$("#logCopy").onclick = () => copyText($("#log").textContent, "기록을 복사했습니다.");
$("#logClear").onclick = () => { localStorage.removeItem(LOGKEY); $("#log").textContent = "기록된 오류가 없습니다."; };

/* 홈 화면에 추가: 브라우저가 허락하면 바로 묻고, 아니면 그 기기에 맞는 순서를 보여 준다 */
let askInstall = null;
function installGuide(ua, touch = 0) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1), kakao = /KAKAOTALK/i.test(ua), inapp = kakao || /NAVER\(|Instagram|FBAN|FBAV|Line\//.test(ua);
  if (inapp) return { where: (kakao ? "카톡" : "다른 앱") + " 안에서 열려 있어 여기서는 추가할 수 없습니다.", steps: ["아래 '주소 복사'를 누릅니다.", `${ios ? "사파리" : "크롬이나 삼성 인터넷"}를 열고 주소 칸에 붙여 넣습니다.`, "열린 화면에서 '홈 화면에 추가'를 다시 누릅니다."], out: kakao };
  if (ios) return { where: "아이폰, 아이패드에서 추가하는 순서입니다.", steps: ["공유 단추를 누릅니다. 네모에서 화살표가 위로 나온 모양이고, 화면 아래나 주소 칸 옆에 있습니다.", "목록을 위로 밀어 '홈 화면에 추가'를 누릅니다.", "오른쪽 위 '추가'를 누릅니다."] };
  if (/SamsungBrowser/.test(ua)) return { where: "삼성 인터넷에서 추가하는 순서입니다.", steps: ["화면 오른쪽 아래의 줄 세 개(≡)를 누릅니다.", "'현재 페이지 추가'를 누릅니다.", "'홈 화면'을 고르고 '추가'를 누릅니다."] };
  if (/Android/.test(ua)) return { where: "안드로이드 휴대폰에서 추가하는 순서입니다.", steps: ["주소 칸 오른쪽의 점 세 개(⋮)를 누릅니다.", "'홈 화면에 추가'를 누릅니다.", "'설치'나 '추가'를 누릅니다."] };
  return { where: "컴퓨터에서는 즐겨찾기가 가장 쉽습니다.", steps: ["Ctrl 키를 누른 채 D를 누릅니다.", "'완료'를 누릅니다. 다음부터 즐겨찾기에서 엽니다."] };
}
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const showInst = () => { $("#openInst").hidden = installed(); };
function openInst() {
  const g = installGuide(navigator.userAgent, navigator.maxTouchPoints);
  $("#iWhere").textContent = g.where; $("#iSteps").replaceChildren(...g.steps.map(t => el("li", { textContent: t }))); $("#iOut").hidden = !g.out;
  $("#iElse").textContent = "메뉴가 다르거나 안 되면 즐겨찾기에 넣어 두셔도 똑같이 쓸 수 있습니다."; $("#dInst").showModal();
}
addEventListener("beforeinstallprompt", e => { e.preventDefault(); askInstall = e; });
addEventListener("appinstalled", () => { askInstall = null; $("#openInst").hidden = true; toast("홈 화면에 추가했습니다."); });
$("#openInst").onclick = async () => {
  const ask = askInstall; askInstall = null; // 한 번 물은 신호는 다시 쓸 수 없다
  if (!ask) return openInst();
  try { await ask.prompt(); const r = await ask.userChoice; if (r.outcome !== "accepted") openInst(); }
  catch (e) { log("홈 화면에 추가", e); openInst(); }
};
$("#iCopy").onclick = async () => { const u = location.origin + location.pathname; try { await navigator.clipboard.writeText(u); toast("주소를 복사했습니다."); } catch (e) { log("주소 복사", e); prompt("아래 주소를 길게 눌러 복사하세요.", u); } };
$("#iOut").onclick = () => $("#cOut").onclick();
showInst();

/* 켜 둔 채 날이 바뀌면 새 날짜로 넘긴다 */
function rollover() { const t = ymd(today()); if (t !== openedOn) { if (ymd(D) === openedOn) D = today(); openedOn = t; render(); } }
document.addEventListener("visibilitychange", () => { if (!document.hidden) rollover(); }); setInterval(rollover, 60000);

if (location.protocol.startsWith("http")) {
  if ("serviceWorker" in navigator && !location.search.includes("selftest")) navigator.serviceWorker.register("sw.js").catch(e => log("오프라인 준비", e));
}
render();
if (location.search.includes("selftest")) document.head.append(el("script", { src: "검사/selftest.js" }));
