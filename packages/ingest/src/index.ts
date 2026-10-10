// ingest 단계 진입점. 글번호/URL → 본문 캐시 → PostData.
export { parsePost, ParseError } from "./parse.ts";
export { fetchPostHtml, toPostId } from "./fetch.ts";
