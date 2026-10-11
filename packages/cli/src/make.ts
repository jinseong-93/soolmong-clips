// clip make — 글 하나를 ingest → script → tts → render → upload 순서로 jobs/<글번호>/ 에 만듭니다.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { selectSlots } from "@soolmong/assets";
import { fetchPostHtml, parsePost, toPostId } from "@soolmong/ingest";
import { buildRenderProps } from "@soolmong/render/props";
import { BlockedList, ClipScript, LibraryIndex, PostData, Timing } from "@soolmong/schema";
import { generateScript, intentOf } from "@soolmong/script";
import { synthesizeScript } from "@soolmong/tts";
import { buildUploadMd } from "./upload.ts";
import { STAGES, type Stage, startStage } from "./stages.ts";

const ROOT = join(import.meta.dirname, "../../..");
const RENDER_DIR = join(ROOT, "packages/render");
const LENGTH_MS = { min: 15_000, max: 30_000 }; // CLAUDE.md 영상 규칙
const RECENT = { hooks: 20, clips: 10 };

type Log = { postId: string; hook?: string; refs?: string[]; date: string };

const readJson = async (p: string) => JSON.parse(await readFile(p, "utf8"));
async function readLog(file: string): Promise<Log[]> {
  if (!existsSync(file)) return [];
  return (await readFile(file, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Log);
}
// 같은 글을 다시 만들 때 자기 기록과 비교하지 않도록 다른 글의 기록만 씁니다
const others = (log: Log[], postId: string, n: number) => log.filter((l) => l.postId !== postId).slice(-n);

export async function make(input: string, from?: string): Promise<void> {
  const postId = toPostId(input);
  const job = join(ROOT, "jobs", postId);
  const at = (f: string) => join(job, f);
  await mkdir(job, { recursive: true });

  const start = startStage(job, from);
  if (!start) {
    console.log(`${postId}: 이미 완료되었습니다 (jobs/${postId}/out.mp4). 다시 만들려면 --from=<단계>`);
    return;
  }
  const hooksFile = join(ROOT, "library/hooks.jsonl");
  const usageFile = join(ROOT, "library/usage.jsonl");

  const run: Record<Stage, () => Promise<void>> = {
    async ingest() {
      const post = parsePost(await fetchPostHtml(postId, join(ROOT, "posts")));
      await writeFile(at("post.json"), JSON.stringify(post, null, 2) + "\n");
      // MVP 범위: 단독 리뷰 글만 (CLAUDE.md). 다제품 글은 파싱까지만
      if (post.products.length !== 1) throw new Error(`제품이 ${post.products.length}개인 글입니다. MVP 는 단독 리뷰만 만듭니다 (post.json 만 저장)`);
    },
    async script() {
      const post = PostData.parse(await readJson(at("post.json")));
      const index = LibraryIndex.parse(await readJson(join(ROOT, "library/index.json")));
      const blocked = BlockedList.parse(await readJson(join(ROOT, "library/blocked.json")));
      const recentRefs = others(await readLog(usageFile), postId, RECENT.clips).flatMap((l) => l.refs ?? []);
      const slots = selectSlots({ postId, category: post.category, storePick: intentOf(post) === "store_pick", recentRefs }, index, blocked);
      const hooks = others(await readLog(hooksFile), postId, RECENT.hooks).flatMap((l) => (l.hook ? [l.hook] : []));
      try {
        const { script, attempts } = await generateScript(post, slots, hooks);
        await writeFile(at("script-attempts.json"), JSON.stringify(attempts, null, 2) + "\n");
        await writeFile(at("script.json"), JSON.stringify(script, null, 2) + "\n");
        console.log(`  대본: 시도 ${attempts.length}회, 이미지 ${slots.hook.source}/${slots.product.source}`);
      } catch (e) {
        const attempts = (e as { attempts?: unknown }).attempts;
        if (attempts) await writeFile(at("script-attempts.json"), JSON.stringify(attempts, null, 2) + "\n");
        throw e;
      }
    },
    async tts() {
      const script = ClipScript.parse(await readJson(at("script.json")));
      const { audio, timing } = await synthesizeScript(script);
      await writeFile(at("audio.wav"), audio);
      await writeFile(at("timing.json"), JSON.stringify(timing, null, 2) + "\n");
      const s = timing.durationMs / 1000;
      // 길이가 범위를 벗어나면 렌더하지 않고 멈춥니다 (원칙 6)
      if (timing.durationMs < LENGTH_MS.min || timing.durationMs > LENGTH_MS.max) {
        throw new Error(`오디오가 ${s.toFixed(1)}초입니다. 15~30초를 벗어나 렌더하지 않습니다. 대본을 줄이고 --from=script 로 다시 만드세요`);
      }
      console.log(`  음성: ${s.toFixed(1)}초`);
    },
    async render() {
      const script = ClipScript.parse(await readJson(at("script.json")));
      const timing = Timing.parse(await readJson(at("timing.json")));
      const props = buildRenderProps(script, timing, `jobs/${postId}/audio.wav`);
      await writeFile(at("props.json"), JSON.stringify(props, null, 2) + "\n");
      execFileSync("npx", ["remotion", "render", "src/index.ts", "card-v1", at("out.mp4"), `--props=${JSON.stringify({ postId })}`, "--log=error"], {
        cwd: RENDER_DIR,
        stdio: ["ignore", "inherit", "inherit"],
      });
    },
    async upload() {
      const post = PostData.parse(await readJson(at("post.json")));
      const script = ClipScript.parse(await readJson(at("script.json")));
      await writeFile(at("upload.md"), buildUploadMd(post, script));
      // 훅·이미지 사용 기록. 같은 글의 이전 기록은 지우고 새로 남깁니다
      const date = new Date().toISOString().slice(0, 10);
      const hook = script.scenes[0]!.narration.map((s) => s.say).join(" ");
      const refs = script.scenes.flatMap((s) => (s.kind === "hook" ? [s.bg.ref] : s.kind === "product" ? [s.image.ref] : [])).filter((r): r is string => !!r);
      await rewriteLog(hooksFile, postId, { postId, hook, date });
      await rewriteLog(usageFile, postId, { postId, refs, date });
    },
  };

  for (const stage of STAGES.slice(STAGES.indexOf(start))) {
    console.log(`${postId} ▶ ${stage}`);
    await run[stage]();
  }
  console.log(`${postId} ✅ jobs/${postId}/out.mp4, upload.md`);
}

async function rewriteLog(file: string, postId: string, entry: Log): Promise<void> {
  const kept = (await readLog(file)).filter((l) => l.postId !== postId);
  await writeFile(file, kept.map((l) => JSON.stringify(l) + "\n").join(""));
  await appendFile(file, JSON.stringify(entry) + "\n");
}
