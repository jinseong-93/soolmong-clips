// 사진 분류 제안 — 받은 블로그 사진의 썸네일을 Claude 가 보고 장마다 종류를 제안합니다. 등록은 사람이 확인한 뒤에만 합니다 (context-notes 2026-10-19).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { USER_AGENT } from "@soolmong/ingest";
import { MODEL } from "@soolmong/script";
import { z } from "zod";
import type { InboxManifest } from "./photos.ts";

const KIND = z.enum(["photo", "mood", "shopping", "block", "skip"]);
const Output = z.object({
  suggestions: z.array(
    z.object({
      file: z.string(),
      kind: KIND,
      product: z.string().describe("photo·shopping 일 때 찍힌 제품명. 주어진 제품명 목록의 표기 그대로. 아니면 빈 문자열"),
      reason: z.string().describe("판단 근거 한 문장"),
    }),
  ),
});
export type Suggestion = z.infer<typeof Output>["suggestions"][number];

// 스킬 4장 이미지 규칙을 분류 기준으로 옮겼습니다
const SYSTEM = `당신은 술몽 블로그 사진을 숏폼 영상에 써도 되는지 분류합니다. 사진마다 하나를 고르세요.
- photo: 사람이 직접 찍은 실물 사진(실제 병·포장이 찍힌 실사). AI 생성 이미지가 아닙니다.
- mood: AI 로 만든 분위기 사진. 잔·얼음·음식·공간 등이고, 실존 제품의 라벨·로고·브랜드명을 알아볼 수 없습니다. 오른쪽 아래 ✦ 워터마크가 자주 있습니다.
- block: 실존 제품의 라벨·로고·브랜드명을 AI 로 그린 이미지(병에 실제 브랜드 라벨이 그려진 AI 이미지). 영상에 절대 쓰면 안 됩니다.
- shopping: 파일 이름이 shop- 으로 시작하는 판매처 상품 이미지. 전통주 글에서만 고릅니다.
- skip: 다른 사이트·사람의 이미지로 보이는 것, 마시는 장면 연출, 사람 얼굴이 중심인 것, 글자 위주 이미지, 판단이 애매한 것.
실사인지 AI 인지, 라벨이 실존 브랜드를 재현했는지가 가장 중요합니다. 애매하면 skip 을 고르세요.`;

// 원본은 장당 최대 16MB 라 네이버 썸네일로 보냅니다 (판매처 사진 호스트는 w966 대신 w640)
export const thumbUrl = (origin: string) => `${origin}?type=${origin.includes("shop-phinf") ? "w640" : "w966"}`;

const MEDIA = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

// 파일 종류·카테고리·제품명 목록에 맞지 않는 제안은 건너뛰기로 바꿉니다
export function normalizeSuggestions(raw: Suggestion[], m: InboxManifest, products: string[]): Suggestion[] {
  return m.images.flatMap((img) => {
    const s = raw.find((r) => r.file === img.file);
    if (!s) return [];
    const shop = img.file.startsWith("shop-");
    const allowed = shop ? (m.category === "traditional" ? ["shopping", "block", "skip"] : ["block", "skip"]) : ["photo", "mood", "block", "skip"];
    const kind = allowed.includes(s.kind) ? s.kind : "skip";
    const product = (kind === "photo" || kind === "shopping") && products.includes(s.product) ? s.product : "";
    return [{ file: img.file, kind, product, reason: s.reason }];
  });
}

export async function suggestPhotos(m: InboxManifest, products: string[], files: string[], client = new Anthropic()): Promise<Suggestion[]> {
  const images: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const img of m.images.filter((i) => files.includes(i.file))) {
    const res = await fetch(thumbUrl(img.origin), { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) throw new Error(`${img.file} 썸네일 응답 ${res.status}`);
    const type = (res.headers.get("content-type") ?? "").split(";")[0] as (typeof MEDIA)[number];
    if (!MEDIA.includes(type)) throw new Error(`${img.file}: 이미지 형식 ${type} 은 보낼 수 없습니다`);
    images.push(
      { type: "text", text: `파일 ${img.file} · 블로그 캡션: ${img.caption ?? "없음"}` },
      { type: "image", source: { type: "base64", media_type: type, data: Buffer.from(await res.arrayBuffer()).toString("base64") } },
    );
    await new Promise((r) => setTimeout(r, 300)); // 네이버 요청 간격
  }
  if (images.length === 0) return [];
  const intro = `글 제목: ${m.title}\n카테고리: ${m.category ?? "알 수 없음"} (${m.category === "traditional" ? "전통주" : "전통주 아님, shopping 금지"})\n제품명 목록: ${products.join(", ") || "없음"}\n아래 사진 ${files.length}장을 분류하세요.`;
  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(Output) },
    system: SYSTEM,
    messages: [{ role: "user", content: [{ type: "text", text: intro }, ...images] }],
  });
  if (!res.parsed_output) throw new Error(`사진 분류 출력이 스키마와 맞지 않습니다 (stop_reason: ${res.stop_reason})`);
  return normalizeSuggestions(res.parsed_output.suggestions, m, products);
}

// _inbox/<글번호>/review.json. 건너뛴 사진은 기록이 없으므로 reviewed 로 확인 완료를 남깁니다
export type Review = { reviewed: boolean; suggestions: Suggestion[]; error?: string };
