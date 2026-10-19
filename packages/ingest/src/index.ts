// ingest 단계 진입점. 글번호/URL → 본문 캐시 → PostData.
export { parsePost, parseImages, ParseError } from "./parse.ts";
export { fetchPostHtml, toPostId, USER_AGENT } from "./fetch.ts";
