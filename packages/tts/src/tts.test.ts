// TTS 순수 함수 테스트 — 틱 변환, SSML 이스케이프, 단어→구간 배정, 대본 펼치기.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ClipScript } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { assignSegments, buildSsml, ticksToMs } from "./azure.ts";
import { toSegments } from "./index.ts";

describe("ticksToMs", () => {
  it("100ns 틱을 ms 로 반올림한다", () => {
    expect(ticksToMs(500_000)).toBe(50);
    expect(ticksToMs(4_479_160)).toBe(448);
  });
});

describe("buildSsml", () => {
  it("구간마다 bookmark, pause 가 있으면 break 를 넣는다", () => {
    const ssml = buildSsml([{ text: "가", pauseAfterMs: 80 }, { text: "나", pauseAfterMs: 0 }]);
    expect(ssml).toContain('<bookmark mark="0"/>가<break time="80ms"/><bookmark mark="1"/>나</prosody>');
  });

  it("XML 특수문자를 이스케이프한다", () => {
    expect(buildSsml([{ text: `A&B <C> "D"`, pauseAfterMs: 0 }])).toContain("A&amp;B &lt;C&gt; &quot;D&quot;");
  });
});

describe("assignSegments", () => {
  // 2026-10-11 실제 이벤트 값. bookmark 1 이벤트가 "들어보셨어요" 보다 먼저 왔음
  const raw = [
    { text: "오늘의", offset: 44_812_500, duration: 5_000_000 },
    { text: "사십", offset: 500_000, duration: 4_479_160 },
    { text: "들어보셨어요", offset: 23_000_000, duration: 11_875_000 },
  ];

  it("도착 순서와 무관하게 오프셋으로 정렬하고 구간을 배정한다", () => {
    expect(assignSegments(raw, [500_000, 44_500_000])).toEqual([
      { text: "사십", startMs: 50, endMs: 498, segment: 0 },
      { text: "들어보셨어요", startMs: 2300, endMs: 3488, segment: 0 },
      { text: "오늘의", startMs: 4481, endMs: 4981, segment: 1 },
    ]);
  });

  it("다음 단어 시작을 넘는 끝 시각을 자른다", () => {
    // 2026-10-11 실제 값. 한 구간의 단어가 모두 13228ms 에 끝나는 것으로 왔음
    const words = assignSegments(
      [
        { text: "직접", offset: 107_610_000, duration: 24_670_000 },
        { text: "마셔보니", offset: 112_300_000, duration: 19_980_000 },
      ],
      [107_610_000],
    );
    expect(words.map((w) => [w.startMs, w.endMs])).toEqual([[10761, 11230], [11230, 13228]]);
  });

  it("단어가 없는 구간이 있으면 멈춘다", () => {
    expect(() => assignSegments(raw, [500_000, 40_000_000, 44_000_000])).toThrow("단어가 없는 구간");
  });

  it("첫 bookmark 보다 앞선 단어가 있으면 멈춘다", () => {
    expect(() => assignSegments(raw, [600_000, 44_500_000])).toThrow("첫 bookmark");
  });
});

describe("toSegments", () => {
  const script = ClipScript.parse(JSON.parse(readFileSync(join(import.meta.dirname, "../../render/samples/224423759599.script.json"), "utf8")));
  const segs = toSegments(script);

  it("모든 narration 을 순서대로 펼친다", () => {
    expect(segs.map((s) => s.text)).toEqual(script.scenes.flatMap((s) => s.narration.map((n) => n.say)));
  });

  it("장면 안은 80ms, 장면 사이는 250ms, 마지막은 1000ms 쉰다", () => {
    const sceneLast = script.scenes.flatMap((s) => s.narration.map((_, i) => i === s.narration.length - 1));
    segs.forEach((s, i) => {
      const expected = i === segs.length - 1 ? 1000 : sceneLast[i] ? 250 : 80;
      expect(s.pauseAfterMs).toBe(expected);
    });
  });
});
