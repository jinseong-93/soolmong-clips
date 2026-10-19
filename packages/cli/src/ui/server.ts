// clip ui — 로컬 전용(127.0.0.1) 대시보드 서버. 글 목록·제작 상태·사진 확인·영상 미리보기·clip make 실행·업로드 기록.
import { execFile, spawn } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { BlockedList, LibraryIndex } from "@soolmong/schema";
import { clipName, EXPORT_DIR, exportFiles } from "../export.ts";
import { startStage } from "../stages.ts";
import { isPlatform, parseUploadMd, PLATFORMS, setUpload, type PostEntry, type UploadRecord } from "./data.ts";
import { imageSize, inboxState, planRegistration, type InboxManifest, type PhotoChoice } from "./photos.ts";
import { suggestPhotos, type Review } from "./suggest.ts";

const ROOT = join(import.meta.dirname, "../../../..");
const PORT = 4321;
const UPLOADS = join(ROOT, "docs/uploads.json");
const VIDEOS = { naver: "out.mp4", sns: "sns/out.mp4" } as const;
const MAX_LOG = 500;
const INDEX = join(ROOT, "library/index.json");
const BLOCKED = join(ROOT, "library/blocked.json");
const IMAGE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

type Run = { running: boolean; log: string[]; exitCode: number | null };
const runs = new Map<string, Run>();

const jobDir = (id: string) => join(ROOT, "jobs", id);
const readJson = async <T>(p: string, fallback: T): Promise<T> => (existsSync(p) ? JSON.parse(await readFile(p, "utf8")) : fallback);
const readUploads = () => readJson<UploadRecord[]>(UPLOADS, []);

// none: 산출물 없음, partial: 일부 단계만, done: clip make 가 완료로 보는 상태
function jobState(id: string): "none" | "partial" | "done" {
  if (!existsSync(join(jobDir(id), "post.json"))) return "none";
  return startStage(jobDir(id)) === null ? "done" : "partial";
}

async function productCount(id: string): Promise<number | null> {
  const post = await readJson<{ products?: unknown[] } | null>(join(jobDir(id), "post.json"), null);
  return post?.products?.length ?? null;
}

async function listPosts() {
  const { posts } = await readJson<{ posts: PostEntry[] }>(join(ROOT, "posts/index.json"), { posts: [] });
  const uploads = await readUploads();
  return Promise.all(posts.map(async (p) => ({
    ...p,
    state: jobState(p.postId),
    products: await productCount(p.postId),
    running: runs.get(p.postId)?.running ?? false,
    failed: Boolean(runs.get(p.postId)?.exitCode),
    uploaded: uploads.filter((u) => u.postId === p.postId).map((u) => u.platform),
  })));
}

async function postDetail(id: string) {
  const uploadMd = join(jobDir(id), "upload.md");
  return {
    state: jobState(id),
    products: await productCount(id),
    videos: Object.fromEntries(Object.entries(VIDEOS).map(([k, f]) => [k, existsSync(join(jobDir(id), f))])),
    sections: existsSync(uploadMd) ? parseUploadMd(await readFile(uploadMd, "utf8")) : {},
    uploads: (await readUploads()).filter((u) => u.postId === id),
    run: runs.get(id) ?? null,
  };
}

const inboxDir = (id: string) => join(ROOT, "library/_inbox", id);
const readManifest = (id: string) => readJson<InboxManifest | null>(join(inboxDir(id), "manifest.json"), null);
const readLibrary = async () => ({
  index: LibraryIndex.parse(JSON.parse(await readFile(INDEX, "utf8"))),
  blocked: BlockedList.parse(JSON.parse(await readFile(BLOCKED, "utf8"))),
});

const reviewFile = (id: string) => join(inboxDir(id), "review.json");
const readReview = (id: string) => readJson<Review>(reviewFile(id), { reviewed: false, suggestions: [] });
const writeReview = (id: string, r: Review) => writeFile(reviewFile(id), JSON.stringify(r, null, 2) + "\n");
const productNames = async (id: string, m: InboxManifest) =>
  m.products ?? (await readJson<{ products: { name: string }[] } | null>(join(jobDir(id), "post.json"), null))?.products.map((p) => p.name) ?? [];

// 확인 전(등록·금지 안 됨) 사진 중 아직 제안이 없는 것만 Claude 에 보냅니다. 실패해도 사진 카드는 제안 없이 보여 줍니다
async function ensureSuggestions(id: string): Promise<void> {
  const m = await readManifest(id);
  if (!m) return;
  const { index, blocked } = await readLibrary();
  const review = await readReview(id);
  const todo = m.images.filter((img) => inboxState(img, index, blocked).state === "new" && !review.suggestions.some((s) => s.file === img.file)).map((i) => i.file);
  if (todo.length === 0) return;
  try {
    const next = await suggestPhotos(m, await productNames(id, m), todo);
    await writeReview(id, { reviewed: review.reviewed, suggestions: [...review.suggestions, ...next] });
  } catch (e) {
    await writeReview(id, { ...review, error: (e as Error).message });
  }
}

// 영상 만들기 전 사진 준비. 사진을 받고, 확인 전 사진이 있으면 제안을 만들고 멈춥니다 (context-notes 2026-10-19)
async function photosReady(id: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!(await readManifest(id))) {
    const { code, log } = await collectPhotos(id);
    if (code !== 0) return { ok: false, status: 500, error: `사진을 받지 못했습니다\n${log}` };
  }
  const m = (await readManifest(id))!;
  const { index, blocked } = await readLibrary();
  const pending = m.images.filter((img) => inboxState(img, index, blocked).state === "new" && existsSync(join(inboxDir(id), img.file)));
  if (pending.length === 0 || (await readReview(id)).reviewed) return { ok: true };
  await ensureSuggestions(id);
  return { ok: false, status: 409, error: `이 글 사진 ${pending.length}장을 먼저 확인하세요. 사진 카드에서 확인 후 "등록하고 영상 만들기" 를 누르세요` };
}

// _inbox 파일이 없으면(등록하며 옮긴 예전 사진) library 에 등록된 사본을 씁니다
function photoFile(id: string, sha256: string, file: string, index: LibraryIndex): string | null {
  const inboxFile = join(inboxDir(id), file);
  if (existsSync(inboxFile)) return inboxFile;
  const lib = index.images.find((i) => i.sha256 === sha256);
  return lib && existsSync(join(ROOT, lib.file)) ? join(ROOT, lib.file) : null;
}

// _inbox 에 받아 둔 사진과 각 사진의 등록 상태. 제품명은 manifest 에 없으면(10-14 이전에 받은 글) post.json 에서 읽습니다
async function photoDetail(id: string) {
  const m = await readManifest(id);
  if (!m) return { collected: false, category: null, products: [], images: [], reviewed: false, suggestions: [] };
  const { index, blocked } = await readLibrary();
  const review = await readReview(id);
  return {
    collected: true,
    category: m.category,
    products: await productNames(id, m),
    reviewed: review.reviewed,
    suggestions: review.suggestions,
    suggestError: review.error ?? null,
    images: m.images.map((img) => ({ ...img, ...inboxState(img, index, blocked), missing: !photoFile(id, img.sha256, img.file, index) })),
  };
}

// 사진 파일을 library/ 로 복사한 뒤 index.json·blocked.json 을 씁니다
async function registerPhotos(id: string, choices: PhotoChoice[]): Promise<number> {
  const m = await readManifest(id);
  if (!m) throw new Error("사진을 먼저 가져오세요");
  const { index, blocked } = await readLibrary();
  // manifest 에 있는 파일만 읽습니다. 나머지는 planRegistration 이 거부합니다
  const sizes = Object.fromEntries(await Promise.all(choices.filter((c) => c.kind !== "block" && m.images.some((i) => i.file === c.file))
    .map(async (c) => {
      const file = join(inboxDir(id), c.file);
      if (!existsSync(file)) throw new Error(`${c.file}: 사진 파일이 없습니다. 다시 가져오기를 누르세요`);
      return [c.file, imageSize(await readFile(file))] as const;
    })));
  const plan = planRegistration(m, choices, index, blocked, sizes);
  for (const c of plan.copies) {
    await mkdir(dirname(join(ROOT, c.to)), { recursive: true });
    await copyFile(join(inboxDir(id), c.from), join(ROOT, c.to));
  }
  await writeFile(INDEX, JSON.stringify(LibraryIndex.parse(plan.index), null, 2) + "\n");
  await writeFile(BLOCKED, JSON.stringify(BlockedList.parse(plan.blocked), null, 2) + "\n");
  // 고르지 않은 사진(건너뛰기)까지 확인한 것으로 남깁니다
  await writeReview(id, { ...(await readReview(id)), reviewed: true });
  return choices.length;
}

// 블로그 사진을 library/_inbox/<글번호>/ 로 받습니다. 받은 파일은 다시 받지 않습니다
function collectPhotos(id: string): Promise<{ code: number | null; log: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["scripts/collect-images.ts", id], { cwd: ROOT });
    let log = "";
    child.stdout.on("data", (c: Buffer) => (log += c));
    child.stderr.on("data", (c: Buffer) => (log += c));
    child.on("close", (code) => resolve({ code, log: log.slice(-2000) }));
  });
}

// render 단계가 이벤트 루프를 막으므로 make() 를 직접 부르지 않고 clip make 를 자식 프로세스로 돌립니다
function startMake(id: string): void {
  const run: Run = { running: true, log: [], exitCode: null };
  runs.set(id, run);
  const child = spawn(process.execPath, ["--env-file-if-exists=.env", "packages/cli/src/main.ts", "make", id], { cwd: ROOT });
  const push = (chunk: Buffer) => {
    run.log.push(...chunk.toString().split(/\r?\n|\r/).filter(Boolean));
    if (run.log.length > MAX_LOG) run.log.splice(0, run.log.length - MAX_LOG);
  };
  child.stdout.on("data", push);
  child.stderr.on("data", push);
  child.on("close", (code) => Object.assign(run, { running: false, exitCode: code }));
}

// <video> 탐색에 Range 요청이 필요합니다
async function sendVideo(req: IncomingMessage, res: ServerResponse, file: string): Promise<void> {
  const { size } = await stat(file);
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (!m) {
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": size, "Accept-Ranges": "bytes" });
    createReadStream(file).pipe(res);
    return;
  }
  const start = m[1] ? Number(m[1]) : size - Number(m[2]);
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  res.writeHead(206, { "Content-Type": "video/mp4", "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes" });
  createReadStream(file, { start, end }).pipe(res);
}

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
};

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  let s = "";
  for await (const chunk of req) s += chunk;
  return s ? JSON.parse(s) : {};
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  const post = /^\/api\/posts\/(\d+)(\/\w+)?$/.exec(pathname);
  const media = /^\/media\/(\d+)\/(naver|sns)$/.exec(pathname);
  const inbox = /^\/inbox\/(\d+)\/((?:img|shop)-\d+\.(png|jpe?g|webp|gif))$/.exec(pathname);

  if (req.method === "GET" && pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(await readFile(join(import.meta.dirname, "index.html")));
  } else if (req.method === "GET" && pathname === "/api/posts") {
    json(res, 200, { posts: await listPosts(), platforms: PLATFORMS });
  } else if (req.method === "GET" && post && !post[2]) {
    json(res, 200, await postDetail(post[1]!));
  } else if (req.method === "POST" && post?.[2] === "/make") {
    const busy = [...runs].find(([, r]) => r.running);
    if (busy) return json(res, 409, { error: `${busy[0]} 를 만드는 중입니다. 한 번에 하나만 만듭니다` });
    const ready = await photosReady(post[1]!);
    if (!ready.ok) return json(res, ready.status, { error: ready.error, needsReview: ready.status === 409 });
    startMake(post[1]!);
    json(res, 202, { ok: true });
  } else if (req.method === "POST" && post?.[2] === "/reveal") {
    const variant = (await readBody(req)).variant;
    if (variant !== "naver" && variant !== "sns") return json(res, 400, { error: "variant 는 naver | sns" });
    const original = join(jobDir(post[1]!), VIDEOS[variant]);
    if (!existsSync(original)) return json(res, 404, { error: "영상 파일이 없습니다" });
    // 이름 붙은 업로드용 사본(jobs/_업로드/)이 있으면 그쪽을 엽니다. 유튜브는 파일 이름을 기본 제목으로 씁니다
    const parsed = await readJson<{ products: { name: string }[] }>(join(jobDir(post[1]!), "post.json"), { products: [] });
    const name = parsed.products.length ? clipName(parsed) : undefined;
    const copy = name ? exportFiles(name).find((f) => f.from === VIDEOS[variant]) : undefined;
    const file = copy && existsSync(join(ROOT, "jobs", EXPORT_DIR, copy.to)) ? join(ROOT, "jobs", EXPORT_DIR, copy.to) : original;
    execFile("open", ["-R", file]); // macOS Finder 에서 파일 선택
    json(res, 200, { ok: true });
  } else if (req.method === "POST" && post?.[2] === "/upload") {
    const { platform, url } = await readBody(req);
    if (typeof platform !== "string" || !isPlatform(platform)) return json(res, 400, { error: "모르는 플랫폼입니다" });
    if (typeof url !== "string" || (url && !/^https:\/\//.test(url))) return json(res, 400, { error: "링크는 https:// 로 시작해야 합니다" });
    const next = setUpload(await readUploads(), { postId: post[1]!, platform, url, date: new Date().toISOString().slice(0, 10) });
    await writeFile(UPLOADS, JSON.stringify(next, null, 2) + "\n");
    json(res, 200, { ok: true });
  } else if (req.method === "GET" && post?.[2] === "/photos") {
    json(res, 200, await photoDetail(post[1]!));
  } else if (req.method === "POST" && post?.[2] === "/collect") {
    const { code, log } = await collectPhotos(post[1]!);
    if (code !== 0) return json(res, 500, { error: `사진을 받지 못했습니다\n${log}` });
    await ensureSuggestions(post[1]!);
    json(res, 200, { ok: true });
  } else if (req.method === "POST" && post?.[2] === "/photos") {
    const { choices } = await readBody(req);
    // 빈 목록 = 전부 건너뛰고 확인 완료
    if (!Array.isArray(choices)) return json(res, 400, { error: "choices 는 목록이어야 합니다" });
    try {
      json(res, 200, { registered: await registerPhotos(post[1]!, choices as PhotoChoice[]) });
    } catch (e) {
      json(res, 400, { error: (e as Error).message });
    }
  } else if (req.method === "GET" && inbox) {
    const img = (await readManifest(inbox[1]!))?.images.find((i) => i.file === inbox[2]);
    const file = img && photoFile(inbox[1]!, img.sha256, img.file, (await readLibrary()).index);
    if (!file) return json(res, 404, { error: "사진 파일이 없습니다" });
    res.writeHead(200, { "Content-Type": IMAGE_TYPES[inbox[3]!]! });
    createReadStream(file).pipe(res);
  } else if (req.method === "GET" && media) {
    const file = join(jobDir(media[1]!), VIDEOS[media[2] as keyof typeof VIDEOS]);
    if (!existsSync(file)) return json(res, 404, { error: "영상 파일이 없습니다" });
    await sendVideo(req, res, file);
  } else {
    json(res, 404, { error: "not found" });
  }
}

export function startUi(): void {
  createServer((req, res) => {
    handle(req, res).catch((e) => json(res, 500, { error: (e as Error).message }));
  }).listen(PORT, "127.0.0.1", () => console.log(`술몽쇼츠 대시보드: http://localhost:${PORT}`));
}
