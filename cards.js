// 카드 그리기 (1080 x 1350)
const CW = 1080, CH = 1350;
const DAYS = "일월화수목금토", HANJA = "日月火水木金土";
const F = { sans: "Pretendard", serif: "'Gowun Batang'", pen: "'Nanum Pen Script'", num: "'Black Han Sans'" };
const inkOf = d => d.getDay() === 0 ? "#c8322b" : d.getDay() === 6 ? "#1f5fae" : "#14604a";

function lunar(d) {
  const p = new Intl.DateTimeFormat("en-u-ca-dangi", { month: "numeric", day: "numeric" }).formatToParts(d);
  const v = t => (p.find(x => x.type === t) || {}).value || "";
  const m = v("month"), leap = /bis/.test(m);
  return { m: parseInt(m), d: parseInt(v("day")), leap };
}
function wrap(c, text, max) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const w of para.split(" ")) {
      const t = line ? line + " " + w : w;
      if (c.measureText(t).width <= max) { line = t; continue; }
      if (line) out.push(line);
      line = "";
      for (const ch of w) { if (line && c.measureText(line + ch).width > max) { out.push(line); line = ""; } line += ch; }
    }
    out.push(line);
  }
  return out;
}
// 칸에 들어갈 때까지 글자를 줄인다
function fit(c, text, font, weight, size, max, maxH, lh) {
  const paras = String(text).split("\n").length;
  for (let s = size; ; s -= 2) {
    c.font = `${weight} ${s}px ${font}`;
    let lines = wrap(c, text, max);
    // 일부러 나눈 줄은 되도록 그대로 지킨다
    if (paras > 1 && lines.length > paras && s > size * .72) continue;
    if (lines.length * s * lh > maxH && s > 22) continue;
    // 끝줄에 한 낱말만 남지 않게 줄 길이를 고르게 맞춘다
    if (lines.length > paras) for (let m = max - 20; m > max * .5; m -= 20) { const t = wrap(c, text, m); if (t.length > lines.length) break; lines = t; }
    return { lines, s, lh: s * lh };
  }
}
function put(c, f, x, y) { f.lines.forEach((l, i) => c.fillText(l, x, y + i * f.lh)); return y + f.lines.length * f.lh; }
function cover(c, img) {
  const k = Math.max(CW / img.width, CH / img.height), w = img.width * k, h = img.height * k;
  c.drawImage(img, (CW - w) / 2, (CH - h) / 2, w, h);
}
function grad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([p, k]) => g.addColorStop(p, k)); return g; }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function drawMoon(c, x, y, r, day, ink) {
  const a = (day - 1) / 29.53 * Math.PI * 2, k = Math.cos(a), wax = day <= 15;
  c.fillStyle = ink; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = "#fffdf6"; c.beginPath();
  // 밝은 쪽: 차오를 때 오른쪽, 기울 때 왼쪽
  c.arc(x, y, r - 3, -Math.PI / 2, Math.PI / 2, !wax);
  c.ellipse(x, y, Math.abs(k) * (r - 3), r - 3, 0, Math.PI / 2, -Math.PI / 2, wax ? k > 0 : k < 0);
  c.fill();
}

const CARD = {
  // 1. 뜯어 쓰는 일력
  calendar(c, d, q, a) {
    const ink = inkOf(d), l = lunar(d);
    c.fillStyle = "#fffdf6"; c.fillRect(0, 0, CW, CH);
    c.fillStyle = ink; c.fillRect(0, 0, CW, 54);
    c.fillStyle = "#fffdf6"; for (const x of [270, 810]) { c.beginPath(); c.arc(x, 27, 13, 0, 7); c.fill(); }
    c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `700 84px ${F.serif}`; c.fillText(HANJA[d.getDay()], 200, 175);
    c.font = `500 30px ${F.sans}`; c.fillText(DAYS[d.getDay()] + "요일", 200, 245);
    c.font = `400 104px ${F.num}`; c.fillText(d.getMonth() + 1, 540, 172);
    c.font = `500 30px ${F.sans}`; c.fillText("월", 540, 245);
    drawMoon(c, 880, 168, 42, l.d, ink);
    c.fillStyle = ink; c.font = `500 30px ${F.sans}`; c.fillText(`음력 ${l.leap ? "윤" : ""}${l.m}월 ${l.d}일`, 880, 245);
    for (const x of [370, 710]) for (let y = 120; y < 262; y += 7) c.fillRect(x, y, 6, 2.5);
    c.font = `400 640px ${F.num}`; c.textBaseline = "alphabetic";
    const m = c.measureText(d.getDate()), k = Math.min(1, 900 / m.width);
    c.save(); c.translate(540, 0); c.scale(k, 1);
    const h = m.actualBoundingBoxAscent; c.fillText(d.getDate(), 0, 590 + h / 2); c.restore();
    c.textBaseline = "middle"; c.textAlign = "left";
    const f = fit(c, q, F.sans, 600, 46, 900, 290, 1.55), dot = y => { for (let x = 90; x < 990; x += 7) c.fillRect(x, y, 2.5, 6); };
    const y0 = 915; dot(y0);
    f.lines.forEach((t, i) => { c.fillText(t, 90, y0 + f.lh * (i + .54)); dot(y0 + f.lh * (i + 1)); });
    if (a) { c.textAlign = "right"; c.font = `500 32px ${F.sans}`; c.fillText(a, 990, y0 + f.lines.length * f.lh + 44); }
  },
  // 2. 새벽 강가
  river(c, d, q, a, photo) {
    if (photo) { cover(c, photo); c.fillStyle = "rgba(255,250,242,.42)"; c.fillRect(0, 0, CW, CH); }
    else {
      const r = rng(d.getDate() * 31 + d.getMonth());
      c.fillStyle = grad(c, 0, 900, [[0, "#a9b6cb"], [.45, "#dcd3d4"], [.8, "#f5d9bd"], [1, "#efc3a4"]]); c.fillRect(0, 0, CW, 900);
      for (let i = 0; i < 16; i++) { const x = r() * CW, y = 90 + r() * 720, w = 220 + r() * 420; const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, "rgba(255,248,240,.38)"); g.addColorStop(1, "rgba(255,248,240,0)"); c.save(); c.translate(x, y); c.scale(w, 22 + r() * 30); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); }
      const hill = (y, h, col, s) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 905); for (let x = 0; x <= CW; x += 12) c.lineTo(x, y - h * (.5 + .3 * Math.sin(x / 170 + s) + .2 * Math.sin(x / 61 + s * 2)) * (.35 + .65 * Math.abs(x / CW - .56) * 1.8)); c.lineTo(CW, 905); c.fill(); };
      hill(890, 80, "#a79fa6", 1); hill(900, 62, "#6e716d", 3.4);
      c.fillStyle = grad(c, 896, 1230, [[0, "#e8c0a6"], [.4, "#c9b1b0"], [1, "#8f97a6"]]); c.fillRect(0, 896, CW, 454);
      for (let i = 0; i < 170; i++) { const t = r(), y = 902 + t * t * 330; c.fillStyle = `rgba(255,240,226,${.1 + r() * .22})`; c.fillRect(r() * CW - 60, y, 40 + r() * 190 * (t + .3), 1 + t * 2.4); }
      c.beginPath(); c.moveTo(0, 1090); c.bezierCurveTo(230, 1110, 330, 1210, 520, 1240); c.bezierCurveTo(760, 1275, 900, 1290, 1080, 1345); c.lineTo(1080, 1350); c.lineTo(0, 1350); c.closePath();
      c.fillStyle = grad(c, 1090, 1350, [[0, "#c9ab8e"], [1, "#8d705a"]]); c.fill(); c.lineWidth = 9; c.strokeStyle = "rgba(255,248,240,.75)"; c.stroke();
    }
    c.fillStyle = "#2b2522"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `400 34px ${F.serif}`; c.fillText(`${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`, 540, 170);
    const f = fit(c, q, F.serif, 700, 68, 860, 480, 1.6), y = 500 - f.lines.length * f.lh / 2;
    const e = put(c, f, 540, y + f.lh / 2);
    if (a) { c.font = `400 36px ${F.serif}`; c.fillText(a, 540, e + 40); }
  },
  // 3. 손글씨와 열기구
  pen(c, d, q, a, photo) {
    if (photo) { cover(c, photo); c.fillStyle = "rgba(255,252,246,.4)"; c.fillRect(0, 0, CW, CH); }
    else {
      const r = rng(d.getDate() * 77 + d.getMonth());
      c.fillStyle = grad(c, 0, 1130, [[0, "#8fa7b8"], [.5, "#dfe0d8"], [.85, "#fbe2b4"], [1, "#f3b980"]]); c.fillRect(0, 0, CW, CH);
      const balloon = (x, y, s, col, col2) => {
        c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col;
        const body = () => { c.beginPath(); c.moveTo(-14, 62); c.bezierCurveTo(-30, 34, -56, 18, -56, -14); c.bezierCurveTo(-56, -78, 56, -78, 56, -14); c.bezierCurveTo(56, 18, 30, 34, 14, 62); c.closePath(); };
        body(); c.fill(); c.save(); body(); c.clip(); c.fillStyle = col2; for (const k of [-34, 0, 34]) { c.beginPath(); c.ellipse(k, -4, 7, 74, 0, 0, 7); c.fill(); } c.restore();
        c.strokeStyle = "#4a3b30"; c.lineWidth = 2; c.beginPath(); c.moveTo(-12, 62); c.lineTo(-9, 82); c.moveTo(12, 62); c.lineTo(9, 82); c.stroke();
        c.fillStyle = "#5b4636"; c.fillRect(-11, 82, 22, 16); c.restore();
      };
      const cols = [["#c4472f", "#f0c27a"], ["#2f6f73", "#e9dcb8"], ["#d98a2b", "#fff0cf"], ["#7a3b33", "#e2a45f"]];
      for (let i = 0; i < 9; i++) balloon(60 + r() * 960, 860 + r() * 190, .16 + r() * .22, ...cols[i % 4]);
      balloon(175, 905, 1.25, ...cols[0]); balloon(880, 800, .72, ...cols[1]);
      const ridge = (y, h, col, s) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, CH); for (let x = 0; x <= CW; x += 10) c.lineTo(x, y - h * Math.abs(Math.sin(x / 210 + s)) - h * .35 * Math.abs(Math.sin(x / 47 + s))); c.lineTo(CW, CH); c.fill(); };
      ridge(1150, 60, "#c78f6b", .4); ridge(1215, 80, "#94614c", 2.2); ridge(1300, 80, "#553a33", 4);
    }
    c.fillStyle = "#26211f"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `600 30px ${F.sans}`; const tag = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`, w = c.measureText(tag).width + 56;
    c.strokeStyle = "#26211f"; c.lineWidth = 2; c.beginPath(); c.roundRect(540 - w / 2, 124, w, 58, 29); c.stroke(); c.fillText(tag, 540, 154);
    const f = fit(c, q, F.pen, 400, 108, 900, 430, 1.22), y = 445 - f.lines.length * f.lh / 2;
    const e = put(c, f, 540, y + f.lh / 2);
    if (a) { c.font = `400 56px ${F.pen}`; c.fillText(`- ${a} -`, 540, e + 30); }
  }
};
const DESIGNS = [["calendar", "일력"], ["river", "새벽 강가"], ["pen", "손글씨"]];

/* 날씨 */
function sky(code) {
  if (code <= 1) return ["sun", "맑음"]; if (code === 2) return ["part", "구름 조금"]; if (code === 3) return ["cloud", "흐림"];
  if (code === 45 || code === 48) return ["fog", "안개"]; if (code >= 95) return ["storm", "천둥번개"];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ["snow", "눈"]; return ["rain", "비"];
}
function icon(c, kind, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 4; c.lineCap = c.lineJoin = "round"; c.strokeStyle = "#3c434c";
  const sun = (x, y, r) => { c.strokeStyle = "#3c434c"; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7)); c.lineTo(x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14)); c.stroke(); } c.fillStyle = "#f3a64b"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); };
  const cloud = (x, y, k, col) => { c.save(); c.translate(x, y); c.scale(k, k); c.beginPath(); c.arc(-18, 6, 13, Math.PI * .5, Math.PI * 1.45); c.arc(-3, -7, 17, Math.PI * 1.1, Math.PI * 1.85); c.arc(19, 5, 14, Math.PI * 1.5, Math.PI * .5); c.closePath(); c.fillStyle = col; c.fill(); c.stroke(); c.restore(); };
  if (kind === "sun") sun(0, 0, 20);
  else if (kind === "part") { sun(10, -8, 14); cloud(-5, 9, .95, "#fff"); }
  else if (kind === "cloud") { cloud(12, -7, .8, "#c9d0d7"); cloud(-5, 6, 1, "#fff"); }
  else if (kind === "fog") { for (const [y, w] of [[-14, 22], [0, 30], [14, 22]]) { c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke(); } }
  else {
    cloud(0, -8, 1, kind === "snow" ? "#fff" : "#c9d0d7");
    if (kind === "rain") { c.strokeStyle = "#2f76bd"; for (const x of [-15, 0, 15]) { c.beginPath(); c.moveTo(x + 3, 18); c.lineTo(x - 3, 30); c.stroke(); } }
    if (kind === "snow") { c.fillStyle = "#4f94cf"; for (const x of [-15, 0, 15]) { c.beginPath(); c.arc(x, x ? 21 : 29, 4.5, 0, 7); c.fill(); } }
    if (kind === "storm") { c.fillStyle = "#e9a51f"; c.beginPath(); c.moveTo(4, 8); c.lineTo(-9, 25); c.lineTo(0, 25); c.lineTo(-5, 38); c.lineTo(11, 20); c.lineTo(2, 20); c.closePath(); c.fill(); }
  }
  c.restore();
}
const WEATHERS = [["am", "전국 오전"], ["pm", "전국 오후"], ["both", "오전·오후 한 장"]];
function drawWeather(c, mode, d, w) {
  const date = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`;
  c.textBaseline = "middle";
  const note = "자료 Open-Meteo 예보";
  if (!w) {
    c.fillStyle = "#e3ecf2"; c.fillRect(0, 0, CW, CH); c.fillStyle = "#26333d"; c.textAlign = "center";
    c.font = `700 54px ${F.sans}`; c.fillText("이 날짜의 예보가 없습니다", 540, 640); c.font = `500 34px ${F.sans}`; c.fillText("상태 점검에서 원인을 볼 수 있습니다", 540, 710); return;
  }
  if (mode === "both") {
    c.fillStyle = "#f4f7f5"; c.fillRect(0, 0, CW, CH);
    c.fillStyle = "#17415f"; c.fillRect(0, 0, CW, 196);
    c.fillStyle = "#fff"; c.textAlign = "left"; c.font = `800 66px ${F.sans}`; c.fillText("오전·오후 날씨", 60, 78); c.textAlign = "right"; c.font = `600 38px ${F.sans}`; c.fillText(date, 1020, 80);
    c.textAlign = "center"; c.font = `600 32px ${F.sans}`; for (const x of [275, 795]) { c.fillText("오전", x, 158); c.fillText("오후", x + 145, 158); }
    w.forEach((v, i) => {
      const col = Math.floor(i / 11), x = 50 + col * 520, y = 256 + (i % 11) * 96;
      c.fillStyle = "#d5dfdf"; c.fillRect(x, y + 47, 460, 2);
      c.textAlign = "left"; c.fillStyle = "#1d2a33"; c.font = `700 38px ${F.sans}`; c.fillText(v.name, x + 6, y);
      [[v.amCode, v.min, 195, "#1f5fae"], [v.pmCode, v.max, 340, "#b5382c"]].forEach(([k, t, dx, col]) => { icon(c, sky(k)[0], x + dx, y, .74); c.textAlign = "left"; c.fillStyle = col; c.font = `700 38px ${F.sans}`; c.fillText(t + "°", x + dx + 34, y); });
    });
    c.textAlign = "right"; c.fillStyle = "#61717c"; c.font = `500 26px ${F.sans}`; c.fillText(note, 1030, 1322); return;
  }
  const am = mode === "am";
  c.fillStyle = am ? grad(c, 0, CH, [[0, "#8fb9dc"], [1, "#dcebf5"]]) : grad(c, 0, CH, [[0, "#6fa3cb"], [1, "#f3dfc3"]]); c.fillRect(0, 0, CW, CH);
  const X = lon => 40 + (lon - 124.6) * 158, Y = lat => 210 + (38.65 - lat) * 198;
  c.fillStyle = "#fbfaf5"; c.strokeStyle = "#b9c6c8"; c.lineWidth = 2; c.lineJoin = "round";
  for (const r of KOREA) { c.beginPath(); r.forEach(([a, b], i) => i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b))); c.closePath(); c.fill(); c.stroke(); }
  c.textAlign = "left"; c.fillStyle = "#12344d"; c.font = `800 76px ${F.sans}`; c.fillText(am ? "오전 날씨" : "오후 날씨", 50, 82);
  c.font = `600 38px ${F.sans}`; c.fillText(`${date}  ${am ? "아침 최저" : "낮 최고"}`, 52, 152);
  c.textAlign = "center";
  w.forEach((v, i) => {
    const x = CITIES[i][3], y = CITIES[i][4], t = am ? v.min : v.max;
    c.fillStyle = "#fff"; c.strokeStyle = "#a9b8bf"; c.lineWidth = 2; c.beginPath(); c.roundRect(x - 57, y - 73, 114, 146, 10); c.fill(); c.stroke();
    c.fillStyle = "#1d2a33"; c.font = `700 32px ${F.sans}`; c.fillText(v.name, x, y - 48);
    icon(c, sky(am ? v.amCode : v.pmCode)[0], x, y + 4, .86);
    c.fillStyle = t < 0 ? "#1f5fae" : "#b5382c"; c.font = `800 34px ${F.sans}`; c.fillText(t + "°", x + 4, y + 53);
  });
  c.textAlign = "right"; c.fillStyle = "#38505f"; c.font = `500 26px ${F.sans}`; c.fillText(note, 1040, 1312);
}
