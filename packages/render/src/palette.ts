// 컬러 팔레트. 3안은 Studio 비교용 임시안이며, 사용자가 하나를 고르면 나머지는 지웁니다.
export type Palette = {
  bg: string;
  surface: string; // 카드·칩 배경
  text: string;
  sub: string; // 보조 글자
  accent: string; // 게이지·하이라이트·진행 바
  track: string; // 빈 게이지·진행 바 바탕
};

export const PALETTES = {
  bamsul: { bg: "#14161F", surface: "#1E212D", text: "#F4EDE1", sub: "#A9A49A", accent: "#E0A458", track: "#3A3D4A" },
  hanji: { bg: "#F5EFE6", surface: "#FFFFFF", text: "#2B2622", sub: "#7A7068", accent: "#B23A3A", track: "#D9CFC1" },
  bottlegreen: { bg: "#12201B", surface: "#1A2C25", text: "#EDE9DF", sub: "#A3ADA4", accent: "#C9A227", track: "#34463E" },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;
