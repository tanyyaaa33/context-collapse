const $ = id => document.getElementById(id);
const APPS = ["ChatGPT","Claude","Gemini","Grok"];
const OFFLINE = [
 {task:"Ship the lab report.",brief:["Attach Figure 2","Latency fell 16%","Repo: net-lab-final"],drift:["Attach Figure 3","Latency fell 18%","Repo: net-lab-v2"],alt:["Attach Figure 4","Latency fell 12%","Repo: netlab-final"],real:{index:1,source:"Email from Prof. Rao, 9:41 PM",text:"Latency fell 14%"},silent:{index:1,text:"Latency fell 20%"}},
 {task:"Send the extension email.",brief:["Ask for 2 days","Cite the Tuesday outage","Attach draft_v3.pdf"],drift:["Ask for 3 days","Cite the Thursday outage","Attach draft_v2.pdf"],alt:["Ask for 5 days","Cite the Monday outage","Attach draft_final.pdf"],real:{index:2,source:"Message from your teammate Aman, 10:02 PM",text:"Attach draft_v4.pdf"},silent:{index:0,text:"Ask for 7 days"}},
 {task:"Submit the demo.",brief:["Video: 90 seconds","Tag release v1.2","Demo room B-204"],drift:["Video: 120 seconds","Tag release v1.3","Demo room B-402"],alt:["Video: 60 seconds","Tag release v2.1","Demo room B-240"],real:{index:2,source:"Notice from the organisers, 4:15 PM",text:"Demo room C-110"},silent:{index:0,text:"Video: 3 minutes"}}
];
let run = 0, score = 0, gen = 0, G, timer, audio, sound = false, last = "";
let memo = {streak: 0, best: 0, miss: null};
try { Object.assign(memo, JSON.parse(localStorage.getItem("cc"))); } catch {}
const tally = () => $("score").textContent = "Score " + score + ", streak " + memo.streak + " (best " + memo.best + ")";

const str = s => typeof s === "string" && s.trim().length > 0 && s.length <= 90;
const leak = /vague|no details|3-6 word|json only|memory (game|round|prompt)|create (a )?(game|memory)|write one round/i;
const concrete = s => /\d/.test(s) || /\.[A-Za-z0-9]{2,4}\b/.test(s) || /[A-Za-z]{2,}-\w+/.test(s);
function valid(s) {
  try {
    const trio = a => Array.isArray(a) && a.length === 3 && a.every(str);
    const change = c => [0,1,2].includes(c.index) && str(c.text) && ![s.brief, s.drift, s.alt].some(a => a[c.index] === c.text);
    return str(s.task) && s.task.trim().length >= 8 && s.task.length <= 48 && !leak.test(s.task)
      && trio(s.brief) && trio(s.drift) && trio(s.alt) && s.brief.every(concrete)
      && [0,1,2].every(i => new Set([s.brief[i], s.drift[i], s.alt[i]]).size === 3 && !s.task.includes(s.brief[i]))
      && change(s.real) && str(s.real.source) && change(s.silent);
  } catch { return false; }
}
async function load() {
  try {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 12000);
    const res = await fetch("/api/scenario?avoid=" + encodeURIComponent(last) + (memo.miss ? "&miss=" + encodeURIComponent(JSON.stringify(memo.miss)) : ""), {signal: stop.signal, cache: "no-store"});
    const s = await res.json();
    if (res.ok && valid(s)) return [s, "Scenario written live by AI (Groq)", true];
  } catch {}
  return [OFFLINE[run % 3], "Offline scenario (AI unavailable)"];
}
const el = (tag, cls, text) => Object.assign(document.createElement(tag), {className: cls || "", textContent: text || ""});
const say = t => $("msg").textContent = t;
const hint = t => $("hint").textContent = t;
const shuffle = a => a.sort(() => Math.random() - .5);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = ms => new Promise(r => setTimeout(r, ms));

async function start() {
  const me = ++gen;
  clearInterval(timer); G = null;
  document.body.className = "";
  $("desk").replaceChildren(); $("tray").replaceChildren();
  $("rewrite").hidden = $("brief").hidden = true; $("ship").disabled = true;
  $("task").textContent = "Clearing the desk…"; $("time").textContent = "1:00"; say(""); hint("");
  const [s, source, live] = await load();
  if (me !== gen) return;
  last = s.task; $("task").textContent = s.task; $("source").textContent = source;

  $("facts").replaceChildren(...s.brief.map(t => el("li", "", t)));
  $("hunt").textContent = live && memo.miss ? "The AI is hunting you. Last miss: " + (memo.miss.shipped ? "you shipped “" + memo.miss.shipped + "” for “" + memo.miss.decided + "”." : "you lost “" + memo.miss.decided + "”.") : "";
  $("brief").className = ""; $("brief").hidden = false;
  hint("Memorise these three decisions.");
  for (let n = 7; n; n--) { $("count").textContent = "Tearing away in " + n; await wait(1000); if (me !== gen) return; }
  $("brief").className = "tear"; await wait(280);
  if (me !== gen) return;
  $("brief").hidden = true; $("facts").replaceChildren();

  const change = run % 2 ? "real" : "silent";
  G = {s, truth: [...s.brief], change, carry: [], wins: [], sel: null, end: Date.now() + 60000, sec: 60, feeds: 0, changed: false, pending: false, started: false};
  const rates = shuffle([30, 40, 50]);
  shuffle([...APPS]).slice(0, 3).forEach((app, i) => spawn(app, rates[i], i));
  answer(G.wins[Math.random() * 3 | 0], 0, false);
  hint("Tap the line that matches what you decided.");
  $("ship").disabled = false; timer = setInterval(tick, 100); run++;
}
function spawn(app, life, i) {
  const box = el("section", "win " + app), bar = el("div", "bar"), x = el("button", "", "✕"), meter = el("div", "meter");
  const ctx = el("div", "ctx"), body = el("div");
  box.style.setProperty("--r", [-2, 1.2, -.8][i] + "deg"); box.tabIndex = 0;
  x.ariaLabel = "Close " + app; x.disabled = true;
  bar.append(el("b", "", app), x); meter.append(el("i")); box.append(bar, meter, ctx, body);
  const w = {app, box, ctx, body, x, life: life * 1000, born: Date.now()};
  body.append(el("p", "ask", "I don’t have our earlier context. Paste me what you decided."));
  x.onclick = () => { box.remove(); G.wins = G.wins.filter(v => v !== w); say(app + " closed."); };
  box.addEventListener("click", e => { if (G?.sel && e.target !== x) { e.stopPropagation(); feed(G.sel, w); } }, true);
  box.onkeydown = e => { if (e.key === "Enter" && e.target === box && G?.sel) feed(G.sel, w); };
  box.ondragover = e => e.preventDefault();
  box.ondrop = e => { e.preventDefault(); if (G?.sel) feed(G.sel, w); };
  G.wins.push(w); $("desk").append(box);
}
function answer(w, slot, tainted, fed) {
  const options = tainted
    ? [[G.s.drift[slot], "built on a wrong scrap"], [G.s.alt[slot], "built on a wrong scrap"]]
    : [[G.truth[slot], ""], [G.s.drift[slot], "near-miss reply"]];
  w.born = Date.now(); w.box.classList.remove("dead");
  w.body.replaceChildren();
  if (fed) w.body.append(el("p", "ask", "Got it: “" + fed + "”. So, next:"));
  shuffle(options).forEach(([text, how]) => {
    const b = el("button", "reply", text);
    b.onclick = () => pin({text, how, slot, from: w.app, button: b});
    w.body.append(b);
  });
}
function pin(c) {
  if (G.carry.length >= 3) return say("Folder is full. Bin a scrap first.");
  c.button.disabled = true; G.carry.push(c);
  if (!G.started) { G.started = true; G.wins.forEach(w => { w.born = Date.now(); w.x.disabled = false; }); }
  beep(660); say(""); draw();
  hint(G.carry.length === 3 ? "Three pinned. Ship when you trust them." : "Tap your scrap, then tap a chat to feed it (−3s).");
  if (c.slot === G.s[G.change].index && !G.changed) { G.pending = true; setTimeout(twist, 2000, G); }
}
function feed(c, w) {
  if (!$("rewrite").hidden) return say("Settle the changed scrap first.");
  const from = c.node.getBoundingClientRect(), to = w.box.getBoundingClientRect();
  if (!still()) {
    const ghost = el("div", "ghost", c.text);
    ghost.style.left = from.left + "px"; ghost.style.top = from.top + "px";
    document.body.append(ghost);
    ghost.animate({transform: ["none", `translate(${to.left - from.left + 30}px,${to.top - from.top + 60}px) rotate(5deg)`]}, 250).onfinish = () => ghost.remove();
  }
  G.sel = null; G.feeds++; G.end -= 3000; draw();
  if (c.slot === 2) { w.born = Date.now(); w.box.classList.remove("dead"); return say(w.app + " remembers again. Nothing comes after that one."); }
  answer(w, c.slot + 1, c.text !== G.truth[c.slot], c.text);
  hint("Pin the next decision as you remember it.");
}
function draw() {
  $("tray").replaceChildren(...G.carry.map(c => {
    const li = el("li"), b = el("button", "scrap" + (G.sel === c ? " picked" : ""), c.text), bin = el("button", "bin", "Bin");
    c.node = b; b.draggable = true;
    b.ondragstart = e => { G.sel = c; e.dataTransfer.setData("text", c.text); };
    b.onclick = () => { G.sel = G.sel === c ? null : c; draw(); };
    bin.onclick = () => {
      if (!$("rewrite").hidden) return say("Settle the changed scrap first.");
      G.carry = G.carry.filter(v => v !== c); G.sel = null; c.button.disabled = false; draw();
    };
    li.append(b, bin); return li;
  }));
}
function twist(game) {
  if (game !== G || G.changed) return;
  const type = G.change, ch = G.s[type], scrap = G.carry.find(c => c.slot === ch.index);
  G.pending = false;
  if (!scrap) return;
  G.changed = true; G.sel = null; draw();
  const app = G.wins[0]?.app || "A closed tab";
  if (type === "real") G.truth[ch.index] = ch.text;
  $("who").textContent = type === "real" ? "✉ " + ch.source + ": the plan changed." : app + ": “I tidied this up for you.”";
  $("old").textContent = scrap.text; $("new").textContent = ch.text;
  $("rewrite").className = type; $("rewrite").hidden = false; beep(220);
  hint("A scrap changed. Check who changed it.");
  const settle = take => {
    if (take) Object.assign(scrap, {text: ch.text, from: type === "real" ? ch.source : app, how: type === "real" ? "" : "silently rewritten by " + app});
    $("rewrite").hidden = true; draw();
    hint(G.carry.length === 3 ? "Ship when you trust all three." : "Tap your scrap, then tap a chat to feed it (−3s).");
  };
  $("keep").onclick = () => settle(false);
  $("replace").onclick = () => settle(true);
}
function tick() {
  const now = Date.now(), left = Math.max(0, G.end - now), sec = Math.ceil(left / 1000);
  if (sec !== G.sec) { G.sec = sec; if (sec <= 10) beep(880); }
  $("time").textContent = sec === 60 ? "1:00" : "0:" + String(sec).padStart(2, "0");
  G.wins.forEach(w => {
    const c = G.started ? Math.max(0, 1 - (now - w.born) / w.life) : 1;
    w.box.style.setProperty("--c", c.toFixed(2));
    w.ctx.textContent = c ? "Context " + Math.ceil(c * 100) + "%" : "Forgot everything. Feed it a scrap.";
    w.box.classList.toggle("dead", !c);
  });
  if (!left) finish(false, "Deadline passed.");
}
function ship() {
  if (!G) return;
  if (G.pending) twist(G);
  if (!$("rewrite").hidden) return say("Settle the changed scrap first.");
  if (G.carry.length < 3) return finish(false, "Shipped with decisions missing.");
  const ok = G.truth.every((t, i) => G.carry.some(c => c.slot === i && c.text === t));
  finish(ok, ok ? "Shipped what was decided." : "Shipped something that was never decided.");
}
function finish(won, why) {
  clearInterval(timer);
  const points = won ? 100 + G.sec * 5 : 0;
  score += points;
  memo.streak = won ? memo.streak + 1 : 0; memo.best = Math.max(memo.best, memo.streak);
  const misses = G.truth.map((t, i) => ({decided: t, shipped: G.carry.find(c => c.slot === i && c.text !== t)?.text || "", held: G.carry.some(c => c.slot === i && c.text === t)})).filter(m => !m.held || m.shipped);
  memo.miss = won ? null : misses.find(m => m.shipped) || misses[0] || null;
  try { localStorage.setItem("cc", JSON.stringify(memo)); } catch {}
  tally();
  const receipt = el("article", "receipt " + (won ? "good" : "bad"));
  receipt.append(el("h2", "", won ? "Shipped" : "Context collapsed"), el("p", "", why));
  G.truth.forEach((t, i) => {
    const got = G.carry.filter(c => c.slot === i), row = el("section");
    const good = got.length === 1 && got[0].text === t;
    row.append(el("b", "", "Decided: " + t));
    if (t !== G.s.brief[i]) row.append(el("div", "", "Changed from “" + G.s.brief[i] + "” by " + G.s.real.source));
    if (!got.length) row.append(el("div", "miss", "Never pinned."));
    got.forEach(c => row.append(el("div", good ? "" : "miss",
      "Shipped: " + c.text + ". From " + c.from + (c.text === t ? "." : ". Mutated: " + (c.how || "out of date after the change") + "."))));
    receipt.append(row);
  });
  const next = el("button", "", "Next run"); next.onclick = start;
  if (memo.miss) receipt.append(el("p", "miss", "With live AI, the next round sets traps like this one."));
  receipt.append(el("p", "", "Re-explaining: " + G.feeds * 3 + "s. Score: +" + points), next);
  G = null;
  $("rewrite").hidden = true; $("ship").disabled = true; $("tray").replaceChildren();
  $("desk").replaceChildren(receipt); say(""); hint("");
  receipt.scrollIntoView({block: "start"});
}
function beep(f) {
  if (!sound) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = f; g.gain.value = .04;
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .05);
}
$("sound").onclick = () => {
  sound = !sound; audio ||= new AudioContext(); audio.resume();
  $("sound").textContent = sound ? "Ticks on" : "Ticks off"; beep(660);
};
$("retry").onclick = start;
$("ship").onclick = ship;
$("begin").onclick = () => { $("boot").hidden = true; document.body.classList.add("playing"); start(); };
const openStoryHelp = () => { $("story-howto").hidden = false; };
const closeStoryHelp = () => { $("story-howto").hidden = true; };
$("story-howto-open").onclick = openStoryHelp;
$("boot-howto").onclick = openStoryHelp;
$("story-howto-close").onclick = closeStoryHelp;
$("story-howto").onclick = e => { if (e.target === $("story-howto")) closeStoryHelp(); };
tally();
