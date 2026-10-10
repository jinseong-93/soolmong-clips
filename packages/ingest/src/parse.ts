// 네이버 블로그 모바일 HTML(스마트에디터 ONE) → PostData. 네트워크 없이 HTML 만 읽는 순수 함수.
import { load, type CheerioAPI } from "cheerio";
import { PostData, type Category, type Datasheet, type DatasheetItem, type Product, type ShoppingLink } from "@soolmong/schema";

export class ParseError extends Error {
  constructor(postId: string, message: string) {
    super(`[${postId}] ${message}`);
    this.name = "ParseError";
  }
}

type Component =
  | { type: "text" | "quotation"; paragraphs: string[] }
  | { type: "image"; url: string; caption?: string }
  | { type: "oglink"; url: string; title?: string; thumbnail?: string }
  | { type: "line" }
  | { type: "other" };

const CATEGORY_PREFIX: Record<string, Category> = { 위스키: "whisky", 와인: "wine", 전통주: "traditional" };
const DISCLOSURE = "수수료를 제공받습니다";
// 체험형 서술 표지. 부정 표지가 하나라도 있으면 체험형으로 보지 않습니다 (판정 불가 → false)
const EXPERIENCED = ["마셔보니", "마셔봤", "직접 마셔", "제가 마신"];
const NOT_EXPERIENCED = ["구매 후기를 종합하면", "공식 맛 정보", "공식 테이스팅 노트"];

export function parsePost(html: string): PostData {
  const $ = load(html);
  const url = $("meta[property='og:url']").attr("content") ?? "";
  const postId = url.match(/\/(\d+)$/)?.[1];
  if (!postId) throw new ParseError("?", `og:url 에서 글번호를 찾지 못했습니다: ${url}`);
  const fail = (msg: string): never => {
    throw new ParseError(postId, msg);
  };

  const title = $("meta[property='og:title']").attr("content")?.trim() ?? fail("og:title 이 없습니다");
  const prefix = title.match(/^\[([^\]]+)\]/)?.[1];
  const category = (prefix && CATEGORY_PREFIX[prefix]) || fail(`지원하지 않는 글 머리말입니다: ${prefix ?? "(없음)"}`);

  const components = readComponents($);
  const sections = splitSections(components);
  const allText = components.flatMap((c) => ("paragraphs" in c ? c.paragraphs : [])).join("\n");

  const products: Product[] = [];
  for (const section of sections) {
    for (const [i, c] of section.entries()) {
      if (c.type !== "quotation" || !c.paragraphs[0]?.startsWith("📝")) continue;
      products.push(readProduct(section.slice(0, i), readDatasheet(c.paragraphs, fail), fail));
    }
  }
  if (products.length === 0) fail("데이터시트(📝)가 없습니다");

  const post = {
    version: 1 as const,
    postId,
    url: `https://blog.naver.com/soolmong/${postId}`,
    title,
    category,
    products,
    tips: sections.flatMap(readTip),
    hashtags: readHashtags(components),
    images: components.flatMap((c) =>
      c.type === "image" ? [c.caption ? { url: c.url, alt: c.caption } : { url: c.url }] : [],
    ),
    shoppingLinks: readShoppingLinks(components),
    experienced: EXPERIENCED.some((w) => allText.includes(w)) && !NOT_EXPERIENCED.some((w) => allText.includes(w)),
    hasDisclosure: allText.includes(DISCLOSURE),
  };
  const parsed = PostData.safeParse(post);
  if (!parsed.success) fail(`스키마 검증 실패: ${parsed.error.message}`);
  return parsed.data!;
}

/** 본문 이미지만 읽습니다. 데이터시트가 없는 글(가이드·초기 리스트형)에서도 동작합니다 */
export function parseImages(html: string): { url: string; alt?: string }[] {
  return readComponents(load(html)).flatMap((c) =>
    c.type === "image" ? [c.caption ? { url: c.url, alt: c.caption } : { url: c.url }] : [],
  );
}

function readComponents($: CheerioAPI): Component[] {
  const clean = (s: string) => s.replace(/[​ ]/g, " ").replace(/\s+/g, " ").trim();
  return $(".se-main-container > .se-component")
    .map((_, el): Component => {
      const c = $(el);
      if (c.hasClass("se-text") || c.hasClass("se-quotation")) {
        const paragraphs = c
          .find("p.se-text-paragraph")
          .map((_, p) => clean($(p).text()))
          .get()
          .filter(Boolean);
        return { type: c.hasClass("se-text") ? "text" : "quotation", paragraphs };
      }
      if (c.hasClass("se-image")) {
        // data-linkdata 의 src 가 원본 크기 주소입니다 (img src 는 블러 썸네일)
        const data = JSON.parse(c.find("a.se-module-image-link").attr("data-linkdata") ?? "{}") as { src?: string };
        const caption = clean(c.find(".se-caption").text());
        return { type: "image", url: data.src ?? c.find("img").attr("data-lazy-src") ?? "", ...(caption && { caption }) };
      }
      if (c.hasClass("se-oglink")) {
        const title = clean(c.find(".se-oglink-title").text());
        const thumb = c.find("img.se-oglink-thumbnail-resource").attr("src");
        // 썸네일은 dthumb 프록시 주소입니다. src 파라미터에 판매처 원본 이미지가 들어 있습니다
        const original = thumb ? new URL(thumb).searchParams.get("src")?.replace(/^"|"$/g, "") : undefined;
        return {
          type: "oglink",
          url: c.find("a").first().attr("href") ?? "",
          ...(title && { title }),
          ...(original && { thumbnail: original }),
        };
      }
      if (c.hasClass("se-horizontalLine")) return { type: "line" };
      return { type: "other" };
    })
    .get();
}

// 가로줄(se-horizontalLine)로 나뉜 구간. 원고의 소제목 하나가 구간 하나입니다.
function splitSections(components: Component[]): Component[][] {
  const sections: Component[][] = [[]];
  for (const c of components) {
    if (c.type === "line") sections.push([]);
    else sections.at(-1)!.push(c);
  }
  return sections.filter((s) => s.length > 0);
}

const GAUGE_LINE = /^[·•]?\s*(.+?)\s*:\s*([●◐○]+)\s*(?:\((.*)\))?$/;

function readDatasheet(paragraphs: string[], fail: (msg: string) => never): Datasheet {
  const [head, ...lines] = paragraphs;
  const title = head!.replace(/^📝\s*/, "");
  const items: DatasheetItem[] = lines.map((line) => {
    // 별점은 쓰지 않는 표기입니다. 서술형으로 흘러가지 않게 먼저 막습니다
    if (/[★☆]/.test(line)) fail(`데이터시트에 ★ 이 있습니다: ${line}`);
    const m = line.match(GAUGE_LINE);
    if (m) {
      const [, label, gauge, note] = m as unknown as [string, string, string, string | undefined];
      if (gauge.length !== 5) fail(`게이지가 5칸이 아닙니다: ${line}`);
      const value = [...gauge].reduce((sum, ch) => sum + (ch === "●" ? 1 : ch === "◐" ? 0.5 : 0), 0);
      return note ? { label, value, note } : { label, value };
    }
    // 서술형 (와인 심화형 노즈/팔레트/피니시)
    const t = line.match(/^[·•]?\s*([^:]+?)\s*:\s*(.+)$/);
    if (!t) fail(`데이터시트 항목을 읽지 못했습니다: ${line}`);
    return { label: t![1]!, text: t![2]! };
  });
  const gauges = items.filter((i) => i.value !== undefined).length;
  if (gauges !== 0 && gauges !== items.length) fail(`게이지형과 서술형 항목이 섞여 있습니다: ${title}`);
  return { title, kind: gauges > 0 ? "gauge" : "text", items };
}

// 제품 섹션 머리: (이모지) N) 별명: "제품명 (English)" — 예전 글에만 있습니다
const PRODUCT_HEADING = /^\S+\s+\d+[.)]\s*(.+?)\s*:\s*["“](.+?)["”]$/;
const VERDICT = /^술몽['’]s 한줄평\s*:\s*/;
const unquote = (s: string) => s.replace(/^["“]\s*/, "").replace(/\s*["”]$/, "");

function readProduct(before: Component[], datasheet: Datasheet, fail: (msg: string) => never): Product {
  const paragraphs = before.flatMap((c) => (c.type === "text" ? c.paragraphs : []));
  const heading = paragraphs[0]?.match(PRODUCT_HEADING);
  const verdictLine = paragraphs.find((p) => VERDICT.test(p));

  // 머리에 제품명이 있으면 영문 병기 괄호를 떼고 씁니다. 없으면 데이터시트 제목에서 가져옵니다
  const name = heading
    ? heading[2]!.replace(/\s*\([^)]*[A-Za-z][^)]*\)\s*$/, "")
    : datasheet.title
        .replace(/^술몽 데이터시트\s*:\s*/, "")
        .replace(/\s*(체크리스트|지수)$/, "")
        .trim();
  if (!name) fail(`제품명을 찾지 못했습니다: ${datasheet.title}`);

  // 예전 글은 제품 머리 바로 다음 문단이 따옴표로 감싼 포지셔닝 한 줄입니다
  const positioning = heading && /^["“].*["”]$/.test(paragraphs[1] ?? "") ? unquote(paragraphs[1]!) : undefined;
  return {
    name,
    ...(heading && { nickname: heading[1]! }),
    ...(positioning && { positioning }),
    ...(verdictLine && { verdict: unquote(verdictLine.replace(VERDICT, "")) }),
    datasheet,
  };
}

// 💡 술몽의 ~ 꿀팁 / 술몽이 제안하는 ~ 레시피. 도입부의 "💡 0)" 은 제외됩니다
function readTip(section: Component[]): { title: string; bullets: string[] }[] {
  const paragraphs = section.flatMap((c) => (c.type === "text" ? c.paragraphs : []));
  const head = paragraphs[0];
  if (!head || !/💡\s*술몽/.test(head)) return [];
  const body = paragraphs.slice(1);
  const bullets = body.filter((p) => /^[·•]/.test(p)).map((p) => p.replace(/^[·•]\s*/, ""));
  // 불릿 기호가 없는 예전 글은 본문 문단을 그대로 씁니다
  return [{ title: head.replace(/^.*?💡\s*/, ""), bullets: bullets.length > 0 ? bullets : body }];
}

function readHashtags(components: Component[]): string[] {
  const line = components
    .flatMap((c) => ("paragraphs" in c ? c.paragraphs : []))
    .findLast((p) => p.startsWith("#"));
  return line ? [...line.matchAll(/#([^\s#]+)/g)].map((m) => m[1]!) : [];
}

function readShoppingLinks(components: Component[]): ShoppingLink[] {
  const seen = new Set<string>();
  return components.flatMap((c) => {
    if (c.type !== "oglink" || !c.url.startsWith("https://naver.me/") || seen.has(c.url)) return [];
    seen.add(c.url);
    return [{ url: c.url, ...(c.title && { label: c.title }), ...(c.thumbnail && { ogImage: c.thumbnail }) }];
  });
}
