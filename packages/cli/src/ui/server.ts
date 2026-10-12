// clip ui — 로컬 전용(127.0.0.1) 대시보드 서버. 글 목록·제작 상태·영상 미리보기·clip make 실행·업로드 기록.
import { execFile, spawn } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { EXPORT_DIR, exportFiles } from "../export.ts";
import { startStage } from "../stages.ts";
import { isPlatform, parseUploadMd, PLATFORMS, setUpload, type PostEntry, type UploadRecord } from "./data.ts";

const ROOT = join(import.meta.dirname, "../../../..");
const PORT = 4321;
const UPLOADS = join(ROOT, "docs/uploads.json");
const VIDEOS = { naver: "out.mp4", sns: "sns/out.mp4" } as const;
const MAX_LOG = 500;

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
    startMake(post[1]!);
    json(res, 202, { ok: true });
  } else if (req.method === "POST" && post?.[2] === "/reveal") {
    const variant = (await readBody(req)).variant;
    if (variant !== "naver" && variant !== "sns") return json(res, 400, { error: "variant 는 naver | sns" });
    const original = join(jobDir(post[1]!), VIDEOS[variant]);
    if (!existsSync(original)) return json(res, 404, { error: "영상 파일이 없습니다" });
    // 이름 붙은 업로드용 사본(jobs/_업로드/)이 있으면 그쪽을 엽니다. 유튜브는 파일 이름을 기본 제목으로 씁니다
    const name = (await readJson<{ products: { name: string }[] }>(join(jobDir(post[1]!), "post.json"), { products: [] })).products[0]?.name;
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
