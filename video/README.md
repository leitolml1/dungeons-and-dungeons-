# 🎬 Submission video

The demo video, edited in [Remotion](https://www.remotion.dev) from footage of the real game, with an [ElevenLabs](https://elevenlabs.io) voice-over. Two cuts come out of the same project: **English** and **Spanish**.

Nothing in it is mocked up:

* the gameplay takes are recorded from the real 3D board, with bots playing a real match in the engine;
* the screenshots come from a real staked match on Testnet;
* the drawn scenes (pot, referee, what was built) only show what the README states. The dispute scores and the transaction come from its example table.

## Make it

From the repository root, with the dev server running in another terminal (`npm run dev`):

```bash
npm install --prefix video        # once (Remotion, ~350 MB)

npm run video:clips               # 5 gameplay takes, 1080p, into video/public/clips (~2 min)
npm run video:shots               # menu, HUD and results screens, ES + EN, from a staked Testnet match (~5 min)

cp video/.env.example video/.env  # then paste your ElevenLabs key into it
npm run video:voice -- --dry-run  # what it would send and how many characters it costs
npm run video:voice               # records only the lines that changed since last time

npm run video:studio              # preview and scrub in the browser
npm run video:render              # → video/out/stellar-dungeon-en.mp4, -es.mp4, cover-en.png, cover-es.png
```

| Step | Needs | Output (git-ignored) |
|---|---|---|
| `video:clips` | dev server, a GPU (it refuses to record below 24 fps) | `public/clips/*.mp4`, posters, `manifest.json` with each length |
| `video:shots` | dev server, internet (Friendbot + Testnet). Spends only test tokens from a throw-away wallet | `public/shots/{es,en}/*.png` |
| `video:voice` | `ELEVENLABS_API_KEY` in `video/.env` | `public/voice/{en,es}/*.mp3` + word timings |
| `video:render` | the three above. Without a voice it still renders, marked *draft* | `out/` |

Optional: drop a `music.mp3` into `video/public/`. It plays at 12 % under the voice, with fades.

## Edit it

* **What the voice says and the titles on screen:** `src/script.ts`, one entry per scene. Keep every claim true to the main README, because judges check.
* **Timing is automatic.** Each scene lasts as long as its voice line plus a short pad. The captions follow the voice word by word, from ElevenLabs' timestamps.
* **Drawn scenes react to the voice.** In the pot, referee and "built" scenes, each step lights up when the voice says its keyword (the `beats` in `script.ts`).
* **Changing a line costs only that line.** Every take is cached by its text, voice and model, so `video:voice` re-sends only what changed.
* **Voice and model:** `ELEVENLABS_VOICE_ID`, `ELEVENLABS_VOICE_ID_ES` and `ELEVENLABS_MODEL` in `video/.env`. `npm run video:voice -- --voices` lists the voices your account can use. The default voice is George, with the model `eleven_multilingual_v2`.
* **New gameplay moments:** add a finder in `frontend/src/dev/clipDirector.ts` (dev only, never shipped).

## Code

| File | Role |
|---|---|
| `src/script.ts` | the scenes: picture, titles, voice-over (EN/ES) |
| `src/timeline.ts` | pure timing maths: words from timestamps, caption lines, beats, scene plan (tested) |
| `src/assets.ts` | reads what the recorders produced; anything missing shows as a placeholder |
| `src/Demo.tsx`, `src/Scene.tsx` | the cross-faded sequence; one scene's picture, title, captions and voice |
| `src/visuals/*` | gameplay clips, screenshots, the drawn scenes, the closing card |
| `scripts/voice.ts` | ElevenLabs `/with-timestamps` client (no SDK, Node 24 runs it as is) |
| `../scripts/record-video-clips.ts`, `../scripts/record-video-shots.ts` | the recorders |

`npm --prefix video test` runs the unit tests and `npm --prefix video run typecheck` checks the types.

## Licences

* Remotion is free for individuals and companies of up to three people. Check [remotion.pro/license](https://remotion.pro/license) if that changes for you.
* ElevenLabs' terms depend on your plan. Read your plan's rules on attribution and commercial use before publishing.
