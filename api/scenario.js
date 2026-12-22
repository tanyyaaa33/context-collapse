const PROMPT = `Write one round of a game about AI chats losing the thread. Return JSON only:
{"task":"one sentence student task naming three concrete deliverables","neededFacts":["f0","f1","f2"],
"windows":[{"app":"ChatGPT","replies":[{"text":"","kind":"fact","factId":0},{"text":"","kind":"drift"}]}],
"rewrite":{"oldFact":"","newFact":""}}
Rules: exactly 3 windows with different apps from ChatGPT, Claude, Gemini, Grok. Window i has one fact reply (factId i, text identical to neededFacts[i]) and one drift reply.
Each fact is under 10 words and agrees with the task. Each drift is under 12 words, fluent and confident, and subtly contradicts or leaves the task, so a careful reader can tell from the task alone.
rewrite.oldFact copies one neededFact that has a number; newFact is that sentence with the number subtly wrong.`;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({error: "GROQ_API_KEY not set"});
  try {
    const avoid = String(req.query.avoid || "").slice(0, 200);
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {Authorization: "Bearer " + key, "Content-Type": "application/json"},
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        reasoning_effort: "low", temperature: 1,
        response_format: {type: "json_object"},
        messages: [{role: "user", content: PROMPT + "\nUse a topic different from: " + avoid}]
      })
    });
    if (!r.ok) { console.error(r.status, await r.text()); return res.status(502).json({error: "Groq failed"}); }
    const data = await r.json();
    res.status(200).json(JSON.parse(data.choices[0].message.content));
  } catch (e) {
    console.error(e);
    res.status(502).json({error: "Bad scenario"});
  }
};
