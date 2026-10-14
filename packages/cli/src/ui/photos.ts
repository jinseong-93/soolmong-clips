// 사진 확인 화면 — _inbox 사진에 사람이 고른 종류를 받아 library 등록 계획(복사 경로·index·blocked 항목)을 만듭니다. 파일을 읽지 않는 순수 함수만 둡니다.
import type { BlockedList, Category, LibraryImage, LibraryIndex } from "@soolmong/schema";

export type InboxImage = { file: string; origin: string; caption: string | null; sha256: string };
// scripts/collect-images.ts 가 쓰는 manifest.json. products 는 2026-10-14 부터 들어갑니다
export type InboxManifest = { postId: string; title: string; category: Category | null; products?: string[]; images: InboxImage[] };
// 고르지 않은 사진(건너뛰기)은 choices 에 넣지 않습니다
export type PhotoChoice = { file: string; kind: "photo" | "mood" | "shopping" | "block"; product?: string; reason?: string };
export type Size = { width: number; height: number };

const DIR = { photo: "photos", mood: "mood", shopping: "shopping" } as const;

// collect-images 가 받는 형식(png·jpeg·gif·webp)의 헤더에서 가로·세로를 읽습니다
export function imageSize(b: Buffer): Size {
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.toString("ascii", 0, 4) === "GIF8") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    // SOF 마커(C0~CF, 단 C4·C8·CC 제외)에 크기가 있습니다
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) break;
      const marker = b[i + 1]!;
      if (marker === 0xff) { i++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  throw new Error("이미지 크기를 읽지 못했습니다 (png·jpeg·gif·webp 만 지원)");
}

export type InboxState = { state: "new" } | { state: "registered"; kind: LibraryImage["kind"] } | { state: "blocked"; reason: string };

export function inboxState(img: InboxImage, index: LibraryIndex, blocked: BlockedList): InboxState {
  const b = blocked.images.find((x) => x.sha256 === img.sha256);
  if (b) return { state: "blocked", reason: b.reason };
  const r = index.images.find((x) => x.sha256 === img.sha256);
  return r ? { state: "registered", kind: r.kind } : { state: "new" };
}

export type Registration = { copies: { from: string; to: string }[]; index: LibraryIndex; blocked: BlockedList };

// sizes: 등록할(금지 제외) 사진의 크기. 잘못된 선택은 아무것도 쓰지 않도록 전부 검사한 뒤 결과를 돌려줍니다
export function planRegistration(m: InboxManifest, choices: PhotoChoice[], index: LibraryIndex, blocked: BlockedList, sizes: Record<string, Size>): Registration {
  const out: Registration = { copies: [], index: { ...index, images: [...index.images] }, blocked: { ...blocked, images: [...blocked.images] } };
  const seen = new Set<string>();
  for (const c of choices) {
    const img = m.images.find((i) => i.file === c.file);
    if (!img) throw new Error(`${c.file}: 받은 사진 목록에 없습니다`);
    if (seen.has(c.file)) throw new Error(`${c.file}: 두 번 골랐습니다`);
    seen.add(c.file);
    if (inboxState(img, out.index, out.blocked).state !== "new") throw new Error(`${c.file}: 이미 등록했거나 금지한 사진입니다`);

    if (c.kind === "block") {
      const reason = c.reason?.trim();
      if (!reason) throw new Error(`${c.file}: 금지 이유를 적어 주세요`);
      out.blocked.images.push({ sha256: img.sha256, origin: img.origin, postId: m.postId, reason });
      continue;
    }
    const isShop = c.file.startsWith("shop-");
    if (c.kind === "shopping" ? !isShop : isShop) throw new Error(`${c.file}: 판매처 이미지는 판매처 사진(shop-)에만 고를 수 있습니다`);
    if (!m.category) throw new Error("글을 파싱하지 못해 카테고리를 모릅니다. 영상 대상 글이 아닙니다");
    if (c.kind === "shopping" && m.category !== "traditional") throw new Error(`${c.file}: 판매처 이미지는 전통주 글에만 씁니다`);
    const product = c.product?.trim();
    if (c.kind !== "mood" && !product) throw new Error(`${c.file}: 제품명을 적어 주세요`);
    const size = sizes[c.file];
    if (!size) throw new Error(`${c.file}: 이미지 크기가 없습니다`);

    // 같은 제품이 이미 있으면 그 폴더, 없으면 글번호 폴더 (영문 slug 는 화면에서 정할 수 없음, context-notes 2026-10-14)
    const same = out.index.images.find((i) => i.kind === c.kind && i.product === product);
    const folder = c.kind === "mood" ? m.category : same ? same.file.split("/")[2]! : m.postId;
    const to = `library/${DIR[c.kind]}/${folder}/${m.postId}-${c.file.replace(/^img-/, "")}`;
    if (out.index.images.some((i) => i.file === to)) throw new Error(`${to}: 같은 경로의 사진이 이미 있습니다`);

    out.copies.push({ from: c.file, to });
    out.index.images.push({
      file: to, kind: c.kind, postId: m.postId, category: m.category,
      ...(c.kind === "mood" ? {} : { product }),
      ...size, tags: [], status: "ok", origin: img.origin, sha256: img.sha256,
    });
  }
  return out;
}
