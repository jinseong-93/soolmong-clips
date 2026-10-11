// 템플릿 확인용 샘플을 만듭니다. 대본(생성본 우선, 없으면 손으로 쓴 샘플) → Azure TTS → jobs/<글번호>/audio.wav, timing.json, props.json
// 사용법: node --env-file=.env scripts/make-render-sample.ts [글번호...]  (생략하면 packages/render/samples/ 의 전부)
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ClipScript } from "../packages/schema/src/index.ts";
import { buildRenderProps } from "../packages/render/src/props.ts";
import { synthesizeScript } from "../packages/tts/src/index.ts";

const ROOT = join(import.meta.dirname, "..");
const SAMPLES = join(ROOT, "packages/render/samples");

const ids = process.argv.slice(2).length > 0
  ? process.argv.slice(2)
  : (await readdir(SAMPLES)).filter((f) => f.endsWith(".script.json")).map((f) => f.split(".")[0]!);

for (const postId of ids) {
  // 6단계에서 생성한 대본(jobs/<글번호>/script.json)이 있으면 그것을, 없으면 손으로 쓴 샘플을 씁니다
  const generated = join(ROOT, "jobs", postId, "script.json");
  const src = existsSync(generated) ? generated : join(SAMPLES, `${postId}.script.json`);
  const script = ClipScript.parse(JSON.parse(await readFile(src, "utf8")));
  const { audio, timing } = await synthesizeScript(script);
  const props = buildRenderProps(script, timing, `jobs/${postId}/audio.wav`);

  const out = join(ROOT, "jobs", postId);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "audio.wav"), audio);
  await writeFile(join(out, "timing.json"), JSON.stringify(timing, null, 2) + "\n");
  await writeFile(join(out, "props.json"), JSON.stringify(props, null, 2) + "\n");
  console.log(`${postId} (${src.includes("jobs") ? "생성 대본" : "손 샘플"}): ${(timing.durationMs / 1000).toFixed(1)}초, ${props.durationFrames}프레임 → jobs/${postId}/`);
}
