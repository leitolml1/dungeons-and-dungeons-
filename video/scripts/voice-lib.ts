/**
 * The testable half of scripts/voice.ts: settings, request bodies, response
 * checks and error messages for ElevenLabs' text-to-speech API.
 */
import { createHash } from 'node:crypto';
import { LANGS, type Lang } from '../src/script.ts';
import type { Alignment } from '../src/timeline.ts';

export const API = 'https://api.elevenlabs.io/v1';
/** "George", one of ElevenLabs' default voices: warm, for storytelling. */
export const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
/** ElevenLabs' recommended model for narration in English and Spanish. */
export const DEFAULT_MODEL = 'eleven_multilingual_v2';
export const OUTPUT_FORMAT = 'mp3_44100_128';
export const VOICE_SETTINGS = { stability: 0.45, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: 1 } as const;

export interface VoiceConfig {
  apiKey: string | null;
  voiceId: Record<Lang, string>;
  model: string;
}

export interface CliOptions {
  langs: Lang[];
  only: string[];
  force: boolean;
  dryRun: boolean;
  listVoices: boolean;
}

export interface TtsResult {
  audioBase64: string;
  alignment: Alignment;
}

/** Reads ELEVENLABS_* settings; the Spanish voice can differ from the English one. */
export function readConfig(env: Readonly<Record<string, string | undefined>>): VoiceConfig {
  const pick = (name: string) => env[name]?.trim() || null;
  const base = pick('ELEVENLABS_VOICE_ID') ?? DEFAULT_VOICE_ID;
  return {
    apiKey: pick('ELEVENLABS_API_KEY'),
    voiceId: { en: pick('ELEVENLABS_VOICE_ID_EN') ?? base, es: pick('ELEVENLABS_VOICE_ID_ES') ?? base },
    model: pick('ELEVENLABS_MODEL') ?? DEFAULT_MODEL,
  };
}

/** `--lang en,es --only hook,turn --force --dry-run --voices` */
export function parseArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = { langs: [...LANGS], only: [], force: false, dryRun: false, listVoices: false };
  const list = (value: string | undefined, flag: string) => {
    if (!value || value.startsWith('--')) throw new Error(`${flag} needs a value`);
    return value.split(',').map((s) => s.trim()).filter(Boolean);
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--force') options.force = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--voices') options.listVoices = true;
    else if (arg === '--only') options.only = list(argv[++i], arg);
    else if (arg === '--lang') {
      const langs = list(argv[++i], arg);
      const bad = langs.filter((l) => !LANGS.includes(l as Lang));
      if (bad.length) throw new Error(`Unknown language ${bad.join(', ')}: use ${LANGS.join(' or ')}`);
      options.langs = langs as Lang[];
    } else throw new Error(`Unknown option ${arg}`);
  }
  return options;
}

/** Identifies a take: the same text, voice, model and settings never need paying for twice. */
export function takeHash(text: string, voiceId: string, model: string): string {
  return createHash('sha256').update(JSON.stringify([text, voiceId, model, VOICE_SETTINGS, OUTPUT_FORMAT])).digest('hex').slice(0, 16);
}

/**
 * Whether a recorded take can be reused: same hash and its audio still there.
 * The neighbouring lines sent for continuity are not part of the hash, so
 * after rewording a line, `--force --only <its neighbours>` re-records them too.
 */
export function takeIsFresh(take: { hash?: unknown; file?: unknown } | null, expectedHash: string, audioExists: (file: string) => boolean): boolean {
  return !!take && take.hash === expectedHash && typeof take.file === 'string' && audioExists(take.file);
}

/** The body of one `/with-timestamps` request; neighbouring lines keep the delivery continuous. */
export function requestBody(text: string, model: string, lang: Lang, previous?: string, next?: string) {
  return {
    text,
    model_id: model,
    voice_settings: VOICE_SETTINGS,
    // Multilingual v2 picks the language from the text and does not take a code.
    ...(model === DEFAULT_MODEL ? {} : { language_code: lang }),
    ...(previous ? { previous_text: previous } : {}),
    ...(next ? { next_text: next } : {}),
  };
}

const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** Checks the API's answer before anything is written to disk. */
export function parseTts(json: unknown): TtsResult {
  const body = json as { audio_base64?: unknown; alignment?: unknown; normalized_alignment?: unknown } | null;
  if (!body || typeof body.audio_base64 !== 'string' || !body.audio_base64) throw new Error('ElevenLabs sent no audio');
  const a = (body.alignment ?? body.normalized_alignment) as Partial<Alignment> | null | undefined;
  const ok =
    a &&
    Array.isArray(a.characters) &&
    a.characters.every((c) => typeof c === 'string') &&
    isNumbers(a.character_start_times_seconds) &&
    isNumbers(a.character_end_times_seconds) &&
    a.characters.length > 0;
  if (!ok) throw new Error('ElevenLabs sent no word timings (alignment)');
  return { audioBase64: body.audio_base64, alignment: a as Alignment };
}

/** A plain explanation of an HTTP failure; never repeats the key. */
export function describeHttpError(status: number, body: string): string {
  const detail = body.replace(/\s+/g, ' ').slice(0, 300);
  if (status === 401) return 'ElevenLabs rejected the API key (401). Check ELEVENLABS_API_KEY in video/.env.';
  if (status === 402) return `Your ElevenLabs plan is out of credits or cannot use this voice/model (402): ${detail}`;
  if (status === 404) return `ElevenLabs does not know that voice (404). Run "npm run video:voice -- --voices" to list yours. ${detail}`;
  if (status === 422) return `ElevenLabs refused the request (422): ${detail}`;
  if (status === 429) return 'ElevenLabs is rate-limiting or the quota is used up (429). Wait a minute and run it again: finished lines are kept.';
  return `ElevenLabs answered ${status}: ${detail}`;
}
