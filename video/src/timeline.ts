/**
 * Timing maths for the video, kept free of React and Remotion so the voice
 * script (plain Node) and the tests can use it: words from ElevenLabs'
 * character timings, caption lines, keyword beats and the scene plan.
 */

export interface Word {
  text: string;
  /** Seconds from the start of the scene's voice clip. */
  start: number;
  end: number;
}

/** The `alignment` object ElevenLabs returns with `/with-timestamps`. */
export interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

export interface VoiceClip {
  /** Path inside public/, e.g. voice/en/hook.mp3. */
  file: string;
  /** Seconds until the voice stops talking. */
  duration: number;
  words: Word[];
}

export interface VoiceManifest {
  lang: string;
  voiceId: string;
  model: string;
  scenes: Record<string, VoiceClip>;
}

export interface Caption {
  text: string;
  start: number;
  end: number;
  words: Word[];
}

export interface TimedScene {
  id: string;
  /** First frame of the scene in the whole video. */
  from: number;
  durationInFrames: number;
  /** Frame, inside the scene, where the voice starts. */
  voiceFrom: number;
  /** The voice clip, or null until `npm run video:voice` has made it. */
  audio: string | null;
  words: Word[];
}

export interface Plan {
  scenes: TimedScene[];
  durationInFrames: number;
}

export interface PlanScene {
  id: string;
  /** What the voice says. */
  text: string;
  /** What the captions show instead, when it reads differently (a web address). */
  show?: string;
  pad?: { lead?: number; tail?: number };
}

const LEAD_S = 0.35;
const TAIL_S = 0.7;
const MIN_SCENE_S = 2;
/** A calm narration pace, for timing scenes before the real voice exists. */
const WORDS_PER_SECOND = 2.6;
const SENTENCE_END = /[.!?…:;]["”’)]*$/;
const CLAUSE_END = /[,—–]["”’)]*$/;

/** Groups ElevenLabs' per-character timings into words. */
export function wordsFromAlignment(a: Alignment): Word[] {
  const n = a.characters.length;
  if (a.character_start_times_seconds.length !== n || a.character_end_times_seconds.length !== n) {
    throw new Error('ElevenLabs alignment: the character and time arrays differ in length');
  }
  const words: Word[] = [];
  let text = '';
  let start = 0;
  let end = 0;
  const flush = () => {
    if (text) words.push({ text, start, end });
    text = '';
  };
  for (let i = 0; i < n; i++) {
    const ch = a.characters[i];
    if (/\s/.test(ch)) {
      flush();
      continue;
    }
    if (!text) start = a.character_start_times_seconds[i];
    text += ch;
    end = a.character_end_times_seconds[i];
  }
  flush();
  return words;
}

/** Times words at a steady pace, with pauses at punctuation (used until the voice exists). */
export function estimateWords(text: string, wordsPerSecond = WORDS_PER_SECOND): Word[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  const perChar = 1 / (wordsPerSecond * 5.2);
  const words: Word[] = [];
  let t = 0;
  for (const token of tokens) {
    const length = Math.max(2, token.length) * perChar;
    words.push({ text: token, start: t, end: t + length });
    t += length + perChar;
    if (SENTENCE_END.test(token)) t += 0.35;
    else if (CLAUSE_END.test(token)) t += 0.15;
  }
  return words;
}

/**
 * Times a caption text that differs from what was said ("stellar-dungeon.vercel.app"
 * for "stellar-dungeon dot vercel dot app"): words both share at the start and
 * the end keep their own timing, the differing middle is spread over its span.
 */
export function retimeWords(spoken: readonly Word[], display: string): Word[] {
  const shown = display.split(/\s+/).filter(Boolean);
  if (!spoken.length) return estimateWords(display);
  let head = 0;
  while (head < shown.length && head < spoken.length && shown[head] === spoken[head].text) head++;
  let tail = 0;
  while (tail < shown.length - head && tail < spoken.length - head && shown[shown.length - 1 - tail] === spoken[spoken.length - 1 - tail].text) tail++;
  const saidMiddle = spoken.slice(head, spoken.length - tail);
  const shownMiddle = shown.slice(head, shown.length - tail);
  // Nothing said in between (an added caption word): borrow the last shared word's span.
  const anchor = spoken[Math.max(0, head - 1)];
  const from = saidMiddle[0]?.start ?? anchor.start;
  const to = saidMiddle[saidMiddle.length - 1]?.end ?? anchor.end;
  const chars = shownMiddle.reduce((n, w) => n + w.length, 0) || 1;
  let at = 0;
  const middle = shownMiddle.map((text) => {
    const start = from + ((to - from) * at) / chars;
    at += text.length;
    return { text, start, end: from + ((to - from) * at) / chars };
  });
  return [...spoken.slice(0, head), ...middle, ...spoken.slice(spoken.length - tail)];
}

/** Splits words into caption lines of at most `maxChars`, breaking after sentences. */
export function captionLines(words: readonly Word[], maxChars = 46): Caption[] {
  const lines: Caption[] = [];
  let current: Word[] = [];
  const textOf = (ws: readonly Word[]) => ws.map((w) => w.text).join(' ');
  const push = () => {
    if (!current.length) return;
    lines.push({ text: textOf(current), start: current[0].start, end: current[current.length - 1].end, words: current });
    current = [];
  };
  for (const word of words) {
    if (current.length && textOf([...current, word]).length > maxChars) push();
    current.push(word);
    const length = textOf(current).length;
    if (SENTENCE_END.test(word.text) || (CLAUSE_END.test(word.text) && length > maxChars * 0.55)) push();
  }
  push();
  return lines;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * When each keyword is said: the start of the first word, after the previous
 * beat, that begins with it. A keyword the voice never says falls back to an
 * even split of `span` seconds.
 */
export function beatTimes(words: readonly Word[], keywords: readonly string[], span: number): number[] {
  let from = 0;
  let previous = 0;
  return keywords.map((keyword, k) => {
    const key = fold(keyword);
    const i = key ? words.findIndex((w, j) => j >= from && fold(w.text).startsWith(key)) : -1;
    if (i >= 0) from = i + 1;
    // Beats never go backwards, even when a keyword is missing.
    previous = Math.max(previous, i >= 0 ? words[i].start : (span * k) / keywords.length);
    return previous;
  });
}

export interface ClipSegment {
  id: string;
  from: number;
  frames: number;
}

/** Footage may be slowed down this far to fill a scene before it starts to repeat. */
const SLOWEST_CLIP = 0.72;

/**
 * Lays gameplay clips (lengths in seconds) over a scene: in order, at one
 * shared speed, slowed down a little before any clip has to repeat.
 */
export function clipSegments(
  clips: readonly string[],
  lengths: Readonly<Record<string, number>>,
  sceneFrames: number,
  fps: number,
): { rate: number; segments: ClipSegment[] } {
  const framesOf = (id: string) => Math.floor((lengths[id] ?? 0) * fps);
  const footage = clips.reduce((sum, id) => sum + framesOf(id), 0);
  const rate = Math.min(1, Math.max(SLOWEST_CLIP, footage / sceneFrames));
  const segments: ClipSegment[] = [];
  if (footage <= 0) return { rate, segments };
  let at = 0;
  // Stop a frame early: rounding must not start a one-frame flash of the next clip.
  for (let i = 0; at < sceneFrames - 1; i++) {
    const id = clips[i % clips.length];
    const frames = Math.round(framesOf(id) / rate);
    if (frames > 0) segments.push({ id, from: at, frames });
    at += frames;
  }
  const last = segments[segments.length - 1];
  if (last && at < sceneFrames) segments[segments.length - 1] = { ...last, frames: last.frames + sceneFrames - at };
  return { rate, segments };
}

/** Places every scene on the timeline, from the recorded voice or an estimate. */
export function planTimeline(
  scenes: readonly PlanScene[],
  voice: VoiceManifest | null,
  { fps, transition }: { fps: number; transition: number },
): Plan {
  let from = 0;
  const timed = scenes.map((scene) => {
    const clip = voice?.scenes[scene.id] ?? null;
    const said = clip ? clip.words : estimateWords(scene.text);
    const speech = clip ? clip.duration : (said[said.length - 1]?.end ?? 0);
    const words = scene.show ? retimeWords(said, scene.show) : said;
    const lead = scene.pad?.lead ?? LEAD_S;
    const tail = scene.pad?.tail ?? TAIL_S;
    const durationInFrames = Math.max(Math.ceil(MIN_SCENE_S * fps), Math.ceil((lead + speech + tail) * fps), transition * 2 + 1);
    const out: TimedScene = { id: scene.id, from, durationInFrames, voiceFrom: Math.round(lead * fps), audio: clip?.file ?? null, words };
    from += durationInFrames - transition;
    return out;
  });
  const last = timed[timed.length - 1];
  return { scenes: timed, durationInFrames: last ? last.from + last.durationInFrames : 1 };
}
