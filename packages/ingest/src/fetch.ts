// 술몽 글 본문 HTML 받기. 한 번 받은 글은 posts/<글번호>/raw.html 캐시에서 읽습니다.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const MIN_INTERVAL_MS = 2000;
let lastRequestAt = 0;

/** 글번호 또는 블로그 URL → 글번호 */
export function toPostId(input: string): string {
  const id = input.match(/(?:^|\/)(\d{9,})(?:[/?#]|$)/)?.[1];
  if (!id) throw new Error(`글번호를 찾지 못했습니다: ${input}`);
  return id;
}

export async function fetchPostHtml(postId: string, postsDir: string): Promise<string> {
  const cachePath = join(postsDir, postId, "raw.html");
  if (existsSync(cachePath)) return readFile(cachePath, "utf8");

  // 네이버에 요청 간격을 둡니다 (CLAUDE.md 원칙 8)
  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();

  const url = `https://m.blog.naver.com/soolmong/${postId}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`${url} 응답 ${res.status}`);
  const html = await res.text();
  if (!html.includes("se-main-container")) throw new Error(`${url} 본문(se-main-container)이 없습니다`);

  await mkdir(join(postsDir, postId), { recursive: true });
  await writeFile(cachePath, html);
  return html;
}
