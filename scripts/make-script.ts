// 6단계 확인용. fixture 글 → post.json → 이미지 슬롯 → Claude 대본 → jobs/<글번호>/script.json (+ script-attempts.json)
// 사용법: node --env-file=.env scripts/make-script.ts [글번호...]  (생략하면 다제품 글을 뺀 fixture 전부)
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BlockedList, LibraryIndex } from "../packages/schema/src/index.ts";
import { parsePost } from "../packages/ingest/src/index.ts";
import { selectSlots } from "../packages/assets/src/index.ts";
import { generateScript, intentOf } from "../packages/script/src/index.ts";

const ROOT = join(import.meta.dirname, "..");
const fixtures = JSON.parse(await readFile(join(ROOT, "fixtures/index.json"), "utf8")).posts as { postId: string; products: number }[];
const ids = process.argv.slice(2).length > 0 ? process.argv.slice(2) : fixtures.filter((f) => f.products === 1).map((f) => f.postId);

const index = LibraryIndex.parse(JSON.parse(await readFile(join(ROOT, "library/index.json"), "utf8")));
const blocked = BlockedList.parse(JSON.parse(await readFile(join(ROOT, "library/blocked.json"), "utf8")));
const hooksFile = join(ROOT, "library/hooks.jsonl");
// 과거 훅 + 이번 실행에서 만든 훅 (서로 겹치지 않게)
const hooks: string[] = existsSync(hooksFile)
  ? (await readFile(hooksFile, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l).hook as string)
  : [];

let failed = 0;
for (const postId of ids) {
  const post = parsePost(await readFile(join(ROOT, "fixtures", `${postId}.html`), "utf8"));
  const slots = selectSlots({ postId, category: post.category, storePick: intentOf(post) === "store_pick" }, index, blocked);
  const out = join(ROOT, "jobs", postId);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "post.json"), JSON.stringify(post, null, 2) + "\n");
  try {
    const { script, attempts } = await generateScript(post, slots, hooks.slice(-20));
    await writeFile(join(out, "script.json"), JSON.stringify(script, null, 2) + "\n");
    await writeFile(join(out, "script-attempts.json"), JSON.stringify(attempts, null, 2) + "\n");
    const hook = script.scenes[0]!.narration.map((s) => s.say).join(" ");
    hooks.push(hook);
    console.log(`✅ ${postId} ${post.products[0]!.name} — 시도 ${attempts.length}회. 훅: ${hook}`);
  } catch (e) {
    failed++;
    const attempts = (e as { attempts?: unknown }).attempts;
    if (attempts) await writeFile(join(out, "script-attempts.json"), JSON.stringify(attempts, null, 2) + "\n");
    console.log(`❌ ${postId} ${post.products[0]!.name} — ${(e as Error).message}`);
  }
}
if (failed) process.exit(1);
