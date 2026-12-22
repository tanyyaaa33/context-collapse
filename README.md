# Context Collapse

A one-screen, 60-second browser game. Live demo: **ADD_URL_HERE**

Built by Tanya Aggarwal for LARPATHON, 22 Dec 2026.

## The real problem

I lose the actual work when I jump between ChatGPT, Claude, Gemini, and Grok. Each window sounds useful, then forgets the thread. I spend the session rebuilding context instead of finishing.

## How the mechanics map

| Game | Real problem |
|---|---|
| 60-second watch | The deadline keeps running while chats multiply |
| Draining context bar | Each chat forgets what was already decided |
| Drift replies | Fluent answers that leave the original goal |
| Carry folder | The work of moving surviving facts between tools |
| Rewrite choice | A helpful chat quietly changes a fact you already saved |

The chat windows are simulated. Product names are labels only; no affiliation.

## AI

The game uses **Groq** (`openai/gpt-oss-120b`, override with `GROQ_MODEL`). Each new run makes **one** server call through `api/scenario.js`, so the key never ships to the browser. If the API is missing or fails, three built-in scenarios keep the game playable offline.

Set `GROQ_API_KEY` in Vercel, or in a local `.env` file. Do not commit the key.

## Run locally

```bash
echo "GROQ_API_KEY=your_key" > .env
npx vercel dev
```

Then open the URL Vercel prints.

Opening `index.html` directly also works. Without `/api/scenario`, the game uses the offline scenarios.

## Devpost

I lose the actual work when I jump between AI chats, because each window forgets the thread and I rebuild context instead of finishing. Context Collapse turns that into a timed desk game: pin the facts that survive, kill drifted windows, and ship before the clock dies.
