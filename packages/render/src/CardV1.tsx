// card-v1 템플릿. 장면(훅·제품·데이터시트·한줄평·CTA, list 의 제품 카드) + 단어 하이라이트 자막 + 하단 진행 바.
import { Audio } from "@remotion/media";
import type { ImageSlot, RenderProps, RenderScene, Scene, Word } from "@soolmong/schema";
import { type CSSProperties, Fragment } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { PALETTE, type Palette } from "./palette.ts";

export type CardV1Props = {
  postId: string;
  variant?: "sns"; // 상품 태그 클립의 SNS 버전 → jobs/<글번호>/sns/
  data?: RenderProps; // calculateMetadata 가 채웁니다
};

const FONT = "Pretendard, sans-serif";
const SIDE = 96; // 좌우 안전 여백
const CAPTION_TOP = 1300; // 자막 영역 시작. 장면 내용은 이 위에 둡니다

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.16, 1, 0.3, 1);

export const CardV1 = ({ data }: CardV1Props) => {
  const { fps } = useVideoConfig();
  if (!data) return null;
  const p = PALETTE;
  // 상품 태그 클립(네이버 버전)은 처음·끝 장면에 경제적 이해관계를 표시합니다 (공정위 추천·보증 심사지침, context-notes 2026-10-12)
  const disclose = data.scenes.some((rs) => rs.scene.kind === "cta" && rs.scene.variant === "shopping");
  return (
    <AbsoluteFill style={{ backgroundColor: p.bg, fontFamily: FONT, color: p.text }}>
      {data.scenes.map((rs) => (
        <Sequence key={rs.scene.id} name={rs.scene.kind} from={rs.startFrame} durationInFrames={rs.durationFrames} premountFor={fps}>
          <SceneFrame rs={rs} p={p} disclose={disclose && (rs.scene.kind === "hook" || rs.scene.kind === "cta")} />
        </Sequence>
      ))}
      <ProgressBar p={p} />
      <Audio src={staticFile(data.audioSrc)} />
    </AbsoluteFill>
  );
};

// 장면 하나: 진입·퇴장 전환 + 내용 + 자막
const SceneFrame = ({ rs, p, disclose }: { rs: RenderScene; p: Palette; disclose: boolean }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 12 });
  const exit = interpolate(frame, [rs.durationFrames - 6, rs.durationFrames], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: Math.min(enter, exit) }}>
      <SceneBody rs={rs} p={p} enter={enter} />
      {disclose ? <Disclosure p={p} /> : null}
      <Captions words={rs.words} startFrame={rs.startFrame} p={p} />
    </AbsoluteFill>
  );
};

const SceneBody = ({ rs, p, enter }: { rs: RenderScene; p: Palette; enter: number }) => {
  const s = rs.scene;
  const lift: CSSProperties = { translate: `0px ${(1 - enter) * 80}px` };
  switch (s.kind) {
    case "hook":
      return <Hook s={s} p={p} durationFrames={rs.durationFrames} />;
    case "product":
      return <Product s={s} p={p} durationFrames={rs.durationFrames} lift={lift} />;
    case "datasheet":
      return <Datasheet s={s} p={p} rs={rs} lift={lift} />;
    case "verdict":
      return <Verdict s={s} p={p} lift={lift} />;
    case "cta":
      return <Cta s={s} p={p} lift={lift} />;
    case "pick":
      return <Pick s={s} p={p} durationFrames={rs.durationFrames} lift={lift} />;
  }
};

type SceneOf<K extends Scene["kind"]> = Extract<Scene, { kind: K }>;

// 줌·패닝. 실물 사진은 이 움직임만 씁니다 (AI image-to-video 금지)
const motionStyle = (motion: ImageSlot["motion"], t: number): CSSProperties => {
  switch (motion) {
    case "zoom-in":
      return { scale: String(interpolate(t, [0, 1], [1.0, 1.12])) };
    case "zoom-out":
      return { scale: String(interpolate(t, [0, 1], [1.12, 1.0])) };
    case "pan-left":
      return { scale: "1.15", translate: `${interpolate(t, [0, 1], [4, -4])}% 0%` };
    case "pan-right":
      return { scale: "1.15", translate: `${interpolate(t, [0, 1], [-4, 4])}% 0%` };
    case "static":
      return {};
  }
};

// AI 무드컷은 오른쪽 아래 워터마크(✦)를 지우면 안 되므로, 그 모서리를 고정점으로 두고 패닝 대신 줌만 씁니다
const MovingImage = ({ slot, durationFrames, style }: { slot: ImageSlot; durationFrames: number; style?: CSSProperties }) => {
  const frame = useCurrentFrame();
  if (!slot.ref) return null;
  const t = interpolate(frame, [0, durationFrames], [0, 1], clamp);
  const mood = slot.source === "mood";
  const motion = mood && slot.motion.startsWith("pan") ? "zoom-out" : slot.motion;
  const anchor: CSSProperties = mood ? { objectPosition: "right bottom", transformOrigin: "right bottom" } : {};
  return (
    <Img
      src={staticFile(slot.ref)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...anchor, ...motionStyle(motion, t), ...style }}
    />
  );
};

// 사진 위 글자를 읽히게 하는 덮개. 팔레트 배경색을 반투명으로 씁니다
const Scrim = ({ p, strength }: { p: Palette; strength: number }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, ${p.bg}${alpha(strength * 0.6)} 0%, ${p.bg}${alpha(strength)} 100%)` }} />
);
const alpha = (a: number) => Math.round(Math.min(1, a) * 255).toString(16).padStart(2, "0");

const Hook = ({ s, p, durationFrames }: { s: SceneOf<"hook">; p: Palette; durationFrames: number }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lines = s.headline.split("\n");
  return (
    <AbsoluteFill>
      {s.bg.source === "text_card" ? null : <MovingImage slot={s.bg} durationFrames={durationFrames} />}
      <Scrim p={p} strength={0.85} />
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: 560 }}>
        {lines.map((line, i) => {
          // 줄마다 0.25초 간격으로 순차 등장
          const t = spring({ frame: frame - i * Math.round(fps * 0.25), fps, config: { damping: 200 }, durationInFrames: 14 });
          return (
            <div key={i} style={{ fontSize: 104, fontWeight: 800, lineHeight: 1.22, letterSpacing: -2, opacity: t, translate: `0px ${(1 - t) * 50}px`, color: i === lines.length - 1 ? p.accent : p.text }}>
              {line}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Product = ({ s, p, durationFrames, lift }: { s: SceneOf<"product">; p: Palette; durationFrames: number; lift: CSSProperties }) => {
  const hasImage = s.image.source !== "text_card";
  return (
    <AbsoluteFill>
      {hasImage ? (
        <>
          {/* 3:4 원본은 흐린 배경 + 카드로 9:16 을 채웁니다 */}
          <MovingImage slot={{ ...s.image, motion: "static" }} durationFrames={durationFrames} style={{ filter: "blur(40px)", scale: "1.2" }} />
          <Scrim p={p} strength={0.75} />
        </>
      ) : null}
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: 150, ...lift }}>
        {hasImage ? (
          <div style={{ position: "relative", width: 600, height: 760, margin: "0 auto", borderRadius: 36, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}>
            <MovingImage slot={s.image} durationFrames={durationFrames} />
          </div>
        ) : null}
        <div style={{ marginTop: hasImage ? 56 : 380, textAlign: "center" }}>
          <div style={{ fontSize: 44, fontWeight: 600, color: p.accent }}>{s.nickname}</div>
          <div style={{ fontSize: 88, fontWeight: 800, letterSpacing: -2, marginTop: 12 }}>{s.name}</div>
          <div style={{ fontSize: 40, fontWeight: 400, color: p.sub, marginTop: 16 }}>{s.positioning}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Datasheet = ({ s, p, rs, lift }: { s: SceneOf<"datasheet">; p: Palette; rs: RenderScene; lift: CSSProperties }) => {
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: 330, ...lift }}>
        <div style={{ fontSize: 48, fontWeight: 700, color: p.accent }}>📝 술몽 데이터시트</div>
        <div style={{ marginTop: 56, display: "flex", flexDirection: "column", gap: 44 }}>
          {s.items.map((item, i) => (
            <GaugeRow key={item.label} label={item.label} value={item.value} text={item.text} cue={rs.cueFrames[`gauge:${i}`]} startFrame={rs.startFrame} p={p} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// 게이지 한 줄. cue 프레임에 채워지기 시작합니다. cue 가 없으면 장면 시작에 채웁니다
const GaugeRow = (props: { label: string; value: number | undefined; text: string | undefined; cue: number | undefined; startFrame: number; p: Palette }) => {
  const { label, value, text, cue, startFrame, p } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = frame - ((cue ?? startFrame) - startFrame);
  const on = spring({ frame: local, fps, config: { damping: 200 }, durationInFrames: 10 });
  const fill = value === undefined ? 0 : interpolate(local, [0, 18], [0, value], { ...clamp, easing: ease });
  return (
    <div style={{ opacity: interpolate(on, [0, 1], [0.35, 1]) }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={{ fontSize: 52, fontWeight: 700 }}>{label}</div>
        <div style={{ fontSize: 52, fontWeight: 800, color: p.accent, opacity: on }}>{value ?? ""}</div>
      </div>
      {value === undefined ? (
        <div style={{ fontSize: 44, color: p.sub, marginTop: 12 }}>{text}</div>
      ) : (
        <div style={{ display: "flex", gap: 16, marginTop: 18 }}>
          {[0, 1, 2, 3, 4].map((d) => (
            <div key={d} style={{ position: "relative", flex: 1, height: 28, borderRadius: 14, backgroundColor: p.track, overflow: "hidden" }}>
              {/* 칸마다 0~1 로 채움. 0.5 는 반 칸 */}
              <div style={{ position: "absolute", inset: 0, width: `${Math.max(0, Math.min(1, fill - d)) * 100}%`, backgroundColor: p.accent }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// list 클립의 제품 카드. 번호·별명·제품명 + 데이터시트 게이지 전부. 게이지는 장면 시작 뒤 차례로 채워집니다
const Pick = ({ s, p, durationFrames, lift }: { s: SceneOf<"pick">; p: Palette; durationFrames: number; lift: CSSProperties }) => {
  const { fps } = useVideoConfig();
  const hasImage = s.image.source !== "text_card";
  return (
    <AbsoluteFill>
      {hasImage ? (
        <>
          <MovingImage slot={{ ...s.image, motion: "static" }} durationFrames={durationFrames} style={{ filter: "blur(40px)", scale: "1.2" }} />
          <Scrim p={p} strength={0.8} />
        </>
      ) : null}
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: hasImage ? 130 : 400, ...lift }}>
        {hasImage ? (
          <div style={{ position: "relative", width: 420, height: 520, margin: "0 auto 48px", borderRadius: 32, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}>
            <MovingImage slot={s.image} durationFrames={durationFrames} />
          </div>
        ) : null}
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ fontSize: 40, fontWeight: 800, color: p.bg, backgroundColor: p.accent, padding: "8px 24px", borderRadius: 999 }}>No.{s.rank}</div>
          <div style={{ fontSize: 42, fontWeight: 600, color: p.accent }}>{s.nickname}</div>
        </div>
        <div style={{ fontSize: 92, fontWeight: 800, letterSpacing: -2, marginTop: 20, wordBreak: "keep-all" }}>{s.name}</div>
        <div style={{ marginTop: hasImage ? 36 : 72, display: "flex", flexDirection: "column", gap: hasImage ? 22 : 36 }}>
          {s.items.map((item, i) => (
            <CompactGauge key={item.label} label={item.label} value={item.value} delay={Math.round(fps * (0.4 + i * 0.25))} p={p} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const CompactGauge = ({ label, value, delay, p }: { label: string; value: number; delay: number; p: Palette }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = frame - delay;
  const on = spring({ frame: local, fps, config: { damping: 200 }, durationInFrames: 10 });
  const fill = interpolate(local, [0, 18], [0, value], { ...clamp, easing: ease });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 28, opacity: interpolate(on, [0, 1], [0.35, 1]) }}>
      <div style={{ width: 230, fontSize: 44, fontWeight: 700 }}>{label}</div>
      <div style={{ flex: 1, display: "flex", gap: 12 }}>
        {[0, 1, 2, 3, 4].map((d) => (
          <div key={d} style={{ position: "relative", flex: 1, height: 24, borderRadius: 12, backgroundColor: p.track, overflow: "hidden" }}>
            <div style={{ position: "absolute", inset: 0, width: `${Math.max(0, Math.min(1, fill - d)) * 100}%`, backgroundColor: p.accent }} />
          </div>
        ))}
      </div>
      <div style={{ width: 90, textAlign: "right", fontSize: 48, fontWeight: 800, color: p.accent, opacity: on }}>{value}</div>
    </div>
  );
};

const Verdict = ({ s, p, lift }: { s: SceneOf<"verdict">; p: Palette; lift: CSSProperties }) => {
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: 420, ...lift }}>
        <div style={{ display: "inline-block", fontSize: 40, fontWeight: 700, color: p.bg, backgroundColor: p.accent, padding: "12px 28px", borderRadius: 999 }}>{s.label}</div>
        <div style={{ fontSize: 160, fontWeight: 800, color: p.accent, lineHeight: 1, marginTop: 40, height: 90 }}>“</div>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.3, letterSpacing: -1.5, wordBreak: "keep-all" }}>{s.text}</div>
      </div>
    </AbsoluteFill>
  );
};

const Cta = ({ s, p, lift }: { s: SceneOf<"cta">; p: Palette; lift: CSSProperties }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [top, bottom] =
    s.variant === "shopping" ? ["구매 링크는", "상품 태그에서"] : s.variant === "profile" ? ["자세한 이야기는", "프로필 링크에서"] : ["자세한 이야기는", "블로그에서"];
  // 화살표가 천천히 위아래로 움직입니다
  const bob = Math.sin((frame / fps) * Math.PI * 2) * 14;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: 560, textAlign: "center", ...lift }}>
        <div style={{ fontSize: 72, fontWeight: 700 }}>{top}</div>
        <div style={{ fontSize: 104, fontWeight: 800, color: p.accent, letterSpacing: -2, marginTop: 8 }}>{bottom}</div>
        {s.variant !== "shopping" ? <div style={{ fontSize: 44, color: p.sub, marginTop: 40 }}>네이버 블로그 · 술몽</div> : null}
        {/* 프로필 링크는 플랫폼마다 위치가 달라 화살표를 두지 않습니다 */}
        {s.variant !== "profile" ? <div style={{ fontSize: 96, color: p.accent, marginTop: 40, translate: `0px ${bob}px` }}>↓</div> : null}
      </div>
    </AbsoluteFill>
  );
};

// 대가성 표시. 업로드 설명 첫 줄의 공식 문구(cli/upload.ts DISCLOSURE)를 화면용으로 줄였습니다
const Disclosure = ({ p }: { p: Palette }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: 200, textAlign: "center" }}>
    <span style={{ fontSize: 36, fontWeight: 600, padding: "10px 24px", borderRadius: 999, backgroundColor: `${p.surface}${alpha(0.85)}`, color: p.text }}>
      <span style={{ color: p.accent, fontWeight: 800 }}>광고</span> · 쇼핑 커넥트 판매 수수료를 받습니다
    </span>
  </div>
);

// 단어 하이라이트 자막. 문장부호로 끝나는 단어에서 페이지를 나눕니다
const Captions = ({ words, startFrame, p }: { words: Word[]; startFrame: number; p: Palette }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = ((startFrame + frame) / fps) * 1000;
  const pages: Word[][] = [[]];
  for (const w of words) {
    pages.at(-1)!.push(w);
    if (/[,.?!]$/.test(w.text)) pages.push([]);
  }
  const filled = pages.filter((pg) => pg.length > 0);
  const page = filled.findLast((pg) => pg[0]!.startMs <= ms) ?? filled[0];
  if (!page) return null;
  return (
    <div style={{ position: "absolute", left: SIDE, right: SIDE, top: CAPTION_TOP, textAlign: "center", wordBreak: "keep-all" }}>
      <span style={{ display: "inline", fontSize: 60, fontWeight: 700, lineHeight: 1.45, padding: "6px 18px", borderRadius: 16, backgroundColor: `${p.bg}${alpha(0.72)}`, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>
        {page.map((w, i) => {
          const active = w.startMs <= ms && ms < w.endMs;
          const done = ms >= w.endMs;
          return (
            <Fragment key={i}>
              {i > 0 ? " " : ""}
              <span style={{ color: active ? p.accent : p.text, opacity: active || done ? 1 : 0.45 }}>{w.text}</span>
            </Fragment>
          );
        })}
      </span>
    </div>
  );
};

const ProgressBar = ({ p }: { p: Palette }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 12, backgroundColor: p.track }}>
      <div style={{ height: "100%", width: `${interpolate(frame, [0, durationInFrames - 1], [0, 100], clamp)}%`, backgroundColor: p.accent }} />
    </div>
  );
};
