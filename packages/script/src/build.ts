// ScriptDraft + PostData + 이미지 슬롯 → ClipScript. 사실 필드(제품명·데이터시트 값·CTA·수익 분기)는 여기서 원문으로 채웁니다.
import { ClipScript, type ImageSlot, type PostData, type Segment } from "@soolmong/schema";
import type { DraftSegment, ListDraft, ScriptDraft } from "./draft.ts";

export type Intent = "store_pick" | "review";

// 전통주이면서 쇼핑커넥트 링크가 있을 때만 store_pick (context-notes "수익 분기 규칙")
export const intentOf = (post: PostData): Intent =>
  post.category === "traditional" && post.shoppingLinks.length > 0 ? "store_pick" : "review";

export const CTA: Record<Intent, string> = {
  store_pick: "구매 링크는 상품 태그에서 확인하세요.",
  review: "자세한 건 블로그에서 확인하세요.",
};
// 상품 태그가 없는 SNS(쇼츠·릴스·틱톡)용. 설명란 링크를 누를 수 없어 프로필 링크로 안내합니다 (context-notes 다중 플랫폼)
export const CTA_SNS = "자세한 건 프로필 링크에서 확인하세요.";

// SNS(쇼츠·릴스·틱톡) 버전. 대본은 그대로 두고 CTA 를 프로필 링크로, 상품 태그 클립은 수익 분기를 블로그형으로, 판매처 이미지를 SNS 용 슬롯으로 바꿉니다
export function toSnsVariant(script: ClipScript, snsSlots: { hook: ImageSlot; product: ImageSlot }): ClipScript {
  // 바꿔 넣을 이미지가 이미 다른 장면에 쓰였으면 같은 사진이 연달아 나오지 않게 텍스트 카드로 둡니다
  const used = script.scenes.flatMap((s) => (s.kind === "hook" ? [s.bg.ref] : s.kind === "product" ? [s.image.ref] : []));
  const swap = (slot: ImageSlot, alt: ImageSlot): ImageSlot =>
    slot.source !== "shopping" ? slot : alt.ref && used.includes(alt.ref) ? { source: "text_card", motion: "static" } : alt;
  return ClipScript.parse({
    ...script,
    intent: script.intent === "store_pick" ? "review" : script.intent,
    monetization: { mode: "blog_link", blogUrl: script.source.url },
    scenes: script.scenes.map((s) => {
      if (s.kind === "hook") return { ...s, bg: swap(s.bg, snsSlots.hook) };
      if (s.kind === "product") return { ...s, image: swap(s.image, snsSlots.product) };
      if (s.kind === "cta") return { ...s, variant: "profile", narration: [{ say: CTA_SNS }] };
      return s;
    }),
  });
}

// 자막은 문장부호에서 화면을 나누므로(render Captions), 끝에 부호가 없으면 붙입니다. 장면 안은 쉼표, 장면 끝은 마침표
const punct = (t: string, end: string) => (/[,.?!]$/.test(t.trim()) ? t.trim() : t.trim() + end);
const seg = (d: DraftSegment, last: boolean, cue?: string): Segment => {
  const say = punct(d.say, last ? "." : ",");
  const show = punct(d.show, last ? "." : ",");
  return { say, ...(show !== say ? { show } : {}), ...(cue ? { cue } : {}) };
};
const toComma = (t: string) => t.trim().replace(/[.!?]$/, ",");
const segs = (ds: DraftSegment[], cue?: (i: number) => string) => ds.map((d, i) => seg(d, i === ds.length - 1, cue?.(i)));

export function buildClipScript(post: PostData, draft: ScriptDraft, slots: { hook: ImageSlot; product: ImageSlot }): ClipScript {
  const product = post.products[0]!;
  const ds = product.datasheet;
  if (!ds || ds.kind !== "gauge") throw new Error("게이지형 데이터시트가 없는 글은 아직 대본을 만들지 않습니다");
  const intent = intentOf(post);
  const blogUrl = `https://blog.naver.com/soolmong/${post.postId}`;
  return ClipScript.parse({
    version: 1,
    source: { postId: post.postId, url: blogUrl, category: post.category },
    intent,
    template: "card-v1",
    monetization: intent === "store_pick" ? { mode: "shopping_tag", productTagHint: product.name } : { mode: "blog_link", blogUrl },
    // 장면 순서: 훅 → 제품 → 한줄평 → 데이터시트 → CTA (스킬 3.1)
    scenes: [
      { id: "s1", kind: "hook", headline: draft.hook.headline, bg: slots.hook, narration: segs(draft.hook.narration) },
      {
        id: "s2", kind: "product", nickname: draft.product.nickname, name: product.name, positioning: draft.product.positioning,
        image: slots.product, narration: segs(draft.product.narration),
      },
      {
        id: "s3", kind: "verdict", label: product.verdict ? "술몽's 한줄평" : "술몽의 꿀팁", text: draft.verdict.text,
        narration: segs(draft.verdict.narration),
      },
      {
        id: "s4", kind: "datasheet",
        items: ds.items.map((i) => ({ label: i.label, value: i.value })),
        // 항목 사이는 쉼표로 잇습니다. 마침표면 TTS 가 문장 끝으로 보고 0.8~0.9초 쉬어 늘어집니다 (2026-10-11 실측)
        narration: segs(draft.datasheet.map((d, i, all) => (i < all.length - 1 ? { say: toComma(d.say), show: toComma(d.show) } : d)), (i) => `gauge:${i}`),
      },
      { id: "s5", kind: "cta", variant: intent === "store_pick" ? "shopping" : "blog", narration: [{ say: CTA[intent] }] },
    ],
    meta: { title: draft.meta.title, description: draft.meta.description, tags: draft.meta.tags },
  });
}

// 게이지형 데이터시트가 있는 제품 2~3개 글 → list 클립. 장면: 훅 → 제품 카드 N개 → 술몽의 선택 → CTA (context-notes 2026-10-16)
export function buildListScript(post: PostData, draft: ListDraft, slots: { hook: ImageSlot; picks: ImageSlot[] }): ClipScript {
  const n = post.products.length;
  if (n < 2 || n > 3) throw new Error(`list 클립은 제품 2~3개 글만 만듭니다. 지금 ${n}개`);
  const items = post.products.map((p) => {
    const ds = p.datasheet;
    if (!ds || ds.kind !== "gauge" || ds.items.some((i) => i.value === undefined)) throw new Error(`${p.name}: 게이지형 데이터시트가 없어 list 클립을 만들지 않습니다`);
    return ds.items.map((i) => ({ label: i.label, value: i.value! }));
  });
  const blogUrl = `https://blog.naver.com/soolmong/${post.postId}`;
  return ClipScript.parse({
    version: 1,
    source: { postId: post.postId, url: blogUrl, category: post.category },
    intent: "list",
    template: "card-v1",
    monetization: { mode: "blog_link", blogUrl },
    scenes: [
      { id: "s1", kind: "hook", headline: draft.hook.headline, bg: slots.hook, narration: segs(draft.hook.narration) },
      ...post.products.map((p, i) => ({
        id: `s${i + 2}`, kind: "pick", rank: i + 1, nickname: draft.picks[i]!.nickname, name: p.name, items: items[i],
        image: slots.picks[i] ?? { source: "text_card", motion: "static" }, narration: segs(draft.picks[i]!.narration),
      })),
      { id: `s${n + 2}`, kind: "verdict", label: "술몽의 선택", text: draft.choice.text, narration: segs(draft.choice.narration) },
      { id: `s${n + 3}`, kind: "cta", variant: "blog", narration: [{ say: CTA.review }] },
    ],
    meta: { title: draft.meta.title, description: draft.meta.description, tags: draft.meta.tags },
  });
}
