// RenderProps — TTS 결과로 코드가 만드는 렌더 입력(props.json). 프레임이 확정되며 사람이 편집하지 않습니다.
import { z } from "zod";
import { Scene } from "./script.ts";

export const Word = z.object({
  text: z.string(), // 자막에 보일 표기 (show 가 있으면 show 기준)
  // 오디오 시작 기준 ms
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
});
export type Word = z.infer<typeof Word>;

export const RenderScene = z.object({
  scene: Scene,
  startFrame: z.number().int().nonnegative(),
  durationFrames: z.number().int().positive(),
  words: z.array(Word),
  cueFrames: z.record(z.string(), z.number().int().nonnegative()), // "gauge:0" → 컴포지션 기준 절대 프레임 (startFrame 과 같은 기준)
});
export type RenderScene = z.infer<typeof RenderScene>;

export const RenderProps = z.object({
  version: z.literal(1),
  width: z.literal(1080),
  height: z.literal(1920),
  fps: z.number().int().positive(),
  durationFrames: z.number().int().positive(),
  audioSrc: z.string().min(1),
  scenes: z.array(RenderScene).min(1),
});
export type RenderProps = z.infer<typeof RenderProps>;
