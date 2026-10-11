// 4단계 템플릿 확인용 샘플을 만듭니다. 손으로 쓴 대본 → Azure TTS → jobs/<글번호>/audio.wav, timing.json, props.json
// 사용법: node --env-file=.env scripts/make-render-sample.ts [글번호...]  (생략하면 packages/render/samples/ 의 전부)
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
  const script = ClipScript.parse(JSON.parse(await readFile(join(SAMPLES, `${postId}.script.json`), "utf8")));
  const { audio, timing } = await synthesizeScript(script);
  const props = buildRenderProps(script, timing, `jobs/${postId}/audio.wav`);

  const out = join(ROOT, "jobs", postId);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "audio.wav"), audio);
  await writeFile(join(out, "timing.json"), JSON.stringify(timing, null, 2) + "\n");
  await writeFile(join(out, "props.json"), JSON.stringify(props, null, 2) + "\n");
  console.log(`${postId}: ${(timing.durationMs / 1000).toFixed(1)}초, ${props.durationFrames}프레임 → jobs/${postId}/`);
}
