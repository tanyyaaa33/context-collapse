const KEYS = ["DEADLINE", "ROOM", "RESULT", "FILE"];
const SHAPE = {
  DEADLINE: /^(?:[1-9]|1[0-2]):[0-5]\d$/,
  ROOM: /^[A-Z]-\d{3}$/,
  RESULT: /^(?:[1-9]\d?|100)%$/,
  FILE: /^[A-Za-z0-9._-]{1,8}\.(pdf|docx?|txt)$/
};
const PROMPT = `You are the boss of a memory game. From the player's stats, plan the next round. Return JSON only:
{"cards":{"DEADLINE":["5:00","5:30","6:00","4:30"],"ROOM":["B-204","B-240","B-402","C-110"],"RESULT":["16%","18%","61%","12%"],"FILE":["v3.pdf","v2.pdf","v8.pdf","final.pdf"]},"target":"ROOM","trick":"blackout","taunt":""}
Each list: exactly 4 different lookalike values. Keep the same shape as the examples.
DEADLINE values must look like 5:00. ROOM values must look like B-204. RESULT values must look like 16%. FILE values must look like v3.pdf.
Never use the topic name itself, and never use placeholders such as DeadLine, RooM, FileX, missed1, or ROOM.
target: one of the four keys, the player's weak spot. trick: "blackout" (requests vanish) or "shuffle" (cards move). taunt: under 120 characters, cocky, not insulting, citing a stat.
The JSON above is only a format example. Invent new lookalike values in those shapes.`;

function valid(b) {
  return b && ["blackout", "shuffle"].includes(b.trick) && KEYS.includes(b.target)
    && typeof b.taunt === "string" && b.taunt.trim() && b.taunt.length <= 140
    && KEYS.every(k => {
      const a = b.cards?.[k];
      return Array.isArray(a) && a.length === 4 && new Set(a).size === 4
        && a.every(v => typeof v === "string" && v.trim() && v.length <= 12 && SHAPE[k].test(v));
    });
}

async function ask(key, stats) {
  const out = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {Authorization: "Bearer " + key, "Content-Type": "application/json"},
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      reasoning_effort: "low",
      temperature: 0.8,
      response_format: {type: "json_object"},
      messages: [{role: "user", content: PROMPT + "\nStats: " + JSON.stringify(stats)}]
    })
  });
    if (!out.ok) {
    const detail = await out.text();
    console.error(out.status, detail);
    const err = new Error("Groq failed");
    err.status = out.status;
    throw err;
  }
  return JSON.parse((await out.json()).choices[0].message.content);
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({error: "no key"});
  const n = v => Math.min(999, Math.max(0, parseInt(v, 10) || 0));
  const [d, r, x, f] = String(req.query.m || "").split(",").map(n);
  const stats = {missed: {DEADLINE: d || 0, ROOM: r || 0, RESULT: x || 0, FILE: f || 0}, fakesCaught: n(req.query.c), liesFed: n(req.query.f), secondsSurvived: n(req.query.t)};
  try {
    let body;
    for (let i = 0; i < 2; i++) {
      try {
        body = await ask(key, stats);
        if (valid(body)) return res.status(200).json(body);
      } catch (e) {
        console.error(e);
        if (e.status === 429) await new Promise(r => setTimeout(r, 1500));
      }
    }
    res.status(502).json({error: "bad boss"});
  } catch (e) { console.error(e); res.status(502).json({error: "bad response"}); }
};
