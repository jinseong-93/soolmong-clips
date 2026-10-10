// TTS 단계. ClipScript → WAV 오디오 + Timing. provider 는 TTS_PROVIDER 로 고릅니다.
import { type ClipScript, Timing } from "@soolmong/schema";
import { RATE, synthesizeAzure, type TtsSegment, VOICE } from "./azure.ts";

const SEGMENT_GAP_MS = 80; // 같은 장면 안 구간 사이
const SCENE_GAP_MS = 250; // 장면 사이
const TAIL_MS = 1000; // CTA 뒤 여백. 영상 길이는 오디오가 정하므로 오디오에 넣습니다

// 장면 순서 → narration 순서로 펼칩니다. 이 순번이 TimedWord.segment 입니다
export function toSegments(script: ClipScript): TtsSegment[] {
  const out: TtsSegment[] = [];
  script.scenes.forEach((scene, si) => {
    scene.narration.forEach((seg, ni) => {
      const lastInScene = ni === scene.narration.length - 1;
      const lastScene = si === script.scenes.length - 1;
      out.push({ text: seg.say, pauseAfterMs: !lastInScene ? SEGMENT_GAP_MS : lastScene ? TAIL_MS : SCENE_GAP_MS });
    });
  });
  return out;
}

export async function synthesizeScript(script: ClipScript): Promise<{ audio: Buffer; timing: Timing }> {
  const provider = process.env.TTS_PROVIDER ?? "azure";
  if (provider !== "azure") throw new Error(`TTS_PROVIDER=${provider} 는 아직 구현하지 않았습니다 (azure 만 지원)`);
  const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = process.env;
  if (!key || !region) throw new Error("AZURE_SPEECH_KEY, AZURE_SPEECH_REGION 환경변수가 필요합니다");
  const r = await synthesizeAzure(toSegments(script), key, region);
  const timing = Timing.parse({ version: 1, provider, voice: VOICE, rate: RATE, durationMs: r.durationMs, words: r.words });
  return { audio: r.audio, timing };
}
