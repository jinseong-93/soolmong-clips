// upload.md 만들기. 대가성 문구·블로그 주소·이미지 출처는 LLM 이 아니라 여기서 넣습니다 (스킬 5장).
import type { ClipScript, ImageSlot, PostData } from "@soolmong/schema";
import { clipName } from "./export.ts";

// 블로그 원고 지침의 대가성 문구에서 "포스팅" 만 "영상" 으로 바꿨습니다. 클립 제휴 표시 방식이 정해지면 고칩니다 (CLAUDE.md 미정 항목)
export const DISCLOSURE = "이 영상은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.";

const CREDIT: Record<Exclude<ImageSlot["source"], "text_card">, string> = {
  photo: "직접 촬영",
  mood: "AI 생성 이미지(분위기 컷)",
  shopping: "제품 이미지: 마깨주 마켓 제공", // 전통주 쇼핑커넥트 판매처는 모두 마깨주 마켓이고 사용 허락을 받았습니다 (context-notes 2026-10-12)
};

export function imageCredits(script: ClipScript): string[] {
  const sources = new Set<ImageSlot["source"]>();
  for (const s of script.scenes) {
    if (s.kind === "hook") sources.add(s.bg.source);
    if (s.kind === "product" || s.kind === "pick") sources.add(s.image.source);
  }
  return (["photo", "mood", "shopping"] as const).filter((k) => sources.has(k)).map((k) => CREDIT[k]);
}

const hashtags = (tags: string[]) => tags.map((t) => `#${t}`).join(" ");
const SNS_CTA_LINE = "자세한 리뷰는 프로필 링크에서 확인하세요.";
// 틱톡은 팔로워 1,000명 전까지 프로필 링크를 걸 수 없어 검색으로 안내합니다 (context-notes 2026-10-12)
const TIKTOK_CTA_LINE = "자세한 리뷰는 네이버에서 '술몽 블로그'를 검색하세요.";

// sns: SNS 버전(jobs/<글번호>/sns/out.mp4, CTA 프로필 링크). 없으면 네이버용 영상을 모든 플랫폼에 올립니다
export function buildUploadMd(post: PostData, script: ClipScript, sns?: ClipScript): string {
  const { title, description, tags } = script.meta;
  const credit = (s: ClipScript) => (imageCredits(s).length ? [`이미지 출처: ${imageCredits(s).join(" / ")}`] : []);
  const snsScript = sns ?? script;
  const snsFile = sns ? "sns/out.mp4" : "out.mp4";

  const naver = [
    "## 네이버 클립",
    "- 영상: `out.mp4`",
    "",
    "### 제목",
    title,
    "",
    "### 설명",
    ...(script.monetization.mode === "shopping_tag" ? [DISCLOSURE] : []),
    description,
    script.source.url,
    ...credit(script),
    "",
    "### 태그",
    hashtags(tags),
    "",
    ...(script.monetization.mode === "shopping_tag"
      ? ["### 상품 태그 (수동 연결)", `- 상품: ${script.monetization.productTagHint}`, ...post.shoppingLinks.map((l) => `- 쇼핑커넥트 링크: ${l.url}`)]
      : ["### 상품 태그", "- 달지 않습니다 (위스키·와인·링크 없는 전통주는 블로그 유입)"]),
  ];
  // SNS 에는 제휴 링크가 없으므로 대가성 문구를 넣지 않습니다
  // 쇼츠 설명란 링크는 누를 수 없어 프로필(채널) 링크로 안내합니다. 태그 칸은 # 없이 쉼표로 구분합니다
  const youtube = [
    "## 유튜브 쇼츠",
    `- 영상: \`${snsFile}\``,
    "",
    "### 제목",
    title.slice(0, 100),
    "",
    "### 설명",
    description,
    SNS_CTA_LINE,
    ...credit(snsScript),
    "",
    hashtags(["Shorts", ...tags]),
    "",
    "### 태그",
    tags.join(", "),
  ];
  const caption = (cta: string) => [title, description, cta, ...credit(snsScript), "", hashtags(tags)];
  const instagram = ["## 인스타그램 릴스", `- 영상: \`${snsFile}\``, "", "### 캡션", ...caption(SNS_CTA_LINE)];
  const tiktok = ["## 틱톡", `- 영상: \`${snsFile}\``, "", "### 캡션", ...caption(TIKTOK_CTA_LINE)];

  return [
    `# ${clipName(post)} — 업로드 메타`,
    "",
    "> 쇼츠·릴스·틱톡은 플랫폼마다 주류 콘텐츠 정책(연령 제한 등)이 다릅니다. 업로드 화면에서 확인하세요.",
    "",
    ...naver, "", ...youtube, "", ...instagram, "", ...tiktok,
  ].join("\n") + "\n";
}
