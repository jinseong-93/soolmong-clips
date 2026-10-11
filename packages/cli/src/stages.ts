// 파이프라인 단계와 산출물. 각 단계는 앞 단계 파일만 읽으므로 어느 단계부터든 다시 돌릴 수 있습니다.
import { existsSync } from "node:fs";
import { join } from "node:path";

export const STAGES = ["ingest", "script", "tts", "render", "upload"] as const;
export type Stage = (typeof STAGES)[number];

export const OUTPUTS: Record<Stage, string[]> = {
  ingest: ["post.json"],
  script: ["script.json"],
  tts: ["audio.wav", "timing.json", "sns/audio.wav"],
  render: ["props.json", "out.mp4", "sns/out.mp4"],
  upload: ["upload.md"],
};

// --from 이 있으면 그 단계부터, 없으면 산출물이 빠진 첫 단계부터. 모두 있으면 null(완료)
export function startStage(jobDir: string, from?: string): Stage | null {
  if (from !== undefined) {
    if (!(STAGES as readonly string[]).includes(from)) throw new Error(`--from 은 ${STAGES.join(" | ")} 중 하나입니다: ${from}`);
    return from as Stage;
  }
  return STAGES.find((s) => OUTPUTS[s].some((f) => !existsSync(join(jobDir, f)))) ?? null;
}
