// Timing — TTS 단계 산출물(timing.json). 단어는 TTS 가 실제로 읽은 say 기준이며, 자막(show) 매핑은 render 에서 합니다.
import { z } from "zod";

export const TimedWord = z.object({
  text: z.string().min(1), // say 의 단어
  // 오디오 시작 기준 ms
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  segment: z.number().int().nonnegative(), // 대본 전체 구간 순번 (장면 순서 → narration 순서)
});
export type TimedWord = z.infer<typeof TimedWord>;

export const Timing = z.object({
  version: z.literal(1),
  provider: z.string().min(1),
  voice: z.string().min(1),
  rate: z.string().min(1), // SSML prosody rate ("+20%")
  durationMs: z.number().int().positive(),
  words: z.array(TimedWord).min(1),
});
export type Timing = z.infer<typeof Timing>;
