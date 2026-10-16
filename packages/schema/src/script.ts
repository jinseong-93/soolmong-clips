// ClipScript — LLM 이 만드는 대본(script.json). 타이밍은 없고, 검증 전까지 신뢰하지 않습니다.
import { z } from "zod";
import { Category } from "./post.ts";

export const Segment = z.object({
  say: z.string().min(1), // TTS 가 읽을 문장 ("칠백 미리", "커클랜드")
  show: z.string().min(1).optional(), // 자막 표기가 다를 때 ("700ml", "Kirkland")
  cue: z.string().min(1).optional(), // 이 구간 시작 시 애니메이션 트리거 ("gauge:0")
});
export type Segment = z.infer<typeof Segment>;

export const ImageSlot = z
  .object({
    source: z.enum(["shopping", "photo", "mood", "text_card"]),
    // library/ 하위 상대 경로만 허용합니다. blocked.json 검사는 assets 에서 합니다.
    ref: z
      .string()
      .regex(/^library\//, "library/ 하위 경로만 허용합니다")
      .refine((p) => !p.split("/").includes(".."), "경로에 .. 을 쓸 수 없습니다")
      .optional(),
    motion: z.enum(["zoom-in", "zoom-out", "pan-left", "pan-right", "static"]),
  })
  .refine((s) => (s.source === "text_card") === (s.ref === undefined), {
    message: "text_card 는 ref 가 없고, 나머지는 ref 가 있어야 합니다",
  });
export type ImageSlot = z.infer<typeof ImageSlot>;

const narration = z.array(Segment).min(1);

export const Scene = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), kind: z.literal("hook"), narration, headline: z.string().min(1), bg: ImageSlot }),
  z.object({
    id: z.string(),
    kind: z.literal("product"),
    narration,
    nickname: z.string().min(1),
    name: z.string().min(1),
    positioning: z.string().min(1),
    image: ImageSlot,
  }),
  z.object({
    id: z.string(),
    kind: z.literal("datasheet"),
    narration,
    // 값은 post.json 과 대조 검증합니다 (script 패키지)
    items: z
      .array(
        z.object({
          label: z.string().min(1),
          value: z.number().min(0).max(5).multipleOf(0.5).optional(),
          text: z.string().min(1).optional(),
        }),
      )
      .min(1),
  }),
  z.object({
    id: z.string(),
    kind: z.literal("verdict"),
    narration,
    // 술몽의 선택 = list 클립의 결론 ("깔끔하면 ①, 달콤하면 ②")
    label: z.enum(["술몽's 한줄평", "술몽의 꿀팁", "술몽의 선택"]),
    text: z.string().min(1),
  }),
  // list 클립의 제품 카드. 제품 소개·데이터시트를 한 장면에 담습니다. 이름·게이지 값은 원문으로 코드가 채웁니다
  z.object({
    id: z.string(),
    kind: z.literal("pick"),
    narration,
    rank: z.number().int().min(1).max(3),
    nickname: z.string().min(1),
    name: z.string().min(1),
    items: z.array(z.object({ label: z.string().min(1), value: z.number().min(0).max(5).multipleOf(0.5) })).min(1),
    image: ImageSlot,
  }),
  // profile = 상품 태그 클립의 SNS 버전 (쇼츠·릴스·틱톡, 프로필 링크로 안내)
  z.object({ id: z.string(), kind: z.literal("cta"), narration, variant: z.enum(["blog", "shopping", "profile"]) }),
]);
export type Scene = z.infer<typeof Scene>;

export const Monetization = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("blog_link"), blogUrl: z.url() }),
  z.object({ mode: z.literal("shopping_tag"), productTagHint: z.string().min(1) }),
]);
export type Monetization = z.infer<typeof Monetization>;

export const ClipScript = z
  .object({
    version: z.literal(1),
    source: z.object({ postId: z.string().regex(/^\d+$/), url: z.url(), category: Category }),
    // list = 제품 2~3개를 한 편에 (2026-10-16). compare 는 쓰지 않고 list 로 처리합니다
    intent: z.enum(["store_pick", "review", "compare", "list"]),
    template: z.literal("card-v1"),
    monetization: Monetization,
    scenes: z.array(Scene).min(4).max(6),
    meta: z.object({ title: z.string().min(1), description: z.string().min(1), tags: z.array(z.string().min(1)) }),
  })
  .superRefine((s, ctx) => {
    // 상품 태그는 전통주 store_pick 에만 답니다 (context-notes "수익 분기 규칙")
    const shopping = s.monetization.mode === "shopping_tag";
    if (shopping !== (s.intent === "store_pick") || (shopping && s.source.category !== "traditional")) {
      ctx.addIssue({ code: "custom", message: "shopping_tag 는 전통주 store_pick 에만 쓸 수 있습니다", path: ["monetization"] });
    }
    for (const [i, scene] of s.scenes.entries()) {
      if (scene.kind === "cta" && (scene.variant === "shopping") !== shopping) {
        ctx.addIssue({ code: "custom", message: "CTA variant 가 monetization 과 맞지 않습니다", path: ["scenes", i, "variant"] });
      }
    }
  });
export type ClipScript = z.infer<typeof ClipScript>;
