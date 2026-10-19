// clip make — 글 하나를 ingest → script → tts → render → upload 순서로 jobs/<글번호>/ 에 만듭니다.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { selectListSlots, selectSlots } from "@soolmong/assets";
import { fetchPostHtml, parsePost, toPostId } from "@soolmong/ingest";
import { buildRenderProps } from "@soolmong/render/props";
import { BlockedList, ClipScript, LibraryIndex, PostData, Timing } from "@soolmong/schema";
import { generateListScript, generateScript, intentOf, toSnsVariant } from "@soolmong/script";
import { synthesizeScript } from "@soolmong/tts";
import { clipName, exportForUpload } from "./export.ts";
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
      // 단독 리뷰, 또는 제품 2~3개를 한 편에 담는 list (context-notes 2026-10-16). 4개 이상은 파싱까지만
      if (post.products.length > 3) throw new Error(`제품이 ${post.products.length}개인 글입니다. 3개까지만 만듭니다 (post.json 만 저장)`);
    },
    async script() {
      const post = PostData.parse(await readJson(at("post.json")));
      const index = LibraryIndex.parse(await readJson(join(ROOT, "library/index.json")));
      const blocked = BlockedList.parse(await readJson(join(ROOT, "library/blocked.json")));
      const recentRefs = others(await readLog(usageFile), postId, RECENT.clips).flatMap((l) => l.refs ?? []);
      const input = { postId, category: post.category, storePick: intentOf(post) === "store_pick", recentRefs };
      // 다른 글 사진으로 조용히 넘어가지 않도록 알립니다 (context-notes 2026-10-19)
      if (!index.images.some((i) => i.postId === postId)) console.log("  ⚠ 이 글에 등록된 사진이 없어 공용 무드컷·글자 카드를 씁니다 (대시보드 사진 카드에서 확인)");
      const hooks = others(await readLog(hooksFile), postId, RECENT.hooks).flatMap((l) => (l.hook ? [l.hook] : []));
      try {
        let result, images;
        if (post.products.length > 1) {
          const slots = selectListSlots(input, post.products.map((p) => p.name), index, blocked);
          result = await generateListScript(post, slots, hooks);
          images = [slots.hook, ...slots.picks].map((s) => s.source).join("/");
        } else {
          const slots = selectSlots(input, index, blocked);
          result = await generateScript(post, slots, hooks);
          images = `${slots.hook.source}/${slots.product.source}`;
        }
        const { script, attempts } = result;
        await writeFile(at("script-attempts.json"), JSON.stringify(attempts, null, 2) + "\n");
        await writeFile(at("script.json"), JSON.stringify(script, null, 2) + "\n");
        console.log(`  대본: 시도 ${attempts.length}회, 이미지 ${images}`);
      } catch (e) {
        const attempts = (e as { attempts?: unknown }).attempts;
        if (attempts) await writeFile(at("script-attempts.json"), JSON.stringify(attempts, null, 2) + "\n");
        throw e;
      }
    },
    async tts() {
      const script = ClipScript.parse(await readJson(at("script.json")));
      // 모든 클립은 SNS 버전(jobs/<글번호>/sns/)도 만듭니다. 대본은 같고 CTA(프로필 링크)와 판매처 이미지만 다릅니다 (context-notes 다중 플랫폼)
      const post = PostData.parse(await readJson(at("post.json")));
      const index = LibraryIndex.parse(await readJson(join(ROOT, "library/index.json")));
      const blocked = BlockedList.parse(await readJson(join(ROOT, "library/blocked.json")));
      const snsSlots = selectSlots({ postId, category: post.category, storePick: false }, index, blocked);
      await mkdir(at("sns"), { recursive: true });
      await writeFile(at("sns/script.json"), JSON.stringify(toSnsVariant(script, snsSlots), null, 2) + "\n");
      for (const dir of VARIANT_DIRS) {
        const v = ClipScript.parse(await readJson(join(job, dir, "script.json")));
        const { audio, timing } = await synthesizeScript(v);
        await writeFile(join(job, dir, "audio.wav"), audio);
        await writeFile(join(job, dir, "timing.json"), JSON.stringify(timing, null, 2) + "\n");
        const s = timing.durationMs / 1000;
        // 길이가 범위를 벗어나면 렌더하지 않고 멈춥니다 (원칙 6)
        if (timing.durationMs < LENGTH_MS.min || timing.durationMs > LENGTH_MS.max) {
          throw new Error(`${dir || "네이버"} 오디오가 ${s.toFixed(1)}초입니다. 15~30초를 벗어나 렌더하지 않습니다. 대본을 줄이고 --from=script 로 다시 만드세요`);
        }
        console.log(`  음성(${dir || "네이버"}): ${s.toFixed(1)}초`);
      }
    },
    async render() {
      for (const dir of VARIANT_DIRS) {
        const d = join(job, dir);
        const script = ClipScript.parse(await readJson(join(d, "script.json")));
        const timing = Timing.parse(await readJson(join(d, "timing.json")));
        const rel = dir ? `jobs/${postId}/${dir}` : `jobs/${postId}`;
        const props = buildRenderProps(script, timing, `${rel}/audio.wav`);
        await writeFile(join(d, "props.json"), JSON.stringify(props, null, 2) + "\n");
        const input = dir ? { postId, variant: dir } : { postId };
        execFileSync("npx", ["remotion", "render", "src/index.ts", "card-v1", join(d, "out.mp4"), `--props=${JSON.stringify(input)}`, "--log=error"], {
          cwd: RENDER_DIR,
          stdio: ["ignore", "inherit", "inherit"],
        });
      }
    },
    async upload() {
      const post = PostData.parse(await readJson(at("post.json")));
      const script = ClipScript.parse(await readJson(at("script.json")));
      const sns = ClipScript.parse(await readJson(at("sns/script.json")));
      await writeFile(at("upload.md"), buildUploadMd(post, script, sns));
      // 훅·이미지 사용 기록. 같은 글의 이전 기록은 지우고 새로 남깁니다
      const date = new Date().toISOString().slice(0, 10);
      const hook = script.scenes[0]!.narration.map((s) => s.say).join(" ");
      const refs = [script, sns].flatMap((v) => v.scenes).flatMap((s) => (s.kind === "hook" ? [s.bg.ref] : s.kind === "product" || s.kind === "pick" ? [s.image.ref] : [])).filter((r): r is string => !!r).filter((r, i, all) => all.indexOf(r) === i);
      await rewriteLog(hooksFile, postId, { postId, hook, date });
      await rewriteLog(usageFile, postId, { postId, refs, date });
      // 사람이 찾기 쉬운 이름의 업로드용 사본 (jobs/_업로드/<제품명>/)
      const dir = await exportForUpload(join(ROOT, "jobs"), postId, clipName(post));
      console.log(`  업로드용: ${dir.slice(ROOT.length + 1)}/`);
    },
  };

  for (const stage of STAGES.slice(STAGES.indexOf(start))) {
    console.log(`${postId} ▶ ${stage}`);
    await run[stage]();
  }
  console.log(`${postId} ✅ jobs/${postId}/out.mp4, upload.md`);
}

// "" = 네이버용(jobs/<글번호>/), "sns" = 쇼츠·릴스·틱톡용(jobs/<글번호>/sns/)
const VARIANT_DIRS = ["", "sns"];

async function rewriteLog(file: string, postId: string, entry: Log): Promise<void> {
  const kept = (await readLog(file)).filter((l) => l.postId !== postId);
  await writeFile(file, kept.map((l) => JSON.stringify(l) + "\n").join(""));
  await appendFile(file, JSON.stringify(entry) + "\n");
}
