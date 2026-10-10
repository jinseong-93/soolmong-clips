// 4단계 템플릿 확인용 샘플을 만듭니다. 손으로 쓴 대본 + 맥 say 임시 음성 → jobs/<글번호>/audio.wav, props.json
// 사용법: node scripts/make-render-sample.ts [글번호...]  (생략하면 packages/render/samples/ 의 전부)
// 단어 타이밍은 구간 길이를 글자 수 비율로 나눈 근사치입니다. 실제 타이밍은 5단계 TTS 가 만듭니다.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClipScript, RenderProps, type RenderScene, type Word } from "../packages/schema/src/index.ts";

const ROOT = join(import.meta.dirname, "..");
const SAMPLES = join(ROOT, "packages/render/samples");
const FPS = 30;
const RATE = 24000;
const LEAD_MS = 200; // 첫 음성 전 여백
const SEGMENT_GAP_MS = 80;
const SCENE_GAP_MS = 250;
const SAY_RATE = "220"; // 분당 단어 수. Yuna 기본(약 180)보다 빠르게
const TAIL_MS = 1000; // CTA 뒤 여백

const ids = process.argv.slice(2).length > 0
  ? process.argv.slice(2)
  : (await readdir(SAMPLES)).filter((f) => f.endsWith(".script.json")).map((f) => f.split(".")[0]!);

// say → 24kHz 16bit mono PCM
function speak(text: string, dir: string, n: number): Buffer {
  const aiff = join(dir, `${n}.aiff`);
  const wav = join(dir, `${n}.wav`);
  execFileSync("say", ["-v", "Yuna", "-r", SAY_RATE, "-o", aiff, text]);
  execFileSync("afconvert", ["-f", "WAVE", "-d", `LEI16@${RATE}`, "-c", "1", aiff, wav]);
  return pcmData(readFileSync(wav));
}

function pcmData(wav: Buffer): Buffer {
  let off = 12;
  while (off < wav.length) {
    const id = wav.toString("ascii", off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === "data") return wav.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size % 2);
  }
  throw new Error("WAV data 청크가 없습니다");
}

function wavFile(pcm: Buffer): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const silence = (ms: number) => Buffer.alloc(Math.round((RATE * ms) / 1000) * 2);
const msOf = (pcm: Buffer) => (pcm.length / 2 / RATE) * 1000;
const frameOf = (ms: number) => Math.round((ms * FPS) / 1000);

for (const postId of ids) {
  const script = ClipScript.parse(JSON.parse(await readFile(join(SAMPLES, `${postId}.script.json`), "utf8")));
  const tmp = await mkdtemp(join(tmpdir(), "soolmong-say-"));
  const chunks: Buffer[] = [silence(LEAD_MS)];
  let t = LEAD_MS;
  let n = 0;
  const timed: { scene: (typeof script.scenes)[number]; startMs: number; words: Word[]; cues: Record<string, number> }[] = [];

  for (const [si, scene] of script.scenes.entries()) {
    if (si > 0) {
      chunks.push(silence(SCENE_GAP_MS));
      t += SCENE_GAP_MS;
    }
    const entry = { scene, startMs: si === 0 ? 0 : t, words: [] as Word[], cues: {} as Record<string, number> };
    for (const [gi, seg] of scene.narration.entries()) {
      if (gi > 0) {
        chunks.push(silence(SEGMENT_GAP_MS));
        t += SEGMENT_GAP_MS;
      }
      const pcm = speak(seg.say, tmp, n++);
      const dur = msOf(pcm);
      if (seg.cue) entry.cues[seg.cue] = frameOf(t);
      // 자막은 show 기준. 글자 수 비율로 구간 길이를 나눕니다
      const tokens = (seg.show ?? seg.say).split(/\s+/).filter(Boolean);
      const weights = tokens.map((w) => Math.max(1, w.replace(/[^\p{L}\p{N}]/gu, "").length));
      const total = weights.reduce((a, b) => a + b, 0);
      let acc = t;
      for (const [k, text] of tokens.entries()) {
        const len = (dur * weights[k]!) / total;
        entry.words.push({ text, startMs: Math.round(acc), endMs: Math.round(acc + len) });
        acc += len;
      }
      chunks.push(pcm);
      t += dur;
    }
    timed.push(entry);
  }
  chunks.push(silence(TAIL_MS));
  t += TAIL_MS;

  const durationFrames = frameOf(t);
  const scenes: RenderScene[] = timed.map((e, i) => {
    const startFrame = frameOf(e.startMs);
    const end = i + 1 < timed.length ? frameOf(timed[i + 1]!.startMs) : durationFrames;
    return { scene: e.scene, startFrame, durationFrames: end - startFrame, words: e.words, cueFrames: e.cues };
  });
  const props = RenderProps.parse({
    version: 1,
    width: 1080,
    height: 1920,
    fps: FPS,
    durationFrames,
    audioSrc: `jobs/${postId}/audio.wav`,
    scenes,
  });

  const out = join(ROOT, "jobs", postId);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "audio.wav"), wavFile(Buffer.concat(chunks)));
  await writeFile(join(out, "props.json"), JSON.stringify(props, null, 2) + "\n");
  console.log(`${postId}: ${(t / 1000).toFixed(1)}초, ${durationFrames}프레임 → jobs/${postId}/`);
}
