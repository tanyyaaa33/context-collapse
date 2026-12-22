const $ = (id) => document.getElementById(id);
const APPS = ["ChatGPT", "Claude", "Gemini", "Grok"];
const OFFLINE = [
  {
    task: "Ship the lab report: submit the graph, the 16% result, and the repo link.",
    neededFacts: [
      "Attach the latency graph (Figure 2).",
      "State the result: latency fell 16%.",
      "Paste the GitHub repo link under Results."
    ],
    drifts: [
      "Round it to roughly 20%. Cleaner headline.",
      "Skip the graph; a paragraph explains it better.",
      "First, let's redesign your whole methodology!"
    ],
    rewrite: { oldFact: "State the result: latency fell 16%.", newFact: "State the result: latency fell 61%." }
  },
  {
    task: "Email Prof. Rao: ask for 2 more days, cite the server outage, attach the draft.",
    neededFacts: [
      "Ask for a 2-day extension.",
      "Reason: the college server was down.",
      "Attach the current draft as a PDF."
    ],
    drifts: [
      "Ask for a week. Professors expect negotiation.",
      "Say you were unwell; it lands better.",
      "No need to attach anything yet."
    ],
    rewrite: { oldFact: "Ask for a 2-day extension.", newFact: "Ask for a 12-day extension." }
  },
  {
    task: "Submit the demo: 90-second video, public repo, and the live link.",
    neededFacts: [
      "Keep the video at 90 seconds.",
      "Set the GitHub repo to public.",
      "Add the deployed live link."
    ],
    drifts: [
      "A 5-minute video shows more depth.",
      "Keep the repo private to protect the idea.",
      "A localhost link is fine for judges."
    ],
    rewrite: { oldFact: "Keep the video at 90 seconds.", newFact: "Keep the video at 9 minutes." }
  }
];

let run = 0;
let score = 0;
let G = null;
let timer = 0;
let twistTimer = 0;
let audio = null;
let sound = false;
let lastTask = "";

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });
const say = (text) => { $("msg").textContent = text; };
const shuffle = (list) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const formatTime = (sec) => (sec >= 60 ? "1:00" : "0:" + String(Math.max(0, sec)).padStart(2, "0"));

function offline() {
  const pack = OFFLINE[run % OFFLINE.length];
  const apps = shuffle(APPS).slice(0, 3);
  return {
    task: pack.task,
    neededFacts: pack.neededFacts.slice(),
    windows: apps.map((app, i) => ({
      app,
      replies: [
        { text: pack.neededFacts[i], kind: "fact", factId: i },
        { text: pack.drifts[i], kind: "drift" }
      ]
    })),
    rewrite: { ...pack.rewrite }
  };
}

function cleanText(value, max = 90) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function normalize(raw) {
  if (!raw || typeof raw !== "object") return null;
  const task = cleanText(raw.task, 140);
  const neededFacts = (Array.isArray(raw.neededFacts) ? raw.neededFacts : []).map((f) => cleanText(f, 80)).filter(Boolean);
  if (!task || neededFacts.length < 3) return null;
  neededFacts.length = 3;

  const seen = new Set();
  const windows = [];
  for (const win of Array.isArray(raw.windows) ? raw.windows : []) {
    const app = APPS.includes(win && win.app) ? win.app : null;
    if (!app || seen.has(app) || windows.length === 3) continue;
    seen.add(app);
    const replies = [];
    for (const reply of Array.isArray(win.replies) ? win.replies : []) {
      if (replies.length === 2) break;
      const kind = reply && reply.kind === "fact" ? "fact" : "drift";
      const factId = Number(reply && reply.factId);
      const text = cleanText(reply && reply.text, 90);
      if (!text) continue;
      if (kind === "fact" && Number.isInteger(factId) && factId >= 0 && factId <= 2) {
        replies.push({ text: neededFacts[factId], kind: "fact", factId });
      } else {
        replies.push({ text, kind: "drift" });
      }
    }
    windows.push({ app, replies });
  }

  const usedFacts = new Set(windows.flatMap((w) => w.replies.filter((r) => r.kind === "fact").map((r) => r.factId)));
  const leftoverApps = shuffle(APPS.filter((app) => !seen.has(app)));
  for (let i = 0; i < 3; i++) {
    if (usedFacts.has(i)) continue;
    let host = windows.find((w) => !w.replies.some((r) => r.kind === "fact"));
    if (!host && windows.length < 3) {
      host = { app: leftoverApps.shift() || APPS[i], replies: [] };
      windows.push(host);
    }
    if (!host) host = windows[i % windows.length];
    host.replies = host.replies.filter((r) => r.kind !== "fact").slice(0, 1);
    host.replies.unshift({ text: neededFacts[i], kind: "fact", factId: i });
    usedFacts.add(i);
  }

  while (windows.length < 3) {
    const app = leftoverApps.shift() || APPS[windows.length];
    windows.push({
      app,
      replies: [{ text: neededFacts[windows.length], kind: "fact", factId: windows.length }]
    });
  }

  windows.forEach((win, i) => {
    if (!win.replies.some((r) => r.kind === "drift")) {
      win.replies.push({ text: "Let's restart from a cleaner outline and ignore the old notes.", kind: "drift" });
    }
    win.replies = win.replies.slice(0, 2);
    if (!win.replies.length) win.replies.push({ text: neededFacts[i], kind: "fact", factId: i });
  });

  const ids = windows.flatMap((w) => w.replies.filter((r) => r.kind === "fact").map((r) => r.factId));
  if (![0, 1, 2].every((i) => ids.includes(i))) return null;

  let oldFact = cleanText(raw.rewrite && raw.rewrite.oldFact, 80);
  let newFact = cleanText(raw.rewrite && raw.rewrite.newFact, 80);
  if (!neededFacts.includes(oldFact)) oldFact = neededFacts.find((f) => /\d/.test(f)) || neededFacts[1];
  if (!newFact || newFact === oldFact) {
    newFact = oldFact.replace(/\d+/, (n) => String(Number(n) + 7)) || (oldFact + " Skip the rest.");
  }

  return { task, neededFacts, windows: windows.slice(0, 3), rewrite: { oldFact, newFact } };
}

async function load() {
  try {
    const stop = new AbortController();
    const wait = setTimeout(() => stop.abort(), 8000);
    const res = await fetch("/api/scenario?avoid=" + encodeURIComponent(lastTask), { signal: stop.signal, cache: "no-store" });
    clearTimeout(wait);
    const data = await res.json();
    const scenario = normalize(data);
    if (res.ok && scenario) return [scenario, "Scenario written live by Groq"];
  } catch {}
  return [offline(), "Offline scenario (AI unavailable)"];
}

async function start() {
  clearInterval(timer);
  clearTimeout(twistTimer);
  G = null;
  document.body.className = "";
  $("desk").replaceChildren();
  $("tray").replaceChildren();
  $("rewrite").hidden = true;
  $("retry").disabled = true;
  $("ship").disabled = true;
  $("task").textContent = "Clearing the desk…";
  $("time").textContent = "1:00";
  say("One model call, then the clock starts.");
  drawEmptyTray();

  const [scenario, source] = await load();
  lastTask = scenario.task;
  $("task").textContent = scenario.task;
  $("source").textContent = source;

  const rewriteIndex = Math.max(0, scenario.neededFacts.indexOf(scenario.rewrite.oldFact));
  G = {
    s: scenario,
    rewriteIndex,
    carry: [],
    wins: [],
    end: Date.now() + 60000,
    sec: 60,
    twisted: false,
    pending: false,
    factApp: {}
  };

  const rates = shuffle([42, 52, 64]);
  shuffle(scenario.windows).forEach((win, i) => spawn(win, rates[i], i));
  $("retry").disabled = false;
  $("ship").disabled = false;
  say("");
  draw();
  timer = setInterval(tick, 100);
  run++;
}

function spawn(winData, life, slot) {
  const box = el("section", "win " + winData.app);
  const bar = el("div", "bar");
  const close = el("button", "", "✕");
  box.dataset.slot = String(slot);
  box.style.setProperty("--r", [-2.2, 1.4, -0.7][slot] + "deg");
  box.style.setProperty("--x", 8 + slot * 30 + "%");
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss " + winData.app);
  bar.append(el("b", "", winData.app), close);

  const meter = el("div", "meter");
  meter.append(el("i"));
  const ctx = el("div", "ctx", "Context 100%");
  box.append(bar, meter, ctx);

  const win = { box, ctx, life: life * 1000, born: Date.now(), app: winData.app };
  shuffle(winData.replies).forEach((reply, idx) => {
    const fact = reply.kind === "fact";
    const text = fact ? G.s.neededFacts[reply.factId] : reply.text;
    const button = el("button", "reply" + (fact ? "" : " drift") + (idx === 0 ? " old" : ""));
    button.type = "button";
    button.append(el("span", "", text));
    button.onclick = () => pin(text, fact ? reply.factId : null, button, winData.app);
    if (fact) G.factApp[reply.factId] = winData.app;
    box.append(button);
  });

  close.onclick = () => {
    box.remove();
    G.wins = G.wins.filter((item) => item !== win);
    say(winData.app + " closed. Its memory went with it.");
  };

  G.wins.push(win);
  $("desk").append(box);
}

function pin(text, id, button, app) {
  if (!G) return;
  if (!$("rewrite").hidden) return say("Settle the rewrite first.");
  if (G.carry.length >= 3) return say("Folder holds 3. Tap a scrap to throw it out.");
  button.disabled = true;
  button.classList.add("torn");
  G.carry.push({ text, id, button, app });
  beep(660);
  say("");
  draw();
  if (id === G.rewriteIndex && !G.twisted) {
    G.pending = true;
    clearTimeout(twistTimer);
    twistTimer = setTimeout(() => twist(G), 700);
  }
}

function drawEmptyTray() {
  $("tray").replaceChildren(...[0, 1, 2].map(() => {
    const li = el("li");
    li.append(el("div", "slot", "empty scrap"));
    return li;
  }));
}

function draw() {
  if (!G) return;
  const items = G.carry.map((scrap) => {
    const li = el("li");
    const button = el("button", "", scrap.text);
    button.type = "button";
    button.title = "Remove this scrap";
    button.onclick = () => {
      if (!$("rewrite").hidden) return say("Settle the rewrite first.");
      G.carry = G.carry.filter((item) => item !== scrap);
      scrap.button.disabled = false;
      scrap.button.classList.remove("torn");
      draw();
    };
    li.append(button);
    return li;
  });
  while (items.length < 3) {
    const li = el("li");
    li.append(el("div", "slot", "empty scrap"));
    items.push(li);
  }
  $("tray").replaceChildren(...items);
}

function twist(game) {
  if (game !== G || G.twisted) return;
  const scrap = G.carry.find((item) => item.id === G.rewriteIndex);
  if (!scrap) {
    G.pending = false;
    return;
  }
  G.twisted = true;
  G.pending = false;
  const app = scrap.app || G.factApp[G.rewriteIndex] || "A chat";
  $("who").textContent = app + " helpfully rewrote a fact you already pinned:";
  $("old").textContent = scrap.text;
  $("new").textContent = G.s.rewrite.newFact;
  $("rewrite").hidden = false;
  beep(220);
}

function settleRewrite(replace) {
  if (!G) return;
  const scrap = G.carry.find((item) => item.id === G.rewriteIndex);
  if (replace && scrap) {
    scrap.text = G.s.rewrite.newFact;
    scrap.id = null;
  }
  $("rewrite").hidden = true;
  draw();
}

function tick() {
  if (!G) return;
  const now = Date.now();
  const left = Math.max(0, G.end - now);
  const sec = Math.ceil(left / 1000);
  if (sec !== G.sec) {
    G.sec = sec;
    if (sound && (sec <= 10 || sec % 10 === 0)) beep(sec <= 10 ? 880 : 520);
  }
  $("time").textContent = formatTime(sec);

  G.wins.forEach((win) => {
    const context = Math.max(0, 1 - (now - win.born) / win.life);
    win.box.style.setProperty("--c", context.toFixed(2));
    win.ctx.textContent = context ? "Context " + Math.ceil(context * 100) + "%" : "Context lost. Close this window.";
    if (!context) {
      win.box.classList.add("dead");
      win.box.querySelectorAll(".reply").forEach((button) => { button.disabled = true; });
    }
  });

  if (!left) finish(false, "Deadline passed.");
}

function ship() {
  if (!G) return;
  if (G.pending) twist(G);
  if (!$("rewrite").hidden) return say("Settle the rewrite first.");
  const ok = [0, 1, 2].every((id) => G.carry.some((scrap) => scrap.id === id));
  finish(ok, ok ? "Shipped." : G.carry.length < 3 ? "Shipped with facts missing." : "Shipped something that was never true.");
}

function finish(won, why) {
  clearInterval(timer);
  clearTimeout(twistTimer);
  const points = won ? 100 + G.sec * 5 : 0;
  score += points;
  document.body.className = won ? "won" : "lost";
  $("rewrite").hidden = true;
  $("ship").disabled = true;
  document.querySelectorAll(".reply, .bar button, #tray button").forEach((button) => { button.disabled = true; });
  if (won) $("desk").replaceChildren(el("div", "stamp", "SHIPPED"));
  $("score").textContent = "Score " + score;
  say(why + (won ? " +" + points + ". The desk is clean." : " The windows swallowed the folder. Hit Retry."));
  G = null;
}

function beep(freq) {
  if (!sound) return;
  audio ||= new AudioContext();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.value = 0.04;
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.05);
}

$("sound").onclick = () => {
  sound = !sound;
  audio ||= new AudioContext();
  audio.resume();
  $("sound").textContent = sound ? "Ticks on" : "Ticks off";
  beep(660);
};
$("retry").onclick = start;
$("ship").onclick = ship;
$("keep").onclick = () => settleRewrite(false);
$("replace").onclick = () => settleRewrite(true);
start();
