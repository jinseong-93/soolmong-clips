// upload.md 만들기. 대가성 문구·블로그 주소·이미지 출처는 LLM 이 아니라 여기서 넣습니다 (스킬 5장).
import type { ClipScript, ImageSlot, PostData } from "@soolmong/schema";

// 블로그 원고 지침의 대가성 문구에서 "포스팅" 만 "영상" 으로 바꿨습니다. 클립 제휴 표시 방식이 정해지면 고칩니다 (CLAUDE.md 미정 항목)
export const DISCLOSURE = "이 영상은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.";

const CREDIT: Record<Exclude<ImageSlot["source"], "text_card">, string> = {
  photo: "직접 촬영",
  mood: "AI 생성 이미지(분위기 컷)",
  shopping: "제품 이미지: 판매처 제공",
};

export function imageCredits(script: ClipScript): string[] {
  const sources = new Set<ImageSlot["source"]>();
  for (const s of script.scenes) {
    if (s.kind === "hook") sources.add(s.bg.source);
    if (s.kind === "product") sources.add(s.image.source);
  }
  return (["photo", "mood", "shopping"] as const).filter((k) => sources.has(k)).map((k) => CREDIT[k]);
}

export function buildUploadMd(post: PostData, script: ClipScript): string {
  const shopping = script.monetization.mode === "shopping_tag";
  const credits = imageCredits(script);
  const description = [
    ...(shopping ? [DISCLOSURE] : []),
    script.meta.description,
    script.source.url,
    ...(credits.length ? [`이미지 출처: ${credits.join(" / ")}`] : []),
  ];
  const lines = [
    `# ${post.products[0]!.name} — 업로드 메타`,
    "",
    "## 제목",
    script.meta.title,
    "",
    "## 설명",
    ...description,
    "",
    "## 태그",
    script.meta.tags.map((t) => `#${t}`).join(" "),
  ];
  if (script.monetization.mode === "shopping_tag") {
    lines.push("", "## 상품 태그 (수동 연결)", `- 상품: ${script.monetization.productTagHint}`, ...post.shoppingLinks.map((l) => `- 쇼핑커넥트 링크: ${l.url}`));
  } else {
    lines.push("", "## 상품 태그", "- 달지 않습니다 (위스키·와인·링크 없는 전통주는 블로그 유입)");
  }
  return lines.join("\n") + "\n";
}
