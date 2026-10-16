// 업로드용 사본 — jobs/<글번호>/ 의 영상·upload.md 를 jobs/_업로드/<제품명>/ 에 사람이 알아볼 이름으로 복사합니다.
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { PostData } from "@soolmong/schema";

export const EXPORT_DIR = "_업로드";

// 업로드용 이름. 단독은 제품명, list 는 2개면 "A vs B", 3개면 "A·B·C" (context-notes 2026-10-16)
export const clipName = (post: Pick<PostData, "products">) =>
  post.products.length === 2 ? post.products.map((p) => p.name).join(" vs ") : post.products.map((p) => p.name).join("·");

// 파일 이름에 쓸 수 없는 문자(/ \ : * ? " < > |)는 빼고 공백을 정리합니다
export const safeName = (s: string) => s.replace(/[/\\:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();

// jobs/<글번호>/ 기준 원본 경로 → jobs/_업로드/<제품명>/ 기준 사본 이름
export function exportFiles(productName: string): { from: string; to: string }[] {
  const name = safeName(productName);
  return [
    { from: "out.mp4", to: `${name}/${name}_네이버클립.mp4` },
    { from: "sns/out.mp4", to: `${name}/${name}_유튜브·인스타·틱톡.mp4` },
    { from: "upload.md", to: `${name}/${name}_업로드정보.md` },
  ];
}

export async function exportForUpload(jobsDir: string, postId: string, productName: string): Promise<string> {
  const files = exportFiles(productName);
  await mkdir(join(jobsDir, EXPORT_DIR, safeName(productName)), { recursive: true });
  for (const f of files) await copyFile(join(jobsDir, postId, f.from), join(jobsDir, EXPORT_DIR, f.to));
  return join(jobsDir, EXPORT_DIR, safeName(productName));
}
