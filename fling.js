const $ = id => document.getElementById(id);
const R = n => Math.random() * n | 0;
const ASK = {DEADLINE: "When’s it due?", ROOM: "Which room?", RESULT: "What was the result?", FILE: "Which file?"};
const GOT = {DEADLINE: "Deadline locked.", ROOM: "Room locked.", RESULT: "Result locked.", FILE: "File locked."};
const APPS = [["ChatGPT", "#e9fff4"], ["Claude", "#ffb48a"], ["Gemini", "#a9c8ff"], ["Grok", "#d9d9d9"]];
const TOPICS = ["DEADLINE", "ROOM", "RESULT", "FILE"];
const BASE = {
  DEADLINE: ["5:00", "6:00", "5:30", "6:30"],
  ROOM: ["B-204", "B-402", "C-110", "B-240"],
  RESULT: ["16%", "18%", "61%", "12%"],
  FILE: ["v3.pdf", "v2.pdf", "v8.pdf", "final.pdf"]
};
const TRICKS = {
  blackout: "BLACKOUT: requests vanish after a moment.",
  shuffle: "SHUFFLE: your hand moves while you work."
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const demo = new URLSearchParams(location.search).has("demo");

let BOSS = {target: null, trick: null};
let DATA = structuredClone(BASE);
let guided = false, log = "", cards = [], wins = [], S = null, sel = null, ac, muted = false, runId = 0, paused = false;
let mem = {best: 0, weak: null, taught: false, muted: false};
try { Object.assign(mem, JSON.parse(localStorage.getItem("fl"))); } catch {}
muted = !!mem.muted;

const say = t => { $("msg").textContent = t; };
const coach = t => {
  if (!guided && !demo) { $("coach").hidden = true; return; }
  $("coach").hidden = !t;
  $("coach").textContent = t || "";
};
const save = () => { try { localStorage.setItem("fl", JSON.stringify(mem)); } catch {} };
const el = (t, x) => Object.assign(document.createElement(t), {textContent: x || ""});

function beep(f, d = .08) {
  if (muted) return;
  try {
    ac ||= new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "square"; o.frequency.value = f; g.gain.value = .04;
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
  } catch {}
}
function boom(node, color) {
  if (calm) return;
  const r = node.getBoundingClientRect();
  for (let i = 0; i < 22; i++) {
    const p = document.createElement("i");
    p.className = "p";
    p.style.cssText = `left:${r.x + r.width / 2}px;top:${r.y + r.height / 2}px;background:${color}`;
    document.body.append(p);
    p.animate([{ }, {transform: `translate(${R(300) - 150}px,${R(300) - 150}px) rotate(${R(720)}deg)`, opacity: 0}], 500).onfinish = () => p.remove();
  }
}
function shake() {
  navigator.vibrate?.(90);
  if (!calm) $("play").animate({transform: ["none", "translate(-12px,4px)", "translate(10px,-6px)", "none"]}, 220);
}

function show(id) {
  $("title").hidden = id !== "title";
  $("play").hidden = id !== "play";
}
function paintMute() {
  $("mute").textContent = muted ? "Sound off" : "Sound on";
  $("mute").setAttribute("aria-pressed", muted ? "true" : "false");
}
function paintTitle() {
  $("title-best").textContent = mem.best || 0;
  $("title-shifts").textContent = mem.shifts || 0;
}
function freezePeeks() {
  const now = Date.now();
  cards.forEach(c => {
    if (c.pinned || c.peekLeft == null) return;
    clearTimeout(c.t);
    c.peekLeft = Math.max(0, c.peekLeft - (now - (c.peekAt || now)));
  });
}
function armPeek(c) {
  clearTimeout(c.t);
  if (c.pinned || c.peekLeft == null) return;
  c.peekAt = Date.now();
  c.t = setTimeout(() => {
    c.peekLeft = null;
    c.el.classList.add("down");
    paint(c);
  }, c.peekLeft);
}
function resumePeeks() {
  cards.forEach(c => {
    if (c.pinned || c.peekLeft == null) return;
    if (c.peekLeft <= 0) {
      c.peekLeft = null;
      c.el.classList.add("down");
      paint(c);
    } else armPeek(c);
  });
}
function setPaused(on) {
  if ($("play").hidden) return;
  if (on === paused) {
    $("pause-screen").hidden = !on;
    $("pause").textContent = on ? "Paused" : "Pause";
    return;
  }
  paused = on;
  $("pause-screen").hidden = !on;
  $("pause").textContent = on ? "Paused" : "Pause";
  if (on) freezePeeks();
  else {
    resumePeeks();
    if (S) S.last = performance.now();
  }
}
function openHelp() {
  if (!$("play").hidden) {
    if (!paused) freezePeeks();
    paused = true;
    $("pause").textContent = "Paused";
    if (S) S.last = performance.now();
  }
  $("howto").hidden = false;
}
function closeHelp() {
  $("howto").hidden = true;
  if (!$("play").hidden && paused) $("pause-screen").hidden = false;
}

wins = APPS.map(([n]) => {
  const node = document.createElement("div");
  node.className = "w";
  node.innerHTML = "<span></span><b></b><i></i>";
  node.children[0].textContent = n;
  node.tabIndex = 0;
  node.setAttribute("role", "button");
  node.setAttribute("aria-label", n + " chat");
  $("wins").append(node);
  const w = {el: node, n, want: null, left: 0, max: 1, wait: 0, bad: false};
  node.onclick = () => { if (sel) { feed(sel, w); pick(null); } };
  node.onkeydown = e => {
    if ((e.key === "Enter" || e.key === " ") && sel) { e.preventDefault(); feed(sel, w); pick(null); }
  };
  return w;
});

function faceLabel(c) {
  const hidden = c.el.classList.contains("down") && !c.pinned;
  c.el.setAttribute("aria-label", hidden ? "Face-down card" : c.topic + " " + c.value);
}
function paint(c) {
  c.el.replaceChildren();
  if (c.el.classList.contains("down") && !c.pinned) {
    const back = el("span", "CC"); back.className = "back";
    c.el.append(back);
  } else {
    const topic = el("span", c.topic); topic.className = "topic";
    const value = el("span", c.value); value.className = "value";
    c.el.append(topic, value);
  }
  faceLabel(c);
}
function shuffleHand() {
  cards.sort(() => Math.random() - .5).forEach(c => $("hand").append(c.el));
}
function peek(c, ms = 1100) {
  c.el.classList.remove("down");
  paint(c);
  clearTimeout(c.t);
  if (c.pinned) { c.peekLeft = null; return; }
  c.peekLeft = ms;
  if (paused) return;
  armPeek(c);
}
function pick(c) {
  sel?.el.classList.remove("sel");
  sel = c;
  c?.el.classList.add("sel");
  if (c && S) {
    const hidden = c.el.classList.contains("down") && !c.pinned;
    say(hidden ? "Selected a blank card. Fling it, or tap a chat." : "Selected " + c.topic + ". Fling it, or tap a chat.");
  }
}
function deal() {
  $("hand").replaceChildren();
  cards = TOPICS.map(topic => {
    const node = document.createElement("button");
    node.className = "c";
    node.type = "button";
    const c = {el: node, topic, truth: DATA[topic][R(4)], fake: false, pinned: false};
    c.value = c.truth;
    paint(c);
    $("hand").append(node);
    node.addEventListener("pointerdown", e => startDrag(e, c));
    return c;
  });
}

function startDrag(e, c) {
  const node = c.el;
  node.setPointerCapture(e.pointerId);
  const x = e.clientX, y = e.clientY;
  let lx = x, ly = y, lt = e.timeStamp, vx = 0, vy = 0;
  node.classList.add("drag");
  const move = m => {
    const dt = m.timeStamp - lt || 1;
    vx = (m.clientX - lx) / dt; vy = (m.clientY - ly) / dt;
    lx = m.clientX; ly = m.clientY; lt = m.timeStamp;
    node.style.transform = `translate(${lx - x}px,${ly - y}px) rotate(${vx * 12}deg)`;
  };
  const up = u => {
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", up);
    node.removeEventListener("pointercancel", cancel);
    node.style.transform = "";
    node.classList.remove("drag");
    if (Math.hypot(u.clientX - x, u.clientY - y) < 8) return pick(sel === c ? null : c);
    const fast = u.timeStamp - lt < 80 ? 170 : 0;
    const hit = (n, px, py) => {
      const r = n.getBoundingClientRect();
      return px > r.left && px < r.right && py > r.top && py < r.bottom;
    };
    let found;
    for (const k of [0, .5, 1]) {
      const px = u.clientX + vx * fast * k, py = u.clientY + vy * fast * k;
      found = hit($("bin"), px, py) ? $("bin") : hit($("pin"), px, py) ? $("pin") : wins.find(w => hit(w.el, px, py));
      if (found) break;
    }
    if (found === $("bin")) trash(c);
    else if (found === $("pin")) pin(c);
    else if (found) feed(c, found);
  };
  const cancel = () => {
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", up);
    node.removeEventListener("pointercancel", cancel);
    node.style.transform = "";
    node.classList.remove("drag");
  };
  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", up);
  node.addEventListener("pointercancel", cancel);
}

function pin(c) {
  if (!S) return;
  if (cards.some(x => x.pinned)) return say("Your pin is used.");
  c.pinned = true;
  c.el.classList.add("pinned");
  peek(c);
  say("Pinned. No chat can rewrite it now.");
  coach("If a chat is poisoned, fling this pinned card into it.");
  beep(700);
}
function trash(c) {
  if (!S) return;
  if (c.pinned) return say("Pinned cards stay.");
  if (c.fake) {
    c.fake = false; c.value = c.truth; paint(c); peek(c);
    S.score += 150; S.caught++; log += "🗑️";
    boom($("bin"), "#5ef0ff"); beep(900); say("Fake destroyed. +150");
    coach("Good. That value was rewritten. Keep feeding the real ones.");
  } else {
    S.combo = 0; peek(c, 700); say("That one was real. Combo lost."); beep(150, .2);
  }
  hud();
}
function feed(c, w) {
  if (!S) return;
  if (w.bad) {
    if (c.pinned && !c.fake) {
      w.bad = false; w.wait = 700; w.el.className = "w";
      w.el.children[1].textContent = "FRESH CHAT";
      S.score += 300; log += "🟦"; boom(w.el, "#5ef0ff");
      say("Restarted from your pinned fact. +300");
      coach("They will ask again. Watch for a rewrite flash.");
      hud();
    } else say("It only trusts your pinned card.");
    return;
  }
  if (!w.want) return;
  if (c.topic !== w.want) {
    S.combo = 0; S.miss[w.want]++; w.left -= 2500; shake(); beep(150, .2);
    say(w.n + ": “I asked for the " + w.want + "!”");
  } else if (c.fake) {
    S.combo = 0; S.miss[c.topic]++; peek(c, 900);
    say(w.n + " believed the lie. It’s poisoned and spreading!");
    poison(w);
  } else {
    S.combo++; log += "🟩"; S.score += 100 * S.combo; S.fed++;
    w.want = null; w.wait = 1200; w.el.classList.remove("ask", "hot");
    w.el.children[1].textContent = GOT[c.topic];
    w.el.children[2].style.width = 0;
    boom(w.el, "#ffe45e"); beep(400 + S.combo * 60);
    say(S.combo > 2 ? "Unhinged memory ×" + S.combo : "Fed.");
    if (S.fed === 1) coach("They will ask again. Watch for a rewrite flash.");
  }
  hud();
}
function die(w) {
  log += "💥"; w.want = null; w.wait = 2600; w.el.className = "w dead";
  w.el.children[1].textContent = "CONTEXT LOST";
  w.el.children[2].style.width = 0;
  S.lives--; shake(); beep(80, .4); boom(w.el, "#d0103a");
  if (!S.lives) over();
}
function poison(w) {
  w.bad = true; w.want = null; w.el.className = "w dead";
  w.el.children[1].textContent = "POISONED. Needs your pin.";
  w.el.children[2].style.width = 0;
  S.fed_lie++; log += "🟥"; S.lives--; S.attack = Math.min(S.attack, 2500);
  shake(); boom(w.el, "#d0103a"); scramble();
  coach("Poisoned. Pin a true card, then fling it into that chat.");
  if (!S.lives) over();
}
function scramble(showCards = true) {
  if (!S) return;
  cards.sort(() => Math.random() - .5).forEach(c => {
    $("hand").append(c.el);
    if (!calm) c.el.animate({transform: ["translateY(-60px) rotate(180deg)", "none"]}, 300);
    if (showCards) peek(c, 600);
  });
}
function sabotage() {
  const clean = cards.filter(c => !c.fake && !c.pinned);
  if (!clean.length) return;
  const c = clean.find(card => card.topic === (BOSS.target || mem.weak) && R(3)) || clean[R(clean.length)];
  const lies = DATA[c.topic].filter(v => v !== c.truth);
  c.value = lies[R(lies.length)];
  c.fake = true; paint(c); peek(c, guided || demo ? 1800 : 1300);
  c.el.classList.add("flash");
  setTimeout(() => c.el.classList.remove("flash"), 450);
  beep(220, .25);
  say("⚠ " + APPS[R(4)][0] + " is rewriting one of your cards. WATCH.");
  coach("That flash was a rewrite. If the value is wrong, bin the card.");
}
function hud() {
  if (!S) return;
  $("score").textContent = S.score;
  $("combo").textContent = S.combo > 1 ? "🔥×" + S.combo : "";
  $("lives").textContent = "♥".repeat(Math.max(0, S.lives));
  $("lives").setAttribute("aria-label", S.lives + " lives");
}

function pace() {
  const easy = guided || demo;
  return {
    ask: easy ? 12000 : 9000,
    minAsk: easy ? 5500 : 4200,
    spawn: easy ? 1600 : 1100,
    attack: easy ? 10000 : 8000,
    limitEvery: easy ? 16000 : 12000
  };
}

function tick() {
  if (!S) return;
  if (paused) { S.last = performance.now(); requestAnimationFrame(tick); return; }
  const now = performance.now(), dt = Math.min(100, now - S.last);
  S.last = now; S.time += dt;
  const p = pace();
  const asking = wins.filter(w => w.want).length;
  const limit = Math.min(4, 1 + S.time / p.limitEvery | 0);
  for (const w of wins) {
    if (!S) return;
    if (w.bad) continue;
    if (w.want) {
      w.left -= dt;
      if (w.blackout > 0) {
        w.blackout -= dt;
        if (w.blackout <= 0) w.el.children[1].textContent = "…";
      }
      w.el.children[2].style.width = Math.max(0, w.left / w.max * 100) + "%";
      w.el.classList.toggle("hot", w.left < 2500);
      if (w.left <= 0) { S.miss[w.want]++; S.combo = 0; say(w.n + " forgot everything."); die(w); hud(); }
    } else if (w.wait > 0) w.wait -= dt;
    else {
      w.el.className = "w";
      w.el.children[1].textContent = "";
      w.el.children[2].style.width = 0;
    }
  }
  if (!S) return;
  S.spawn -= dt;
  const free = wins.filter(w => !w.want && !w.bad && w.wait <= 0);
  if (S.spawn <= 0 && asking < limit && free.length) {
    const w = free[R(free.length)];
    w.want = cards[R(4)].topic;
    w.max = w.left = Math.max(p.minAsk, p.ask - S.time / 18);
    w.blackout = BOSS.trick === "blackout" ? 1800 : 0;
    w.el.children[1].textContent = ASK[w.want];
    w.el.classList.add("ask");
    beep(600, .04);
    if (S.fed === 0) coach(w.n + " wants the " + w.want + ". Fling that card in.");
    S.spawn = Math.max(800, p.spawn + 900 - S.time / 40);
  }
  S.attack -= dt;
  if (S.attack <= 0) { sabotage(); S.attack = wins.some(w => w.bad) ? 3500 : Math.max(4500, p.attack + 1000 - S.time / 20); }
  if (BOSS.trick === "shuffle" && (S.mix -= dt) <= 0) { scramble(false); S.mix = 7000; }
  requestAnimationFrame(tick);
}

function over() {
  const s = S; S = null;
  const worst = Object.entries(s.miss).sort((a, b) => b[1] - a[1])[0];
  mem.weak = worst[1] ? worst[0] : null;
  const record = s.score > mem.best;
  mem.best = Math.max(mem.best, s.score);
  mem.shifts = (mem.shifts || 0) + 1;
  mem.taught = true;
  save();
  wins.forEach(w => { w.el.className = "w dead"; w.want = null; });
  say("Desk collapsed. " + s.score + (record ? " New record." : " Best " + mem.best + "."));
  coach("");
  summon(s);
}

const SHAPE = {
  DEADLINE: /^(?:[1-9]|1[0-2]):[0-5]\d$/,
  ROOM: /^[A-Z]-\d{3}$/,
  RESULT: /^(?:[1-9]\d?|100)%$/,
  FILE: /^[A-Za-z0-9._-]{1,8}\.(pdf|docx?|txt)$/
};
function good(b) {
  return b && TRICKS[b.trick] && b.target in BASE && typeof b.taunt === "string" && b.taunt.length <= 140
    && TOPICS.every(k => {
      const a = b.cards?.[k];
      return Array.isArray(a) && new Set(a).size === 4 && a.length === 4
        && a.every(v => typeof v === "string" && v && v.length <= 12 && SHAPE[k].test(v));
    });
}

function insight(s) {
  if (s.fed_lie) return "A chat believed a rewritten fact. That is context collapse.";
  if (s.caught) return "You caught a silent rewrite. The pin is how you keep a source of truth.";
  if (s.fed) return "You held the facts while the chats forgot them.";
  return "The chats asked. The desk moved faster than memory.";
}

async function summon(s) {
  const card = el("article");
  const kicker = el("p", "Shift over"); kicker.className = "kicker";
  const note = el("p", "The boss is reading your file…");
  const share = el("button", "Copy result");
  const go = el("button", "…");
  const story = el("a", "Story mode"); story.href = "classic.html";
  const home = el("button", "Back to menu");
  const grid = log.match(/.{1,16}/gu)?.join("\n") || "";
  const text = `Context Collapse\nScore ${s.score}\n${grid}\n${location.origin}${location.pathname}`;
  card.append(kicker, el("h2", "Desk collapsed"), el("p", `Score ${s.score}. Best ${mem.best}. Shifts ${mem.shifts || 0}.`), el("p", insight(s)));
  if (grid) card.append(el("pre", grid));
  card.append(el("p", "What you dropped:"));
  for (const [k, v] of Object.entries(s.miss)) {
    const row = el("div", k + ": " + v), m = el("meter");
    m.max = Math.max(3, ...Object.values(s.miss)); m.value = v; row.append(m); card.append(row);
  }
  card.append(el("p", `Fakes caught ${s.caught}. Lies believed ${s.fed_lie}. Survived ${Math.round(s.time / 1000)}s.`), note, go, story, share, home);
  go.disabled = true; go.className = "primary";
  $("end").replaceChildren(card); $("end").hidden = false;
  share.onclick = async () => {
    try { await navigator.clipboard.writeText(text); share.textContent = "Copied"; }
    catch { card.append(el("pre", text)); }
  };
  go.onclick = () => start();
  home.onclick = goHome;
  let b, live = false;
  try {
    const c = new AbortController();
    setTimeout(() => c.abort(), 12000);
    const r = await fetch(`/api/boss?m=${Object.values(s.miss)}&c=${s.caught}&f=${s.fed_lie}&t=${Math.round(s.time / 1000)}`, {signal: c.signal});
    b = await r.json();
    live = r.ok && good(b);
  } catch {}
  const weak = mem.weak || "RESULT";
  BOSS = live ? b : {cards: BASE, target: weak, trick: BOSS.trick === "blackout" ? "shuffle" : "blackout", taunt: "I’m coming for your " + weak + "."};
  note.textContent = (live ? "AI boss: “" : "Offline boss: “") + BOSS.taunt + "” Target: " + BOSS.target + ". " + TRICKS[BOSS.trick];
  go.disabled = false; go.textContent = "Revenge";
}

async function start() {
  const me = ++runId;
  guided = !mem.taught || demo;
  ac ||= new AudioContext();
  show("play");
  $("end").hidden = true;
  $("howto").hidden = true;
  setPaused(false);
  $("mode-label").textContent = demo ? "Demo shift" : guided ? "Guided shift" : "Shift";
  log = "";
  DATA = BOSS.cards || structuredClone(BASE);
  pick(null); deal();
  cards.forEach(c => { clearTimeout(c.t); c.peekLeft = null; });
  wins.forEach(w => {
    w.el.className = "w"; w.bad = false; w.want = null; w.wait = 0; w.blackout = 0;
    w.el.children[1].textContent = ""; w.el.children[2].style.width = 0;
  });
  $("score").textContent = 0; $("combo").textContent = ""; $("lives").textContent = "♥♥♥";
  coach("Read the four facts. Then the cards flip, shuffle, and go blank.");
  const wait = guided || demo ? 6 : 5;
  for (let n = wait; n; n--) {
    if (me !== runId) return;
    say("Memorise. Cards flip in " + n); beep(500);
    let left = 1000, last = Date.now();
    while (left > 0) {
      if (me !== runId) return;
      await new Promise(r => setTimeout(r, 50));
      const now = Date.now();
      if (!paused) left -= now - last;
      last = now;
    }
  }
  if (me !== runId) return;
  shuffleHand();
  cards.forEach(c => { c.el.classList.add("down"); paint(c); });
  say("Feed them. Backs are blank.");
  coach("Fling the card you memorised. Or tap a blank card, then the chat.");
  const p = pace();
  S = {caught: 0, fed_lie: 0, mix: 7000, score: 0, combo: 0, lives: 3, fed: 0, time: 0, spawn: 500, attack: p.attack, last: performance.now(), miss: {DEADLINE: 0, ROOM: 0, RESULT: 0, FILE: 0}};
  requestAnimationFrame(tick);
}

function goHome() {
  runId++;
  S = null;
  paused = false;
  $("pause").textContent = "Pause";
  $("end").hidden = true;
  $("pause-screen").hidden = true;
  $("howto").hidden = true;
  paintTitle();
  show("title");
}

$("start-shift").onclick = () => start();
$("nav-play").onclick = () => start();
$("home").onclick = goHome;
$("pause").onclick = () => setPaused(!paused);
$("resume").onclick = () => setPaused(false);
$("pause-home").onclick = goHome;
$("bin").onclick = () => { if (sel) { trash(sel); pick(null); } };
$("pin").onclick = () => { if (sel) { pin(sel); pick(null); } };
$("mute").onclick = () => { muted = !muted; mem.muted = muted; save(); paintMute(); if (!muted) beep(660); };
document.querySelectorAll(".js-howto").forEach(btn => { btn.onclick = openHelp; });
$("howto-close").onclick = closeHelp;
$("howto").onclick = e => { if (e.target === $("howto")) closeHelp(); };
$("pause-screen").onclick = e => { if (e.target === $("pause-screen")) setPaused(false); };

document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    if (!$("howto").hidden) { closeHelp(); return; }
    if (!$("end").hidden) return;
    if (!$("play").hidden) { setPaused($("pause-screen").hidden); return; }
  }
  if ($("play").hidden || !S || paused) return;
  if (e.key >= "1" && e.key <= "4") {
    const node = $("hand").children[e.key - 1];
    pick(cards.find(c => c.el === node));
    e.preventDefault();
  }
  if (e.key === "b" || e.key === "B") { if (sel) trash(sel); }
  if (e.key === "p" || e.key === "P") { if (sel) pin(sel); }
});

paintMute();
paintTitle();
show("title");
fetch("/api/health").then(r => r.json()).then(h => {
  $("ai-status").textContent = demo
    ? "Demo shift. Slower clocks, coaching on."
    : h.ai ? "Live boss is watching your weak spot." : "Playing with the house boss.";
}).catch(() => {
  $("ai-status").textContent = demo ? "Demo shift. Slower clocks, coaching on." : "Playing with the house boss.";
});
if (demo) {
  $("ai-status").textContent = "Demo shift. Slower clocks, coaching on.";
  window.__demoHand = () => [...$("hand").children].map(node => {
    const c = cards.find(x => x.el === node);
    return c ? {topic: c.topic, value: c.value, fake: c.fake, down: c.el.classList.contains("down") && !c.pinned} : null;
  });
  window.__demoWins = () => wins.map(w => ({name: w.n, want: w.want, text: w.el.children[1].textContent, bad: w.bad}));
}
