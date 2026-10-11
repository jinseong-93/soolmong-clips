// timing → RenderProps 변환 테스트 — show 자막 매핑, cue 프레임, 장면 경계.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ClipScript, type TimedWord, Timing } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { buildRenderProps, mapShowWords } from "./props.ts";

const w = (text: string, startMs: number, endMs: number, segment = 0): TimedWord => ({ text, startMs, endMs, segment });

describe("mapShowWords", () => {
  it("show 와 say 가 같으면 Azure 타이밍을 그대로 쓴다 (단어 사이 쉼 포함)", () => {
    const said = [w("소주", 1654, 2290), w("들어보셨어요", 2300, 3488)];
    expect(mapShowWords("소주, 들어보셨어요?", said)).toEqual([
      { text: "소주,", startMs: 1654, endMs: 2290 },
      { text: "들어보셨어요?", startMs: 2300, endMs: 3488 },
    ]);
  });

  it("단어 수가 달라도 구간 시작·끝을 벗어나지 않는다 (사 점 → 4점)", () => {
    const said = [w("도수는", 14573, 15240), w("오", 15240, 15386), w("점", 15386, 15573), w("만점", 15573, 16389)];
    const out = mapShowWords("도수는 5점 만점,", said);
    expect(out.map((x) => x.text)).toEqual(["도수는", "5점", "만점,"]);
    expect(out[0]).toEqual({ text: "도수는", startMs: 14573, endMs: 15240 });
    expect(out[1]).toEqual({ text: "5점", startMs: 15240, endMs: 15573 });
    expect(out[2]).toEqual({ text: "만점,", startMs: 15573, endMs: 16389 });
  });

  it("숫자 표기 길이가 달라도 시작은 단조 증가한다 (칠백 미리 → 700ml)", () => {
    const said = [w("칠백", 0, 400), w("미리", 400, 800), w("병이에요", 900, 1500)];
    const out = mapShowWords("700ml 병이에요.", said);
    expect(out[0]!.startMs).toBe(0);
    expect(out[1]!.startMs).toBeGreaterThan(out[0]!.startMs);
    expect(out.at(-1)!.endMs).toBe(1500);
  });
});

describe("buildRenderProps", () => {
  const root = join(import.meta.dirname, "..");
  const script = ClipScript.parse(JSON.parse(readFileSync(join(root, "samples/224423759599.script.json"), "utf8")));
  // 각 구간에 단어 하나, 1초 간격의 가짜 타이밍
  const segCount = script.scenes.reduce((n, s) => n + s.narration.length, 0);
  const timing = Timing.parse({
    version: 1, provider: "azure", voice: "v", rate: "+20%", durationMs: segCount * 1000 + 1000,
    words: Array.from({ length: segCount }, (_, i) => w(`단어${i}`, i * 1000 + 50, i * 1000 + 800, i)),
  });
  const props = buildRenderProps(script, timing, "jobs/224423759599/audio.wav");

  it("전체 길이는 오디오 길이로 정한다", () => {
    expect(props.durationFrames).toBe(Math.round(((segCount * 1000 + 1000) * 30) / 1000));
  });

  it("장면이 빈틈없이 이어지고 첫 장면은 0프레임에서 시작한다", () => {
    expect(props.scenes[0]!.startFrame).toBe(0);
    props.scenes.forEach((s, i) => {
      const next = props.scenes[i + 1];
      expect(s.startFrame + s.durationFrames).toBe(next ? next.startFrame : props.durationFrames);
    });
  });

  it("cue 는 해당 구간 첫 단어 시작 프레임이다", () => {
    const ds = props.scenes.find((s) => s.scene.kind === "datasheet")!;
    let seg = 0;
    for (const s of script.scenes) {
      for (const n of s.narration) {
        if (n.cue) expect(ds.cueFrames[n.cue]).toBe(Math.round(((seg * 1000 + 50) * 30) / 1000));
        seg++;
      }
    }
  });

  it("자막은 show 표기를 쓴다", () => {
    const all = props.scenes.flatMap((s) => s.words.map((x) => x.text)).join(" ");
    expect(all).toContain("4점,");
    expect(all).not.toContain("사 점");
  });

  it("timing 에 구간이 빠지면 멈춘다", () => {
    const broken = { ...timing, words: timing.words.filter((x) => x.segment !== 3) };
    expect(() => buildRenderProps(script, broken, "a.wav")).toThrow("구간 3");
  });
});
