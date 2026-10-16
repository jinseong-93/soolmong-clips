// 대본 단계. PostData → (Claude) ScriptDraft → ClipScript, 검증 실패 시 재시도.
export { ScriptDraft, listDraft, type ListDraft } from "./draft.ts";
export { buildClipScript, buildListScript, intentOf, toSnsVariant, CTA, CTA_SNS, type Intent } from "./build.ts";
export { validateScript, validateListScript, syllables, similarity, gaugeSay, gaugeShow, SYLLABLES } from "./validate.ts";
export { generateScript, generateListScript, MODEL, type GenerateResult } from "./generate.ts";
