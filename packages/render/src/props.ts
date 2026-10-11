// ClipScript + Timing → RenderProps(props.json). 프레임은 여기서 오디오 타이밍으로만 정합니다. remotion 을 import 하지 않습니다.
import { type ClipScript, RenderProps, type RenderScene, type Timing, type TimedWord, type Word } from "@soolmong/schema";

export const FPS = 30;
const frameOf = (ms: number) => Math.round((ms * FPS) / 1000);
const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");

// 구간의 say 단어 타이밍으로 "글자 위치 → ms" 선을 만들고, show 단어를 글자 위치 비율로 그 선에 올립니다.
// show 와 say 가 같으면 Azure 타이밍과 정확히 같고, 다르면("사 점" → "4점") 구간 안에서 비례 배분됩니다.
export function mapShowWords(show: string, said: TimedWord[]): Word[] {
  const anchors: [number, number][] = []; // [say 글자 위치, ms]
  let pos = 0;
  for (const w of said) {
    anchors.push([pos, w.startMs]);
    pos += letters(w.text).length;
    anchors.push([pos, w.endMs]);
  }
  const sayLen = pos;
  // 단어 경계에는 같은 위치의 점이 둘(앞 단어 끝, 다음 단어 시작) 있습니다. 시작은 뒤쪽, 끝은 앞쪽 점을 씁니다
  const lerp = ([x0, t0]: [number, number], [x1, t1]: [number, number], p: number) => (x1 === x0 ? t1 : t0 + ((t1 - t0) * (p - x0)) / (x1 - x0));
  const startAt = (p: number) => {
    const i = anchors.findLastIndex(([x]) => x <= p);
    const next = anchors[i + 1];
    return !next || anchors[i]![0] === p ? anchors[i]![1] : lerp(anchors[i]!, next, p);
  };
  const endAt = (p: number) => {
    const i = anchors.findIndex(([x]) => x >= p);
    const prev = anchors[i - 1];
    return !prev || anchors[i]![0] === p ? anchors[i]![1] : lerp(prev, anchors[i]!, p);
  };

  const tokens = show.split(/\s+/).filter(Boolean);
  const showLen = tokens.reduce((n, t) => n + letters(t).length, 0);
  let acc = 0;
  const words = tokens.map((text) => {
    const from = acc;
    acc += letters(text).length;
    return { text, startMs: Math.round(startAt((from / showLen) * sayLen)), endMs: Math.round(endAt((acc / showLen) * sayLen)) };
  });
  // 비례 배분으로 끝이 다음 단어 시작을 넘으면 자릅니다
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (next && w.endMs > next.startMs) w.endMs = next.startMs;
  });
  return words;
}

export function buildRenderProps(script: ClipScript, timing: Timing, audioSrc: string): RenderProps {
  const durationFrames = frameOf(timing.durationMs);
  let seg = 0;
  const timed = script.scenes.map((scene) => {
    const words: Word[] = [];
    const cueFrames: Record<string, number> = {};
    let startMs = 0;
    scene.narration.forEach((n, ni) => {
      const said = timing.words.filter((w) => w.segment === seg);
      if (said.length === 0) throw new Error(`timing.json 에 구간 ${seg} 의 단어가 없습니다 (장면 ${scene.id})`);
      if (ni === 0) startMs = said[0]!.startMs;
      if (n.cue) cueFrames[n.cue] = frameOf(said[0]!.startMs);
      words.push(...mapShowWords(n.show ?? n.say, said));
      seg++;
    });
    return { scene, startMs, words, cueFrames };
  });
  if (timing.words.some((w) => w.segment >= seg)) throw new Error(`timing.json 구간 수가 대본(${seg}개)보다 많습니다`);

  const scenes: RenderScene[] = timed.map((t, i) => {
    const startFrame = i === 0 ? 0 : frameOf(t.startMs);
    const end = i + 1 < timed.length ? frameOf(timed[i + 1]!.startMs) : durationFrames;
    return { scene: t.scene, startFrame, durationFrames: end - startFrame, words: t.words, cueFrames: t.cueFrames };
  });
  return RenderProps.parse({ version: 1, width: 1080, height: 1920, fps: FPS, durationFrames, audioSrc, scenes });
}
