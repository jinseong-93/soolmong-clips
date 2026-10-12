// 사용자가 관리하는 post-list md(글 표) → posts/index.json. 대시보드(clip ui)가 이 목록을 읽습니다.
// 사용법: node scripts/import-post-list.ts <post-list.md>
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parsePostList } from "../packages/cli/src/ui/data.ts";

const ROOT = join(import.meta.dirname, "..");
const src = process.argv[2];
if (!src) throw new Error("사용법: node scripts/import-post-list.ts <post-list.md>");

const posts = parsePostList(await readFile(src, "utf8"));
if (posts.length === 0) throw new Error(`${src} 에서 글 표 줄을 찾지 못했습니다`);
await mkdir(join(ROOT, "posts"), { recursive: true });
await writeFile(join(ROOT, "posts/index.json"), JSON.stringify({ importedFrom: src, posts }, null, 2) + "\n");
console.log(`posts/index.json: ${posts.length}개 (💰 ${posts.filter((p) => p.shoppingConnect).length}개)`);
