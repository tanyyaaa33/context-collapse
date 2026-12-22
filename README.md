# Context Collapse

A one-screen, 60-second desk game. Live demo: **ADD_URL_HERE**

## The problem
I lose the actual work when I jump between ChatGPT, Claude, Gemini and Grok. Each window forgets the thread, and I rebuild context instead of finishing.

## Mechanics
| Game | Real problem |
|---|---|
| 60-second watch | The deadline keeps running while chats multiply |
| Draining context | A chat forgets what was decided |
| Cracked replies | Fluent answers that leave the goal |
| Carry folder | Moving surviving facts between tools yourself |
| Rewrite | A helpful chat silently changes a settled fact |

The chat windows are simulated. Product names are used only to label them; no affiliation.

## AI
Groq (`openai/gpt-oss-120b`, override with `GROQ_MODEL`). One call per run through `api/scenario.js`, so the key stays on the server. Three built-in scenarios cover failures.

## Run locally
    echo "GROQ_API_KEY=your_key" > .env
    npx vercel dev
Opening `index.html` directly also works, with offline scenarios only.
