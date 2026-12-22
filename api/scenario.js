const APPS = ["ChatGPT", "Claude", "Gemini", "Grok"];

const PROMPT = `Write one round of a game about AI chats losing the thread. Return JSON only:
{"task":"one sentence student task naming three concrete deliverables","neededFacts":["f0","f1","f2"],
"windows":[{"app":"ChatGPT","replies":[{"text":"","kind":"fact","factId":0},{"text":"","kind":"drift"}]}],
"rewrite":{"oldFact":"","newFact":""}}
Rules: exactly 3 windows with different apps from ChatGPT, Claude, Gemini, Grok. Each window has one fact reply and one drift reply. Across the 3 windows, factIds 0, 1, and 2 must each appear once. Fact text must copy neededFacts[factId] exactly.
Each fact is under 10 words and agrees with the task. Each drift is under 12 words, fluent and confident, and subtly contradicts or leaves the task, so a careful reader can tell from the task alone.
rewrite.oldFact copies one neededFact that has a number; newFact is that sentence with the number subtly wrong.`;

function cleanText(value, max = 90) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function parseModelJSON(text) {
  const raw = String(text || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(raw);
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

  if (windows.length < 2) return null;

  const usedFacts = new Set(windows.flatMap((w) => w.replies.filter((r) => r.kind === "fact").map((r) => r.factId)));
  for (let i = 0; i < 3; i++) {
    if (usedFacts.has(i)) continue;
    const host = windows.find((w) => !w.replies.some((r) => r.kind === "fact")) || windows[i % windows.length];
    host.replies = [{ text: neededFacts[i], kind: "fact", factId: i }, ...host.replies.filter((r) => r.kind === "drift")].slice(0, 2);
    usedFacts.add(i);
  }

  while (windows.length < 3) {
    const app = APPS.find((name) => !windows.some((w) => w.app === name));
    const id = windows.length;
    windows.push({
      app,
      replies: [
        { text: neededFacts[id], kind: "fact", factId: id },
        { text: "This can wait. Let's polish the wording first.", kind: "drift" }
      ]
    });
  }

  windows.forEach((win) => {
    if (!win.replies.some((r) => r.kind === "drift")) {
      win.replies.push({ text: "Let's restart from a cleaner outline and ignore the old notes.", kind: "drift" });
    }
    win.replies = win.replies.slice(0, 2);
  });

  let oldFact = cleanText(raw.rewrite && raw.rewrite.oldFact, 80);
  let newFact = cleanText(raw.rewrite && raw.rewrite.newFact, 80);
  if (!neededFacts.includes(oldFact)) oldFact = neededFacts.find((f) => /\d/.test(f)) || neededFacts[1];
  if (!newFact || newFact === oldFact) newFact = oldFact.replace(/\d+/, (n) => String(Number(n) + 7));

  return { task, neededFacts, windows: windows.slice(0, 3), rewrite: { oldFact, newFact } };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method && req.method !== "GET") return res.status(405).json({ error: "GET only" });

  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({ error: "GROQ_API_KEY not set" });

  try {
    const avoid = String((req.query && req.query.avoid) || "").slice(0, 200);
    const groq = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        reasoning_effort: "low",
        temperature: 1,
        max_completion_tokens: 1200,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: PROMPT + "\nUse a topic different from: " + avoid }]
      })
    });

    if (!groq.ok) {
      console.error(groq.status, await groq.text());
      return res.status(502).json({ error: "Groq failed" });
    }

    const data = await groq.json();
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const scenario = normalize(parseModelJSON(content));
    if (!scenario) return res.status(502).json({ error: "Bad scenario" });
    res.status(200).json(scenario);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Bad scenario" });
  }
};
