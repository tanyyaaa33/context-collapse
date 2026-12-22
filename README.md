# Context Collapse

Four AI chats. Four facts. They forget, they rush you, and one of them quietly rewrites your notes. You have to hold the source of truth.

This is a playable arcade game about a feeling every heavy AI user knows: context collapse. Windows lose the thread. Near-miss answers look right. A model "tidies" a detail you never asked it to change.

## Play

- **Arcade** (`index.html`): memorise four cards, then they flip, shuffle, and go blank. Fling the right fact into impatient chats, bin fakes, pin one source of truth. The first shift is guided. After that, a boss hunts your weak spot.
- **Story mode** (`classic.html`): a slower desk. Memorise three decisions, keep a real update, reject a silent rewrite, then ship.
- **Demo shift**: open `index.html?demo=1` for slower clocks and coaching.
- **Demo video**: `demo.mp4` in this folder.
- **Navigation**: Arcade, Play, Story, How to play, and Sound stay in the top bar. During a shift, Menu, Help, and Pause are on the desk. Esc pauses. Story has the same top bar, plus How to play.

First arcade shift is guided. After that, a boss reads your misses. With `GROQ_API_KEY`, Groq writes the next round's lookalike facts, target, and trick. Without it, an offline boss takes over and says so.

## 90-second demo

1. Title screen: "Four chats. Four facts. They forget. They rush you."
2. Play. Show the four values, then the blank shuffled backs.
3. Feed one chat. Let a rewrite flash. Bin the fake.
4. If a lie gets through, pin the true card and restart the poisoned chat.
5. Die on purpose or finish the collapse. Show the boss taunt and the line: *A chat believed a rewritten fact. That is context collapse.*
6. Optional: open story mode and show the keep-vs-replace rewrite.

## Run locally

```bash
npx vercel dev
```

Set `GROQ_API_KEY` in the Vercel environment, or in `.env.local` for local play. Optional: `GROQ_MODEL`.

Static preview without the AI routes:

```bash
npx serve .
```

The game still runs. The boss and story scenarios fall back offline.

## Deploy

This is a static site plus three Vercel serverless routes in `api/`.

1. Install the Vercel CLI if you need it: `npm i -g vercel`
2. From this folder, run `vercel` and follow the prompts. Accept the defaults. The output directory is the project root.
3. In the Vercel project, open **Settings → Environment Variables** and add `GROQ_API_KEY`. Optional: `GROQ_MODEL`.
4. Run `vercel --prod`.
5. Open the production URL. `/api/health` should return `{"ok":true,"ai":true}` when the key is set.

No build step. `vercel.json` only turns on clean URLs.

If you skip the Groq key, the live site still plays. The boss and story scenarios fall back offline and say so.

## How the AI is used

- `api/boss.js` turns the last shift's misses, caught fakes, and survival time into the next arcade round.
- `api/scenario.js` writes a fresh story-mode desk, and can trap the kind of mix-up you last shipped.
- Both routes validate the model JSON. Boss cards must stay real times, rooms, percents, and files. Story tasks that echo the prompt are rejected. Bad output is retried, then the game falls back offline. The client never trusts an unchecked payload.
- No player account. Stats stay in `localStorage`.

## What to say if a judge asks why this exists

People now keep the real plan in their head while four models improvise around it. Context Collapse makes that labour visible, then gives you one move that real workflows also need: a pinned source of truth.
