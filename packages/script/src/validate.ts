// 대본 검증. LLM 이 쓴 문구를 원문(PostData)과 규칙(스킬 3장)에 대조하고, 어긋난 이유를 한국어 목록으로 돌려줍니다.
import type { ClipScript, PostData } from "@soolmong/schema";

export const SYLLABLES = { min: 80, max: 100 }; // 스킬 3.1 (2026-10-11)
const READ = ["영", "일", "이", "삼", "사", "오"]; // 게이지 0~5 읽기

export const syllables = (s: string) => (s.match(/[가-힣A-Za-z0-9]/g) ?? []).length;
const squash = (s: string) => s.replace(/\s+/g, "");

// 게이지 값 → 자막 표기와 읽기. 4 → "4점"/"사점", 4.5 → "4.5점"/"사점오"
export const gaugeShow = (v: number) => `${v}점`;
export const gaugeSay = (v: number) => `${READ[Math.floor(v)]}점${v % 1 ? "오" : ""}`;

// 스킬 3.5. 마시는 행위 권유
const DRINK = ["한 잔 하", "한잔 하", "한잔해", "마셔요", "마시세요", "마셔 보세요", "드세요", "드셔 보세요", "드셔보세요", "들이켜", "원샷", "건배", "달려요", "취해"];
// 스킬 3.3. 원문이 체험형이 아니면 쓰지 않는 표현
const EXPERIENCE = ["마셔보니", "마셔 보니", "마셔봤", "마셔 봤", "먹어보니", "먹어 보니", "직접 마", "제가 마"];
// 정확한 금액. "1만원대" 처럼 '대' 가 붙으면 허용 (스킬 3.3)
const PRICE = /(\d[\d,]*\s*만?\s*원|[천만백]\s*원)(?!\s*대)/;
const EMOJI = /\p{Extended_Pictographic}/u;

function bigrams(s: string): Set<string> {
  const t = squash(s);
  return new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)));
}
export function similarity(a: string, b: string): number {
  const A = bigrams(a), B = bigrams(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  return A.size + B.size === 0 ? 0 : inter / (A.size + B.size - inter);
}

export function validateScript(post: PostData, script: ClipScript, recentHooks: string[]): string[] {
  const issues: string[] = [];
  const product = post.products[0]!;
  const scene = <K extends ClipScript["scenes"][number]["kind"]>(kind: K) =>
    script.scenes.find((s) => s.kind === kind) as Extract<ClipScript["scenes"][number], { kind: K }>;

  const order = script.scenes.map((s) => s.kind).join(",");
  if (order !== "hook,product,verdict,datasheet,cta") issues.push(`장면 순서가 규칙과 다릅니다: ${order}`);

  const segs = script.scenes.flatMap((s) => s.narration);
  const says = segs.map((s) => s.say);
  const n = syllables(says.join(""));
  if (n < SYLLABLES.min || n > SYLLABLES.max) issues.push(`내레이션이 ${n}음절입니다. ${SYLLABLES.min}~${SYLLABLES.max}음절로 맞추세요`);

  // 데이터시트: 항목당 한 구간, 값은 자막(숫자)과 읽기(한글) 양쪽에 그대로
  const ds = scene("datasheet");
  if (ds.narration.length !== ds.items.length) issues.push(`데이터시트 내레이션은 항목 수(${ds.items.length})만큼 구간이 있어야 합니다. 지금 ${ds.narration.length}개`);
  ds.items.forEach((item, i) => {
    const s = ds.narration[i];
    if (!s || item.value === undefined) return;
    const show = squash(s.show ?? s.say);
    const say = squash(s.say);
    if (!show.includes(gaugeShow(item.value))) issues.push(`데이터시트 ${i + 1}번(${item.label}) 자막에 "${gaugeShow(item.value)}" 이 없습니다: "${s.show ?? s.say}"`);
    const r = gaugeSay(item.value);
    const at = say.indexOf(r);
    if (at < 0 || (item.value % 1 === 0 && say[at + r.length] === "오")) issues.push(`데이터시트 ${i + 1}번(${item.label}) 읽기에 "${r}" 이 정확히 없습니다: "${s.say}"`);
  });

  // LLM 이 쓴 문구 전체
  const hook = scene("hook"), prod = scene("product"), verdict = scene("verdict");
  const dsShows = ds.narration.map((s) => s.show ?? s.say);
  const written = [hook.headline, prod.nickname, prod.positioning, verdict.text, script.meta.title, script.meta.description,
    ...script.scenes.filter((s) => s.kind !== "datasheet").flatMap((s) => s.narration.map((x) => x.show ?? x.say))];

  // 원문에 없는 숫자 (도수·연수·수상 등을 만들지 않게). 데이터시트 값은 데이터시트 구간에서만 허용
  const source = [post.title, product.name, product.nickname, product.positioning, product.verdict,
    ...(product.datasheet?.items.flatMap((i) => [i.label, i.note, i.text]) ?? []),
    ...post.tips.flatMap((t) => [t.title, ...t.bullets]), ...post.hashtags].filter(Boolean).join(" ").replace(/,/g, "");
  const nums = (t: string[]) => new Set(t.join(" ").replace(/,/g, "").match(/\d+(\.\d+)?/g) ?? []);
  const inSource = nums([source]);
  const dsValues = new Set(ds.items.map((i) => String(i.value)));
  for (const num of nums(written)) if (!inSource.has(num)) issues.push(`원문에 없는 숫자 "${num}" 가 있습니다`);
  for (const num of nums(dsShows)) if (!inSource.has(num) && !dsValues.has(num)) issues.push(`데이터시트 내레이션에 원문에 없는 숫자 "${num}" 가 있습니다`);

  for (const t of [...written, ...says]) {
    const m = t.match(PRICE);
    if (m) issues.push(`정확한 가격("${m[0]}")을 넣지 마세요. "1만원대", "부담 없는 가격" 처럼 쓰세요: "${t}"`);
  }
  for (const t of says) {
    for (const w of DRINK) if (t.includes(w)) issues.push(`음주를 권유하는 표현("${w}")을 쓰지 마세요: "${t}"`);
    if (!post.experienced) for (const w of EXPERIENCE) if (t.includes(w)) issues.push(`원문이 체험형이 아니므로 "${w}" 를 쓸 수 없습니다: "${t}"`);
  }

  if (!prod.narration.some((s) => squash(s.show ?? s.say).includes(squash(product.name)))) {
    issues.push(`제품 소개 자막에 제품명 "${product.name}" 이 그대로 있어야 합니다`);
  }
  if (hook.headline.split("\n").length > 2) issues.push("훅 헤드라인은 2줄 이내여야 합니다");
  // 스킬 3.2. 첫 2초(훅)에 제품명. "안동 진맥소주 40도" 처럼 끝의 도수 표기는 빼고 봅니다
  const core = squash(product.name).replace(/\d+(\.\d+)?도$/, "");
  if (!squash([hook.headline, ...hook.narration.map((s) => s.show ?? s.say)].join("")).includes(core)) {
    issues.push(`훅(헤드라인이나 내레이션)에 제품명 "${core}" 이 있어야 합니다`);
  }

  const hookText = hook.narration.map((s) => s.say).join(" ");
  for (const old of recentHooks) {
    if (similarity(hookText, old) >= 0.5) issues.push(`훅이 과거 훅과 비슷합니다. 새로 쓰세요: "${old}"`);
  }

  const tags = script.meta.tags;
  if (tags.length < 5 || tags.length > 8) issues.push(`태그는 5~8개입니다. 지금 ${tags.length}개`);
  if (!tags.includes("술몽")) issues.push(`태그에 "술몽" 이 있어야 합니다`);
  for (const t of tags) if (!post.hashtags.includes(t)) issues.push(`원문 해시태그에 없는 태그 "${t}"`);
  // 대가성 문구는 7단계 upload.md 에서 코드가 공식 문구로 넣습니다. LLM 이 쓰면 문구가 달라집니다
  if (/수수료|대가성|쇼핑\s*커넥트/.test(script.meta.description)) issues.push("설명에 대가성(수수료) 문구를 쓰지 마세요. 코드가 공식 문구를 넣습니다");
  if (EMOJI.test(script.meta.title) || /\d[\d,]*\s*원/.test(script.meta.title)) issues.push("업로드 제목에 이모지나 가격을 넣지 마세요");

  return issues;
}
