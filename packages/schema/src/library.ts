// 이미지 라이브러리 목록(library/index.json)과 금지 목록(library/blocked.json). 영상 이미지는 여기 있는 것만 씁니다.
import { z } from "zod";
import { Category } from "./post.ts";

const Sha256 = z.string().regex(/^[0-9a-f]{64}$/);

export const LibraryImage = z.object({
  file: z.string().regex(/^library\/(photos|mood|shopping)\//), // ImageSlot.ref 로 그대로 씁니다
  // photo = 직접 촬영 실물, mood = 라벨 없는 AI 무드컷, shopping = 쇼핑커넥트 판매처 이미지
  kind: z.enum(["photo", "mood", "shopping"]),
  postId: z.string().regex(/^\d+$/), // 처음 실린 글
  category: Category,
  product: z.string().min(1).optional(), // photo·shopping 에 찍힌 제품
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  tags: z.array(z.string().min(1)), // 피사체·색감
  // review = 사람이 아직 확정하지 않음. 영상에는 ok 만 씁니다
  status: z.enum(["ok", "review"]),
  note: z.string().min(1).optional(),
  origin: z.url(),
  sha256: Sha256,
});
export type LibraryImage = z.infer<typeof LibraryImage>;

export const LibraryIndex = z.object({ version: z.literal(1), images: z.array(LibraryImage) });
export type LibraryIndex = z.infer<typeof LibraryIndex>;

export const BlockedImage = z.object({
  sha256: Sha256,
  origin: z.url(),
  postId: z.string().regex(/^\d+$/),
  reason: z.string().min(1), // 예: "실존 라벨(코네마라)을 AI 로 재현"
});

export const BlockedList = z.object({ version: z.literal(1), images: z.array(BlockedImage) });
export type BlockedList = z.infer<typeof BlockedList>;
