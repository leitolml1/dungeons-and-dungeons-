/**
 * Records the voice-over with ElevenLabs: one MP3 per scene and language in
 * public/voice/<lang>/, with word timings for the captions, plus a manifest
 * the video reads to time every scene.
 *
 *   npm run video:voice                      both languages, only changed lines
 *   npm run video:voice -- --lang en --only hook,turn --force
 *   npm run video:voice -- --dry-run         shows what it would send and the characters it costs
 *   npm run video:voice -- --voices          lists the voices your account can use
 *
 * Needs ELEVENLABS_API_KEY in video/.env (see video/.env.example).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SCENES, type Lang } from '../src/script.ts';
import { wordsFromAlignment, type VoiceClip, type VoiceManifest } from '../src/timeline.ts';
import { API, OUTPUT_FORMAT, describeHttpError, parseArgs, parseTts, readConfig, requestBody, takeHash, takeIsFresh, type VoiceConfig } from './voice-lib.ts';

/** A stalled connection should fail, not hang the script. */
const REQUEST_TIMEOUT_MS = 90_000;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENV_FILE = `${ROOT}.env`;
const voiceDir = (lang: Lang) => `${ROOT}public/voice/${lang}/`;
const say = (line: string) => process.stdout.write(`${line}\n`);

interface Take extends VoiceClip {
  hash: string;
  text: string;
}

const readTake = (path: string): Take | null => {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Take;
  } catch {
    return null;
  }
};

/** A take is reusable when its text, voice and model match and its audio is still on disk. */
const isFresh = (lang: Lang, index: number, config: VoiceConfig) => {
  const scene = SCENES[index];
  const take = readTake(`${voiceDir(lang)}${scene.id}.json`);
  return takeIsFresh(take, takeHash(scene.say[lang], config.voiceId[lang], config.model), (file) => existsSync(`${ROOT}public/${file}`)) ? take : null;
};

async function call(path: string, apiKey: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json', ...init.headers },
  });
  if (!res.ok) throw new Error(describeHttpError(res.status, await res.text()));
  return res.json();
}

async function listVoices(apiKey: string) {
  const body = (await call('/voices', apiKey)) as { voices?: { voice_id: string; name: string; labels?: Record<string, string> }[] };
  for (const v of body.voices ?? []) {
    const labels = Object.values(v.labels ?? {}).join(', ');
    say(`${v.voice_id}  ${v.name}${labels ? `  (${labels})` : ''}`);
  }
}

async function record(lang: Lang, index: number, config: VoiceConfig): Promise<Take> {
  const scene = SCENES[index];
  const text = scene.say[lang];
  const model = config.model;
  const voiceId = config.voiceId[lang];
  const body = requestBody(text, model, lang, SCENES[index - 1]?.say[lang], SCENES[index + 1]?.say[lang]);
  const json = await call(`/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=${OUTPUT_FORMAT}`, config.apiKey ?? '', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const { audioBase64, alignment } = parseTts(json);
  const words = wordsFromAlignment(alignment);
  const duration = Math.max(...alignment.character_end_times_seconds);
  const file = `voice/${lang}/${scene.id}.mp3`;
  writeFileSync(`${ROOT}public/${file}`, Buffer.from(audioBase64, 'base64'));
  return { hash: takeHash(text, voiceId, model), text, file, duration, words };
}

function writeManifest(lang: Lang, config: VoiceConfig) {
  const scenes: Record<string, VoiceClip> = {};
  const stale: string[] = [];
  SCENES.forEach((scene, index) => {
    const take = isFresh(lang, index, config);
    if (take) scenes[scene.id] = { file: take.file, duration: take.duration, words: take.words };
    else stale.push(scene.id);
  });
  const manifest: VoiceManifest = { lang, voiceId: config.voiceId[lang], model: config.model, scenes };
  writeFileSync(`${voiceDir(lang)}manifest.json`, `${JSON.stringify(manifest, null, 1)}\n`);
  return stale;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  const config = readConfig(process.env);
  const unknown = options.only.filter((id) => !SCENES.some((s) => s.id === id));
  if (unknown.length) throw new Error(`Unknown scene ${unknown.join(', ')}: pick from ${SCENES.map((s) => s.id).join(', ')}`);
  if (!config.apiKey && !options.dryRun) throw new Error('Put your ElevenLabs key in video/.env as ELEVENLABS_API_KEY=... (copy video/.env.example)');
  if (options.listVoices) return listVoices(config.apiKey ?? '');

  const todo: { lang: Lang; index: number }[] = [];
  for (const lang of options.langs) {
    mkdirSync(voiceDir(lang), { recursive: true });
    SCENES.forEach((scene, index) => {
      if (options.only.length && !options.only.includes(scene.id)) return;
      if (options.force || !isFresh(lang, index, config)) todo.push({ lang, index });
    });
  }
  const characters = todo.reduce((n, t) => n + SCENES[t.index].say[t.lang].length, 0);
  say(`${todo.length} line(s) to record, ${characters} characters (model ${config.model}).`);
  if (options.dryRun) {
    for (const t of todo) say(`  ${t.lang}/${SCENES[t.index].id}: ${SCENES[t.index].say[t.lang]}`);
    return;
  }

  try {
    for (const t of todo) {
      const id = SCENES[t.index].id;
      process.stdout.write(`  ${t.lang}/${id}... `);
      const take = await record(t.lang, t.index, config);
      writeFileSync(`${voiceDir(t.lang)}${id}.json`, `${JSON.stringify(take, null, 1)}\n`);
      say(`${take.duration.toFixed(1)} s`);
    }
  } finally {
    // Even after a failure, the lines already paid for go into the video.
    for (const lang of options.langs) {
      const stale = writeManifest(lang, config);
      if (stale.length) say(`  ${lang}: still without voice: ${stale.join(', ')} (the video times them by estimate)`);
    }
  }
}

main().catch((e: unknown) => {
  console.error('\nError:', e instanceof Error ? e.message : e);
  process.exit(1);
});
