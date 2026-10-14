// 글 이미지를 library/_inbox/<글번호>/ 로 내려받습니다. 분류 전 임시 보관소이며 영상에는 쓰지 않습니다.
// 사용법: node scripts/collect-images.ts [글번호...]  (생략하면 fixtures/index.json 의 글)
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fetchPostHtml, parseImages, parsePost, ParseError } from "../packages/ingest/src/index.ts";

const ROOT = join(import.meta.dirname, "..");
const ids = process.argv.slice(2).length > 0
  ? process.argv.slice(2)
  : (JSON.parse(await readFile(join(ROOT, "fixtures/index.json"), "utf8")) as { posts: { postId: string }[] }).posts.map((p) => p.postId);

for (const postId of ids) {
  const html = await fetchPostHtml(postId, join(ROOT, "posts"));
  // 클립 대상이 아닌 글(데이터시트 없음)도 금지 이미지를 찾으려면 이미지는 받아야 합니다
  let post: ReturnType<typeof parsePost> | undefined;
  try {
    post = parsePost(html);
  } catch (e) {
    if (!(e instanceof ParseError)) throw e;
    console.warn(`  파싱 실패, 이미지만 받습니다: ${e.message}`);
  }
  const title = post?.title ?? html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? "";
  const dir = join(ROOT, "library/_inbox", postId);
  await mkdir(dir, { recursive: true });

  // 판매처 이미지는 상품 태그를 다는 전통주 글에서만 씁니다 (위스키·와인 링크는 용품)
  const targets = [
    ...parseImages(html).map((im, i) => ({ name: `img-${String(i + 1).padStart(2, "0")}`, origin: im.url, caption: im.alt })),
    ...(post?.category === "traditional"
      ? post.shoppingLinks.flatMap((l, i) => (l.ogImage ? [{ name: `shop-${String(i + 1).padStart(2, "0")}`, origin: l.ogImage, caption: l.label }] : []))
      : []),
  ];

  const manifest = [];
  for (const t of targets) {
    const ext = t.origin.match(/\.(jpe?g|png|webp|gif)(?:$|\?)/i)?.[1]?.toLowerCase() ?? "jpg";
    const file = join(dir, `${t.name}.${ext}`);
    if (!existsSync(file)) {
      // mblogthumb 는 ?type 없이 404 이고 type 을 붙이면 966px 로 줄어듭니다. blogfiles 호스트가 원본 크기입니다
      const res = await fetch(t.origin.replace("//mblogthumb-phinf.pstatic.net/", "//blogfiles.pstatic.net/"));
      if (!res.ok) throw new Error(`${t.origin} 응답 ${res.status}`);
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      await new Promise((r) => setTimeout(r, 500));
    }
    const sha256 = createHash("sha256").update(await readFile(file)).digest("hex");
    manifest.push({ file: `${t.name}.${ext}`, origin: t.origin, caption: t.caption ?? null, sha256 });
  }
  await writeFile(join(dir, "manifest.json"), JSON.stringify({ postId, title, category: post?.category ?? null, products: post?.products.map((p) => p.name) ?? [], images: manifest }, null, 2));
  console.log(postId, title, `${manifest.length}장`);
}
