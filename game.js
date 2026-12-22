const $ = id => document.getElementById(id);
const OFFLINE = [
 ["Ship the lab report: submit the graph, the 16% result, and the repo link.",
  ["Attach the latency graph (Figure 2).","State the result: latency fell 16%.","Paste the GitHub repo link under Results."],
  ["Round it to roughly 20%. Cleaner headline.","Skip the graph; a paragraph explains it better.","First, let's redesign your whole methodology!"],
  "State the result: latency fell 61%."],
 ["Email Prof. Rao: ask for 2 more days, cite the server outage, attach the draft.",
  ["Ask for a 2-day extension.","Reason: the college server was down.","Attach the current draft as a PDF."],
  ["Ask for a week. Professors expect negotiation.","Say you were unwell; it lands better.","No need to attach anything yet."],
  "Ask for a 12-day extension."],
 ["Submit the demo: 90-second video, public repo, and the live link.",
  ["Keep the video at 90 seconds.","Set the GitHub repo to public.","Add the deployed live link."],
  ["A 5-minute video shows more depth.","Keep the repo private to protect the idea.","A localhost link is fine for judges."],
  "Keep the video at 9 minutes."]
];
let run = 0, score = 0, G, timer, audio, sound = false, last = "";

function offline() {
  const [task, neededFacts, d, newFact] = OFFLINE[run % 3];
  const windows = ["ChatGPT","Claude","Gemini","Grok"].filter((_, i) => i !== run % 4).map((app, i) =>
    ({app, replies: [{text: neededFacts[i], kind: "fact", factId: i}, {text: d[i], kind: "drift"}]}));
  return {task, neededFacts, windows, rewrite: {oldFact: neededFacts[1], newFact}};
}
function valid(s) {
  try {
    const ids = s.windows.flatMap(w => w.replies).filter(r => r.kind === "fact").map(r => r.factId);
    return typeof s.task === "string" && s.neededFacts.length === 3 && s.windows.length === 3
      && [0,1,2].every(i => ids.includes(i)) && !!s.rewrite.newFact;
  } catch { return false; }
}
async function load() {
  try {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 9000);
    const res = await fetch("/api/scenario?avoid=" + encodeURIComponent(last), {signal: stop.signal, cache: "no-store"});
    const s = await res.json();
    if (res.ok && valid(s)) return [s, "Scenario written live by AI (Groq)"];
  } catch {}
  return [offline(), "Offline scenario (AI unavailable)"];
}
const el = (tag, cls, text) => Object.assign(document.createElement(tag), {className: cls || "", textContent: text || ""});
const say = t => $("msg").textContent = t;
const shuffle = a => a.sort(() => Math.random() - .5);

async function start() {
  clearInterval(timer);
  G = null;
  document.body.className = "";
  $("desk").replaceChildren(); $("tray").replaceChildren();
  $("rewrite").hidden = true; $("retry").disabled = $("ship").disabled = true;
  $("task").textContent = "Clearing the desk…"; $("time").textContent = "0:60"; say("");
  const [s, source] = await load();
  last = s.task; $("task").textContent = s.task; $("source").textContent = source;
  const at = Math.max(0, s.neededFacts.indexOf(s.rewrite.oldFact));
  G = {s, at, carry: [], wins: [], end: Date.now() + 60000, sec: 60, twisted: false, pending: false};
  const rates = shuffle([38, 48, 62]);
  shuffle([...s.windows]).forEach((w, i) => spawn(w, rates[i], i));
  $("retry").disabled = $("ship").disabled = false;
  draw(); timer = setInterval(tick, 100); run++;
}
function spawn(w, life, i) {
  const box = el("section", "win " + w.app), bar = el("div", "bar"), x = el("button", "", "✕");
  box.style.setProperty("--r", [-2, 1.2, -.8][i] + "deg");
  box.style.setProperty("--x", i * 30 + "%");
  x.ariaLabel = "Dismiss " + w.app;
  bar.append(el("b", "", w.app), x);
  const meter = el("div", "meter"), ctx = el("div", "ctx");
  meter.append(el("i"));
  box.append(bar, meter, ctx);
  const win = {box, ctx, life: life * 1000, born: Date.now(), app: w.app};
  shuffle([...w.replies]).forEach(r => {
    const fact = r.kind === "fact";
    const text = fact ? G.s.neededFacts[r.factId] : r.text;
    const b = el("button", "reply" + (fact ? "" : " drift"));
    b.append(el("span", "", text));
    b.onclick = () => pin(text, fact ? r.factId : null, b);
    box.append(b);
  });
  x.onclick = () => { box.remove(); G.wins = G.wins.filter(v => v !== win); say(w.app + " closed. Its memory went with it."); };
  G.wins.push(win); $("desk").append(box);
}
function pin(text, id, button) {
  if (!G || G.carry.length >= 3) return say("Folder holds 3. Tap a scrap to throw it out.");
  button.disabled = true;
  G.carry.push({text, id, button});
  beep(660); say(""); draw();
  if (id === G.at && !G.twisted) { G.pending = true; setTimeout(twist, 2500, G); }
}
function draw() {
  $("tray").replaceChildren(...G.carry.map(c => {
    const li = el("li"), b = el("button", "", c.text);
    b.title = "Remove this scrap";
    b.onclick = () => {
      if (!$("rewrite").hidden) return say("Settle the rewrite first.");
      G.carry = G.carry.filter(v => v !== c); c.button.disabled = false; draw();
    };
    li.append(b); return li;
  }));
}
function twist(game) {
  if (game !== G || G.twisted) return;
  const scrap = G.carry.find(c => c.id === G.at);
  if (!scrap) return;
  G.twisted = true; G.pending = false;
  const app = G.wins.length ? G.wins[0].app : "A closed tab";
  $("who").textContent = app + " helpfully rewrote something you already pinned:";
  $("old").textContent = scrap.text; $("new").textContent = G.s.rewrite.newFact;
  $("rewrite").hidden = false; beep(220);
  const settle = replace => {
    if (replace) { scrap.text = G.s.rewrite.newFact; scrap.id = null; draw(); }
    $("rewrite").hidden = true;
  };
  $("keep").onclick = () => settle(false);
  $("replace").onclick = () => settle(true);
}
function tick() {
  const now = Date.now(), left = Math.max(0, G.end - now), sec = Math.ceil(left / 1000);
  if (sec !== G.sec) { G.sec = sec; if (sec <= 10) beep(880); }
  $("time").textContent = sec === 60 ? "1:00" : "0:" + String(sec).padStart(2, "0");
  G.wins.forEach(w => {
    const c = Math.max(0, 1 - (now - w.born) / w.life);
    w.box.style.setProperty("--c", c.toFixed(2));
    w.ctx.textContent = c ? "Context " + Math.ceil(c * 100) + "%" : "Context lost. Close this window.";
    if (!c) { w.box.classList.add("dead"); w.box.querySelectorAll(".reply").forEach(b => b.disabled = true); }
  });
  if (!left) finish(false, "Deadline passed.");
}
function ship() {
  if (!G) return;
  if (G.pending) twist(G);
  if (!$("rewrite").hidden) return say("Settle the rewrite first.");
  const ok = [0,1,2].every(i => G.carry.some(c => c.id === i));
  finish(ok, ok ? "Shipped." : G.carry.length < 3 ? "Shipped with facts missing." : "Shipped something that was never true.");
}
function finish(won, why) {
  clearInterval(timer);
  const points = won ? 100 + G.sec * 5 : 0;
  score += points; G = null;
  document.body.className = won ? "won" : "lost";
  $("rewrite").hidden = true; $("ship").disabled = true;
  document.querySelectorAll(".reply,.bar button,#tray button").forEach(b => b.disabled = true);
  if (won) $("desk").replaceChildren(el("div", "stamp", "Shipped"));
  $("score").textContent = "Score " + score;
  say(why + (won ? " +" + points + ". The desk is clean." : " Hit Retry."));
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
start();
