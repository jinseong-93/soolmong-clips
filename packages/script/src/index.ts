// 대본 단계. PostData → (Claude) ScriptDraft → ClipScript, 검증 실패 시 재시도.
export { ScriptDraft } from "./draft.ts";
export { buildClipScript, intentOf, toSnsVariant, CTA, CTA_SNS, type Intent } from "./build.ts";
export { validateScript, syllables, similarity, gaugeSay, gaugeShow, SYLLABLES } from "./validate.ts";
export { generateScript, MODEL, type GenerateResult } from "./generate.ts";
