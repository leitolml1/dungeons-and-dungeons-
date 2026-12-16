import { describe, expect, it } from 'vitest';
import { beatTimes, captionLines, clipSegments, estimateWords, planTimeline, retimeWords, wordsFromAlignment, type VoiceManifest } from './timeline.ts';

const alignmentOf = (text: string, perChar = 0.05) => ({
  characters: [...text],
  character_start_times_seconds: [...text].map((_, i) => i * perChar),
  character_end_times_seconds: [...text].map((_, i) => (i + 1) * perChar),
});

describe('wordsFromAlignment', () => {
  it('turns ElevenLabs character timings into timed words', () => {
    const words = wordsFromAlignment(alignmentOf('Go deeper.  Now'));
    expect(words.map((w) => w.text)).toEqual(['Go', 'deeper.', 'Now']);
    expect(words[0]).toMatchObject({ start: 0, end: 0.1 });
    expect(words[1].start).toBeCloseTo(0.15);
    expect(words[1].end).toBeCloseTo(0.5);
    expect(words[2].start).toBeCloseTo(0.6);
  });

  it('rejects alignments whose arrays disagree in length', () => {
    expect(() => wordsFromAlignment({ characters: ['a'], character_start_times_seconds: [], character_end_times_seconds: [0.1] })).toThrow(/alignment/);
  });
});

describe('estimateWords', () => {
  it('spreads words over time in order, pausing after punctuation', () => {
    const words = estimateWords('One dungeon. One pot');
    expect(words.map((w) => w.text)).toEqual(['One', 'dungeon.', 'One', 'pot']);
    for (let i = 1; i < words.length; i++) expect(words[i].start).toBeGreaterThanOrEqual(words[i - 1].end);
    const gapAfterStop = words[2].start - words[1].end;
    const plainGap = words[1].start - words[0].end;
    expect(gapAfterStop).toBeGreaterThan(plainGap);
  });

  it('gives an empty text no words', () => {
    expect(estimateWords('   ')).toEqual([]);
  });
});

describe('captionLines', () => {
  it('keeps every line within the width and every word in order', () => {
    const words = estimateWords('Stellar Dungeon is a turn-based 3D dungeon crawler that runs in the browser, for two to four players.');
    const lines = captionLines(words, 32);
    expect(lines.flatMap((l) => l.words)).toEqual(words);
    for (const l of lines) expect(l.text.length).toBeLessThanOrEqual(32);
    expect(lines[0].start).toBe(words[0].start);
  });

  it('starts a new line after the end of a sentence', () => {
    const lines = captionLines(estimateWords('Only one wins. The pot is yours.'), 60);
    expect(lines.map((l) => l.text)).toEqual(['Only one wins.', 'The pot is yours.']);
  });
});

describe('beatTimes', () => {
  const words = estimateWords('And if someone lies? Every move travels sealed. The referee replays it and pays.');

  it('finds each keyword after the previous one, ignoring case and accents', () => {
    const [lies, sealed, replays] = beatTimes(words, ['LIES', 'séaled', 'replay'], 10);
    expect(lies).toBe(words[3].start);
    expect(sealed).toBe(words[7].start);
    expect(replays).toBe(words[10].start);
  });

  it('spreads beats evenly when a keyword is missing', () => {
    expect(beatTimes([], ['a', 'b'], 9)).toEqual([0, 4.5]);
  });

  it('never moves a beat before the previous one', () => {
    const late = [{ text: 'early', start: 1, end: 1.2 }, { text: 'later', start: 6, end: 6.3 }];
    const [first, missing, third] = beatTimes(late, ['later', 'nowhere', 'early'], 3);
    expect(first).toBe(6);
    expect(missing).toBe(6);
    expect(third).toBe(6);
  });

  it('does not match a keyword made only of punctuation', () => {
    expect(beatTimes(words, ['?!', 'sealed'], 9)[0]).toBe(0);
  });
});

describe('retimeWords', () => {
  const said = estimateWords('Play it at stellar-dungeon dot vercel dot app now.');

  it('keeps the shared words and spreads the differing ones over their span', () => {
    const shown = retimeWords(said, 'Play it at stellar-dungeon.vercel.app now.');
    expect(shown.map((w) => w.text)).toEqual(['Play', 'it', 'at', 'stellar-dungeon.vercel.app', 'now.']);
    expect(shown[2]).toEqual(said[2]);
    expect(shown[3].start).toBe(said[3].start);
    expect(shown[3].end).toBeCloseTo(said[7].end);
    expect(shown[4]).toEqual(said[8]);
  });

  it('gives a caption word the voice never says the span of the word before it', () => {
    const shown = retimeWords(said, 'Play it at stellar-dungeon dot vercel dot app now. Go!');
    expect(shown[shown.length - 1].text).toBe('Go!');
    expect(shown[shown.length - 1].end).toBeGreaterThan(shown[shown.length - 1].start);
  });

  it('drops words the captions leave out', () => {
    const shown = retimeWords(said, 'Play it at stellar-dungeon.vercel.app');
    expect(shown.map((w) => w.text)).toEqual(['Play', 'it', 'at', 'stellar-dungeon.vercel.app']);
    expect(shown[3].end).toBeCloseTo(said[8].end);
  });

  it('estimates the timing when nothing was said', () => {
    expect(retimeWords([], 'Hi there').map((w) => w.text)).toEqual(['Hi', 'there']);
  });

  it('is used by the plan for captions, not for the length of the scene', () => {
    const scenes = [{ id: 'o', text: 'Go to site dot com', show: 'Go to site.com' }];
    const plan = planTimeline(scenes, null, { fps: 30, transition: 10 });
    expect(plan.scenes[0].words.map((w) => w.text)).toEqual(['Go', 'to', 'site.com']);
    expect(plan.scenes[0].durationInFrames).toBe(planTimeline([{ id: 'o', text: 'Go to site dot com' }], null, { fps: 30, transition: 10 }).scenes[0].durationInFrames);
  });
});

describe('clipSegments', () => {
  it('plays clips back to back at full speed when they fill the scene', () => {
    expect(clipSegments(['a', 'b'], { a: 4, b: 4 }, 150, 30)).toEqual({
      rate: 1,
      segments: [
        { id: 'a', from: 0, frames: 120 },
        { id: 'b', from: 120, frames: 120 },
      ],
    });
  });

  it('slows short footage down before repeating it', () => {
    const { rate, segments } = clipSegments(['a'], { a: 9 }, 300, 30);
    expect(rate).toBeCloseTo(0.9);
    expect(segments).toEqual([{ id: 'a', from: 0, frames: 300 }]);
  });

  it('repeats footage that is far too short, at the slowest speed', () => {
    const { rate, segments } = clipSegments(['a'], { a: 2 }, 300, 30);
    expect(rate).toBe(0.72);
    expect(segments.length).toBeGreaterThan(1);
    expect(segments[1].from).toBe(segments[0].frames);
  });

  it('never ends with a one-frame flash when rounding falls short', () => {
    // 3 clips of 101 frames each, slowed to fill 400 frames: rounding leaves one frame over.
    const { segments } = clipSegments(['a', 'b', 'c'], { a: 101 / 30, b: 101 / 30, c: 101 / 30 }, 400, 30);
    expect(segments.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    const end = segments[2].from + segments[2].frames;
    expect(end).toBe(400);
  });

  it('gives nothing to play when the footage is missing', () => {
    expect(clipSegments(['a'], {}, 300, 30).segments).toEqual([]);
  });
});

describe('planTimeline', () => {
  const scenes = [
    { id: 'a', text: 'One two three four five.' },
    { id: 'b', text: 'Six seven.', pad: { lead: 1, tail: 2 } },
  ];

  it('places scenes back to back, overlapping by the transition', () => {
    const plan = planTimeline(scenes, null, { fps: 30, transition: 10 });
    const [a, b] = plan.scenes;
    expect(a.from).toBe(0);
    expect(b.from).toBe(a.durationInFrames - 10);
    expect(plan.durationInFrames).toBe(b.from + b.durationInFrames);
    expect(a.audio).toBeNull();
    expect(b.voiceFrom).toBe(30);
  });

  it('times scenes from the recorded voice when there is one', () => {
    const manifest: VoiceManifest = {
      lang: 'en',
      voiceId: 'v',
      model: 'm',
      scenes: { a: { file: 'voice/en/a.mp3', duration: 4, words: [{ text: 'One', start: 0, end: 3.9 }] } },
    };
    const plan = planTimeline(scenes, manifest, { fps: 30, transition: 10 });
    expect(plan.scenes[0].audio).toBe('voice/en/a.mp3');
    // lead 0.35 s + 4 s of voice + tail 0.7 s, in frames, rounded up.
    expect(plan.scenes[0].durationInFrames).toBe(Math.ceil((0.35 + 4 + 0.7) * 30));
    expect(plan.scenes[1].audio).toBeNull();
  });

  it('mixes recorded and estimated scenes when only some lines have a voice', () => {
    const manifest: VoiceManifest = { lang: 'en', voiceId: 'v', model: 'm', scenes: { b: { file: 'voice/en/b.mp3', duration: 1, words: [] } } };
    const plan = planTimeline(scenes, manifest, { fps: 30, transition: 10 });
    expect(plan.scenes.map((s) => s.audio)).toEqual([null, 'voice/en/b.mp3']);
    expect(plan.scenes[0].words.length).toBe(5);
  });

  it('never makes a scene shorter than the minimum', () => {
    const plan = planTimeline([{ id: 'x', text: '' }], null, { fps: 30, transition: 10 });
    expect(plan.scenes[0].durationInFrames).toBeGreaterThanOrEqual(60);
  });
});
