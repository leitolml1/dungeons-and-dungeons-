import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, DEFAULT_VOICE_ID, describeHttpError, parseArgs, parseTts, readConfig, requestBody, takeHash, takeIsFresh } from './voice-lib.ts';

describe('readConfig', () => {
  it('falls back to the default voice and model, with no key', () => {
    expect(readConfig({})).toEqual({ apiKey: null, voiceId: { en: DEFAULT_VOICE_ID, es: DEFAULT_VOICE_ID }, model: DEFAULT_MODEL });
  });

  it('lets each language have its own voice', () => {
    const c = readConfig({ ELEVENLABS_API_KEY: ' k ', ELEVENLABS_VOICE_ID: 'base', ELEVENLABS_VOICE_ID_ES: 'spanish', ELEVENLABS_MODEL: 'eleven_v4' });
    expect(c).toEqual({ apiKey: 'k', voiceId: { en: 'base', es: 'spanish' }, model: 'eleven_v4' });
  });
});

describe('parseArgs', () => {
  it('does both languages and every scene by default', () => {
    expect(parseArgs([])).toEqual({ langs: ['en', 'es'], only: [], force: false, dryRun: false, listVoices: false });
  });

  it('reads languages, scenes and switches', () => {
    expect(parseArgs(['--lang', 'es', '--only', 'hook, turn', '--force', '--dry-run'])).toMatchObject({ langs: ['es'], only: ['hook', 'turn'], force: true, dryRun: true });
  });

  it('refuses unknown languages, options and missing values', () => {
    expect(() => parseArgs(['--lang', 'fr'])).toThrow(/Unknown language fr/);
    expect(() => parseArgs(['--loud'])).toThrow(/Unknown option/);
    expect(() => parseArgs(['--only'])).toThrow(/needs a value/);
  });
});

describe('takeHash', () => {
  it('changes with the text, the voice or the model', () => {
    const base = takeHash('Hi', 'v', 'm');
    expect(takeHash('Hi', 'v', 'm')).toBe(base);
    expect(takeHash('Hi!', 'v', 'm')).not.toBe(base);
    expect(takeHash('Hi', 'w', 'm')).not.toBe(base);
    expect(takeHash('Hi', 'v', 'n')).not.toBe(base);
  });
});

describe('takeIsFresh', () => {
  const take = { hash: 'abc', file: 'voice/en/hook.mp3' };
  const there = () => true;

  it('reuses a take with the same hash whose audio is still there', () => {
    expect(takeIsFresh(take, 'abc', there)).toBe(true);
  });

  it('records again when the text changed, the take is missing or its audio is gone', () => {
    expect(takeIsFresh(take, 'other', there)).toBe(false);
    expect(takeIsFresh(null, 'abc', there)).toBe(false);
    expect(takeIsFresh(take, 'abc', () => false)).toBe(false);
    expect(takeIsFresh({ hash: 'abc' }, 'abc', there)).toBe(false);
  });
});

describe('requestBody', () => {
  it('sends no language code to Multilingual v2, and one to other models', () => {
    expect(requestBody('Hola', DEFAULT_MODEL, 'es')).not.toHaveProperty('language_code');
    expect(requestBody('Hola', 'eleven_v4', 'es')).toMatchObject({ language_code: 'es', model_id: 'eleven_v4' });
  });

  it('passes the neighbouring lines for a continuous delivery', () => {
    expect(requestBody('B', DEFAULT_MODEL, 'en', 'A', 'C')).toMatchObject({ text: 'B', previous_text: 'A', next_text: 'C' });
    expect(requestBody('B', DEFAULT_MODEL, 'en')).not.toHaveProperty('previous_text');
  });
});

describe('parseTts', () => {
  const alignment = { characters: ['H', 'i'], character_start_times_seconds: [0, 0.1], character_end_times_seconds: [0.1, 0.2] };

  it('returns the audio and the timings', () => {
    expect(parseTts({ audio_base64: 'AAA', alignment })).toEqual({ audioBase64: 'AAA', alignment });
  });

  it('uses the normalized timings when the plain ones are missing', () => {
    expect(parseTts({ audio_base64: 'AAA', alignment: null, normalized_alignment: alignment }).alignment).toEqual(alignment);
  });

  it('rejects answers without audio or timings', () => {
    expect(() => parseTts(null)).toThrow(/no audio/);
    expect(() => parseTts({ audio_base64: 'AAA' })).toThrow(/no word timings/);
    expect(() => parseTts({ audio_base64: 'AAA', alignment: { ...alignment, character_end_times_seconds: ['x'] } })).toThrow(/no word timings/);
  });
});

describe('describeHttpError', () => {
  it('explains the usual failures without echoing secrets', () => {
    expect(describeHttpError(401, 'invalid key sk_123')).not.toContain('sk_123');
    expect(describeHttpError(401, '')).toMatch(/ELEVENLABS_API_KEY/);
    expect(describeHttpError(429, '')).toMatch(/run it again/);
    expect(describeHttpError(500, 'boom')).toBe('ElevenLabs answered 500: boom');
  });
});
