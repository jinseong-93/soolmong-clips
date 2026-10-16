// Claude 로 ScriptDraft 를 만들고 검증합니다. 실패하면 이유를 붙여 다시 쓰게 하고, 끝내 실패하면 멈춥니다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { ClipScript, ImageSlot, PostData } from "@soolmong/schema";
import type { z } from "zod";
import { buildClipScript, buildListScript, CTA, intentOf } from "./build.ts";
import { listDraft, ScriptDraft } from "./draft.ts";
import { SYLLABLES, syllables, validateListScript, validateScript } from "./validate.ts";

export const MODEL = "claude-opus-5-5";
const MAX_ATTEMPTS = 3; // 첫 시도 + 재시도 2회

// 대본 규칙의 원본은 스킬입니다. 2장(말투)과 3장(클립 대본 규칙)을 그대로 프롬프트에 넣습니다
function skillRules(): string {
  const md = readFileSync(join(import.meta.dirname, "../../../.claude/skills/soolmong-rules/SKILL.md"), "utf8");
  const start = md.indexOf("## 2. 말투");
  const end = md.indexOf("## 4. 이미지 규칙");
  if (start < 0 || end < 0) throw new Error("soolmong-rules 스킬에서 2·3장을 찾지 못했습니다");
  return md.slice(start, end).trim();
}

const INTRO = `당신은 술몽 블로그 글을 15~30초 네이버 클립 대본으로 옮기는 작가입니다.
사실은 주어진 원문 정보에만 있고, 당신은 문구와 말투만 씁니다. 원문에 없는 사실·숫자·체험을 만들지 않습니다.`;

const COMMON_RULES = `- 각 구간은 say(TTS 가 읽을 문장)와 show(자막)를 씁니다. 숫자는 say 에 한글 읽기("사십 도", "사 점 오"), show 에 숫자("40도", "4.5점")로 씁니다. 숫자가 들어간 구간은 반드시 show 에 숫자로 씁니다. 숫자가 없으면 show 는 say 와 똑같이 씁니다.
- 각 구간의 say 와 show 는 같은 문장부호로 끝냅니다.
- 태그는 원문 해시태그에서만 고르고 "술몽" 을 포함합니다.
- 업로드 설명(meta.description)은 한두 줄 요약입니다. 대가성(수수료) 문구, 블로그 주소, 이미지 출처는 코드가 넣으니 쓰지 않습니다.`;

const LIST_SYSTEM = `${INTRO}
이번 글은 제품 여러 개를 소개하는 글이고, 클립 한 편에 모두 담습니다.

${skillRules()}

## 출력 규칙
- 장면은 훅 → 제품 카드(원문 제품 순서대로 하나씩) → 술몽의 선택 → CTA 순서입니다. CTA 문장은 코드가 넣으니 쓰지 않습니다.
- 제품 카드 화면에는 그 제품의 데이터시트 게이지가 전부 보입니다. 내레이션은 그중 가장 특징적인 값 1~2개만 짚습니다. 정수는 "사 점"(show "4점"), 0.5 는 "사 점 오"(show "4.5점") 처럼 읽고, 값은 바꾸지 않습니다.
- 제품 카드 구간 중 하나의 show 에 제품명을 원문 표기 그대로 넣습니다.
- 술몽의 선택은 원문 꿀팁·한줄평을 근거로 "어떤 사람에게 어떤 제품" 인지 한 문장으로 정리합니다. 카드 문구(choice.text)는 25자 안팎입니다.
- 훅(헤드라인이나 내레이션)에 제품명을 하나 이상 넣습니다. 비교나 고르기 구도가 드러나게 씁니다.
${COMMON_RULES}`;

const SYSTEM = `${INTRO}

${skillRules()}

## 출력 규칙
- 장면은 훅 → 제품 소개 → 한줄평 → 데이터시트 → CTA 순서입니다. CTA 문장은 코드가 넣으니 쓰지 않습니다.
- 데이터시트는 항목마다 정확히 한 구간, 원문 순서대로 씁니다. 값은 바꾸지 않습니다. 정수는 "사 점"(show "4점"), 0.5 는 "사 점 오"(show "4.5점") 처럼 읽습니다.
- 제품 소개 구간 중 하나의 show 에 제품명을 원문 표기 그대로 넣습니다.
- 한줄평 카드 문구(verdict.text)는 원문 한줄평을 20자 안팎으로 줄인 것입니다. 한줄평 내레이션은 한 구간입니다.
- 훅(헤드라인이나 내레이션)에 제품명을 넣습니다.
${COMMON_RULES}`;

function userPrompt(post: PostData, recentHooks: string[]): string {
  const product = post.products[0]!;
  const intent = intentOf(post);
  const cta = CTA[intent];
  const facts = {
    글제목: post.title,
    카테고리: post.category,
    클립의도: intent === "store_pick" ? "store_pick (구매처 픽, 상품 태그로 구매 전환)" : "review (제품 리뷰, 블로그 유입)",
    체험형: post.experienced ? "예 (\"마셔보니\" 류 표현 가능)" : "아니오 (\"마셔보니\" 류 표현 금지. 원문 근거 기반으로 말하기)",
    제품명: product.name,
    별명: product.nickname ?? null,
    포지셔닝: product.positioning ?? null,
    한줄평: product.verdict ?? null,
    데이터시트: product.datasheet?.items.map((i) => ({ 항목: i.label, 값: i.value, 메모: i.note ?? null })),
    꿀팁: post.tips,
    해시태그: post.hashtags,
  };
  return withBudget(facts, cta, recentHooks);
}

function listPrompt(post: PostData, recentHooks: string[]): string {
  const facts = {
    글제목: post.title,
    카테고리: post.category,
    클립의도: "list (제품 여러 개 소개, 블로그 유입)",
    체험형: post.experienced ? "예 (\"마셔보니\" 류 표현 가능)" : "아니오 (\"마셔보니\" 류 표현 금지. 원문 근거 기반으로 말하기)",
    제품: post.products.map((p, i) => ({
      순서: i + 1, 제품명: p.name, 별명: p.nickname ?? null, 포지셔닝: p.positioning ?? null, 한줄평: p.verdict ?? null,
      데이터시트: p.datasheet?.items.map((it) => ({ 항목: it.label, 값: it.value, 메모: it.note ?? null })),
    })),
    꿀팁: post.tips,
    해시태그: post.hashtags,
  };
  return withBudget(facts, CTA.review, recentHooks);
}

function withBudget(facts: object, cta: string, recentHooks: string[]): string {
  const budget = { min: SYLLABLES.min - syllables(cta), max: SYLLABLES.max - syllables(cta) };
  return `원문 정보입니다.
${JSON.stringify(facts, null, 2)}

CTA 는 코드가 "${cta}" 로 넣습니다(${syllables(cta)}음절).
당신이 쓰는 내레이션(say) 전체는 ${budget.min}~${budget.max}음절이어야 합니다(한글·영문·숫자만 셈, 공백·문장부호 제외).
${recentHooks.length ? `최근 훅입니다. 표현이 겹치지 않게 새로 쓰세요.\n${recentHooks.map((h) => `- ${h}`).join("\n")}` : ""}`;
}

export type GenerateResult = { script: ClipScript; attempts: { draft: unknown; issues: string[] }[] };

export function generateScript(
  post: PostData,
  slots: { hook: ImageSlot; product: ImageSlot },
  recentHooks: string[],
  client = new Anthropic(),
): Promise<GenerateResult> {
  return draftLoop(client, ScriptDraft, SYSTEM, userPrompt(post, recentHooks), (d) => {
    const script = buildClipScript(post, d, slots);
    return { script, issues: validateScript(post, script, recentHooks) };
  });
}

// 제품 2~3개 글 → list 클립 (context-notes 2026-10-16)
export function generateListScript(
  post: PostData,
  slots: { hook: ImageSlot; picks: ImageSlot[] },
  recentHooks: string[],
  client = new Anthropic(),
): Promise<GenerateResult> {
  return draftLoop(client, listDraft(post.products.length), LIST_SYSTEM, listPrompt(post, recentHooks), (d) => {
    const script = buildListScript(post, d, slots);
    return { script, issues: validateListScript(post, script, recentHooks) };
  });
}

async function draftLoop<S extends z.ZodType>(
  client: Anthropic,
  schema: S,
  system: string,
  base: string,
  check: (draft: z.infer<S>) => { script: ClipScript; issues: string[] },
): Promise<GenerateResult> {
  const attempts: GenerateResult["attempts"] = [];
  for (let n = 0; n < MAX_ATTEMPTS; n++) {
    const last = attempts.at(-1);
    const content = last
      ? `${base}\n\n이전 초안이 검증에 실패했습니다. 아래 문제를 모두 고친 새 초안을 쓰세요.\n${last.issues.map((i) => `- ${i}`).join("\n")}\n\n이전 초안:\n${JSON.stringify(last.draft)}`
      : base;
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal") throw new Error(`Claude 가 대본 작성을 거절했습니다: ${res.stop_details?.explanation ?? ""}`);
    const draft = res.parsed_output;
    if (!draft) {
      attempts.push({ draft: null, issues: [`출력이 스키마와 맞지 않습니다 (stop_reason: ${res.stop_reason})`] });
      continue;
    }
    let issues: string[];
    let script: ClipScript | undefined;
    try {
      ({ script, issues } = check(draft as z.infer<S>));
    } catch (e) {
      issues = [`대본 조립 실패: ${(e as Error).message}`];
    }
    attempts.push({ draft, issues });
    if (script && issues.length === 0) return { script, attempts };
  }
  const err = new Error(`대본 검증이 ${MAX_ATTEMPTS}번 모두 실패했습니다. 렌더하지 않고 멈춥니다.\n${attempts.at(-1)!.issues.join("\n")}`);
  Object.assign(err, { attempts });
  throw err;
}
