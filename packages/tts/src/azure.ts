// Azure Speech 어댑터. 구간 전체를 SSML 한 번으로 합성하고, 구간마다 넣은 bookmark 오프셋으로 단어를 구간에 배정합니다.
import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import type { TimedWord } from "@soolmong/schema";

export const VOICE = "ko-KR-InJoonNeural"; // 2026-10-11 사용자 선택 (context-notes.md)
export const RATE = "+20%";

export type TtsSegment = { text: string; pauseAfterMs: number };
export type TtsResult = { audio: Buffer; durationMs: number; words: TimedWord[] };

// audioOffset·duration 은 100ns 틱입니다 (2026-10-11 실제 이벤트로 확인)
export const ticksToMs = (ticks: number) => Math.round(ticks / 10_000);

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function buildSsml(segments: TtsSegment[]): string {
  const body = segments
    .map((s, i) => `<bookmark mark="${i}"/>${escapeXml(s.text)}` + (s.pauseAfterMs > 0 ? `<break time="${s.pauseAfterMs}ms"/>` : ""))
    .join("");
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR"><voice name="${VOICE}"><prosody rate="${RATE}">${body}</prosody></voice></speak>`;
}

type RawWord = { text: string; offset: number; duration: number }; // 틱

// 이벤트 도착 순서는 보장되지 않으므로 (bookmark 가 앞 단어보다 먼저 올 수 있음) 오프셋만으로 배정합니다
export function assignSegments(raw: RawWord[], bookmarks: number[]): TimedWord[] {
  const words = [...raw]
    .sort((a, b) => a.offset - b.offset)
    .map((w) => {
      let segment = -1;
      for (let i = 0; i < bookmarks.length; i++) if (bookmarks[i]! <= w.offset) segment = i;
      if (segment < 0) throw new Error(`단어 "${w.text}" 가 첫 bookmark 보다 앞에 있습니다`);
      return { text: w.text, startMs: ticksToMs(w.offset), endMs: ticksToMs(w.offset + w.duration), segment };
    });
  // 쉼표로 끝나는 구간에서 duration 이 구간 끝까지로 오는 경우가 있어, 끝을 다음 단어 시작으로 자릅니다 (docs/troubleshooting)
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (next && w.endMs > next.startMs) w.endMs = next.startMs;
  });
  const empty = bookmarks.map((_, i) => i).filter((i) => !words.some((w) => w.segment === i));
  if (empty.length > 0) throw new Error(`단어가 없는 구간이 있습니다: ${empty.join(", ")}`);
  return words;
}

export async function synthesizeAzure(segments: TtsSegment[], key: string, region: string): Promise<TtsResult> {
  const config = sdk.SpeechConfig.fromSubscription(key, region);
  config.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Riff24Khz16BitMonoPcm;
  const synth = new sdk.SpeechSynthesizer(config, null);
  const raw: RawWord[] = [];
  const bookmarks: number[] = new Array(segments.length);
  synth.wordBoundary = (_s, e) => {
    if (e.boundaryType === sdk.SpeechSynthesisBoundaryType.Word) raw.push({ text: e.text, offset: e.audioOffset, duration: e.duration });
  };
  synth.bookmarkReached = (_s, e) => {
    bookmarks[Number(e.text)] = e.audioOffset;
  };
  try {
    const result = await new Promise<sdk.SpeechSynthesisResult>((resolve, reject) => synth.speakSsmlAsync(buildSsml(segments), resolve, reject));
    if (result.reason !== sdk.ResultReason.SynthesizingAudioCompleted) throw new Error(`Azure 합성 실패: ${result.errorDetails}`);
    const missing = segments.map((_, i) => i).filter((i) => bookmarks[i] === undefined);
    if (missing.length > 0) throw new Error(`bookmark 이벤트가 오지 않은 구간: ${missing.join(", ")}`);
    return { audio: Buffer.from(result.audioData), durationMs: ticksToMs(result.audioDuration), words: assignSegments(raw, bookmarks) };
  } finally {
    synth.close();
  }
}
