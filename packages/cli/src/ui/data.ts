// 대시보드 데이터 — post-list md → 글 목록, upload.md → 플랫폼별 복사 항목. 파일을 읽지 않는 순수 함수만 둡니다.

export type PostEntry = { no: number; postId: string; title: string; date: string; views: number; shoppingConnect: boolean };

// post-list md 의 글 표 한 줄: | No. | 제목 | 등록일 | 조회수 | 💰 | URL |
const ROW = /^\|\s*(\d+)\s*\|(.+)\|\s*(\d{4}\.\d{2}\.\d{2})\s*\|\s*([\d,]+)\s*\|([^|]*)\|\s*https:\/\/blog\.naver\.com\/soolmong\/(\d+)\s*\|$/;

// 다른 표(유입 상위 글 등)는 열 모양이 달라 걸러집니다
export function parsePostList(md: string): PostEntry[] {
  const posts: PostEntry[] = [];
  for (const line of md.split("\n")) {
    const m = ROW.exec(line.trim());
    if (!m) continue;
    posts.push({
      no: Number(m[1]),
      postId: m[6]!,
      title: m[2]!.trim(),
      date: m[3]!.replaceAll(".", "-"),
      views: Number(m[4]!.replaceAll(",", "")),
      shoppingConnect: m[5]!.includes("💰"),
    });
  }
  return posts;
}

// 네이버 클립 PC 업로드 주소는 확인하지 못해 비워 둡니다 (context-notes 2026-10-12)
export const PLATFORMS = [
  { id: "naver", name: "네이버 클립", uploadUrl: null },
  { id: "youtube", name: "유튜브 쇼츠", uploadUrl: "https://www.youtube.com/upload" },
  { id: "instagram", name: "인스타그램 릴스", uploadUrl: "https://www.instagram.com/" },
  { id: "tiktok", name: "틱톡", uploadUrl: "https://www.tiktok.com/upload" },
] as const;
export type PlatformId = (typeof PLATFORMS)[number]["id"];
export const isPlatform = (s: string): s is PlatformId => PLATFORMS.some((p) => p.id === s);

export type UploadSection = { video: string; fields: { label: string; text: string }[] };

// upload.md 를 "## 플랫폼" 단위로 자르고, 각 섹션의 "### 항목" 을 복사할 칸으로 나눕니다
export function parseUploadMd(md: string): Partial<Record<PlatformId, UploadSection>> {
  const out: Partial<Record<PlatformId, UploadSection>> = {};
  for (const block of md.split(/^## /m).slice(1)) {
    const [heading, ...rest] = block.split("\n");
    const platform = PLATFORMS.find((p) => p.name === heading!.trim());
    if (!platform) continue;
    const body = rest.join("\n");
    const video = /^- 영상: `([^`]+)`/m.exec(body)?.[1] ?? "";
    const fields = body.split(/^### /m).slice(1).map((f) => {
      const [label, ...text] = f.split("\n");
      return { label: label!.trim(), text: text.join("\n").trim() };
    });
    out[platform.id] = { video, fields };
  }
  return out;
}

export type UploadRecord = { postId: string; platform: PlatformId; url: string; date: string };

// 같은 글·플랫폼 기록은 하나만 둡니다. url 이 비면 기록을 지웁니다
export function setUpload(records: UploadRecord[], next: UploadRecord): UploadRecord[] {
  const kept = records.filter((r) => !(r.postId === next.postId && r.platform === next.platform));
  return next.url ? [...kept, next] : kept;
}
