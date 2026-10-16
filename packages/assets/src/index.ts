// 이미지 슬롯 선택. library/index.json 의 status ok 이미지만, blocked.json 에 없는 것만 고릅니다.
import type { BlockedList, Category, ImageSlot, LibraryImage, LibraryIndex } from "@soolmong/schema";

// recentRefs: 다른 글의 최근 클립에서 쓴 이미지 (CLAUDE.md "무드컷은 최근 사용분을 재선택하지 않음")
export type SlotInput = { postId: string; category: Category; storePick: boolean; recentRefs?: string[] };
export type Slots = { hook: ImageSlot; product: ImageSlot };

const TEXT_CARD: ImageSlot = { source: "text_card", motion: "static" };

// 스킬 4.2 우선순위. 같은 글: 실물 사진 → 판매처(store_pick 만) → 무드컷, 그다음 같은 카테고리 공용 무드컷
function candidates(input: SlotInput, index: LibraryIndex, blocked: BlockedList): LibraryImage[] {
  const banned = new Set(blocked.images.map((b) => b.sha256));
  const usable = index.images.filter((i) => i.status === "ok" && !banned.has(i.sha256));
  const own = (kind: LibraryImage["kind"]) => usable.filter((i) => i.postId === input.postId && i.kind === kind);
  return [
    ...own("photo"),
    ...(input.storePick ? own("shopping") : []),
    ...own("mood"),
    ...usable.filter((i) => i.kind === "mood" && i.postId !== input.postId && i.category === input.category && !input.recentRefs?.includes(i.file)),
  ];
}

function toSlot(img: LibraryImage | undefined, role: "hook" | "product"): ImageSlot {
  if (!img) return TEXT_CARD;
  // 무드컷은 워터마크 모서리 기준 줌만 씁니다 (템플릿이 처리). 실물·판매처 제품컷은 패닝
  const motion = role === "hook" ? "zoom-in" : img.kind === "mood" ? "zoom-out" : "pan-left";
  return { source: img.kind, ref: img.file, motion };
}

export function selectSlots(input: SlotInput, index: LibraryIndex, blocked: BlockedList): Slots {
  const list = candidates(input, index, blocked);
  const product = list[0];
  const hook = list.find((i) => i !== product);
  return { product: toSlot(product, "product"), hook: toSlot(hook, "hook") };
}

// list 클립(제품 2~3개). 훅은 단독과 같은 우선순위에서 실물 사진을 뺀 첫 이미지, 제품 카드는 그 글에서 그 제품으로 등록한 실물 사진만 씁니다.
// 다제품 글의 무드컷은 어느 제품 장면인지 알 수 없어 제품 카드에 쓰지 않습니다 (context-notes 2026-10-16)
export function selectListSlots(input: SlotInput, products: string[], index: LibraryIndex, blocked: BlockedList): { hook: ImageSlot; picks: ImageSlot[] } {
  const list = candidates({ ...input, storePick: false }, index, blocked);
  const picks = products.map((name) => toSlot(list.find((i) => i.kind === "photo" && i.product === name), "product"));
  return { hook: toSlot(list.find((i) => i.kind !== "photo"), "hook"), picks };
}
