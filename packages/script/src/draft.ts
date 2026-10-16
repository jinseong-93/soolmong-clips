// ScriptDraft — LLM 이 쓰는 부분(문구와 내레이션)만 담은 구조화 출력 스키마. 사실 필드는 여기 없습니다.
import { z } from "zod";

export const DraftSegment = z.object({
  say: z.string().min(1).describe("TTS 가 읽을 문장. 숫자·영문은 읽는 대로 한글로"),
  show: z.string().min(1).describe("자막 표기. say 와 같으면 그대로 복사"),
});
export type DraftSegment = z.infer<typeof DraftSegment>;

const Hook = z.object({
  headline: z.string().min(1).describe("훅 화면 큰 글씨. 줄바꿈은 \\n, 2줄 이내"),
  narration: z.array(DraftSegment).min(1).max(2),
});
const Meta = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  tags: z.array(z.string().min(1)).describe("원문 해시태그에서 고른 5~8개. # 없이"),
});

export const ScriptDraft = z.object({
  hook: Hook,
  product: z.object({
    nickname: z.string().min(1).describe("제품 카드 위 한 줄 별명"),
    positioning: z.string().min(1).describe("제품 카드 아래 한 줄 소개"),
    narration: z.array(DraftSegment).min(1).max(2),
  }),
  verdict: z.object({
    text: z.string().min(1).describe("한줄평(또는 꿀팁) 카드 문구. 20자 안팎"),
    narration: z.array(DraftSegment).length(1),
  }),
  datasheet: z.array(DraftSegment).describe("데이터시트 항목마다 정확히 한 구간, 항목 순서대로"),
  meta: Meta,
});
export type ScriptDraft = z.infer<typeof ScriptDraft>;

// list 클립(제품 2~3개). 제품 카드의 이름·게이지는 코드가 원문으로 채우므로 별명과 내레이션만 씁니다
export const listDraft = (n: number) =>
  z.object({
    hook: Hook,
    picks: z
      .array(
        z.object({
          nickname: z.string().min(1).describe("제품 카드 위 한 줄 별명. 15자 안팎"),
          narration: z.array(DraftSegment).min(1).max(2).describe("이 제품 소개. 데이터시트 값은 1~2개만 짚습니다"),
        }),
      )
      .length(n)
      .describe("원문 제품 순서대로 제품마다 하나"),
    choice: z.object({
      text: z.string().min(1).describe("술몽의 선택 카드 문구. 어떤 사람에게 어떤 제품인지, 25자 안팎"),
      narration: z.array(DraftSegment).length(1),
    }),
    meta: Meta,
  });
export type ListDraft = z.infer<ReturnType<typeof listDraft>>;
