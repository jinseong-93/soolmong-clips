// 컬러 팔레트 "밤술". 2026-10-10 3안 비교 후 사용자가 고정. 색을 임의로 추가하지 않습니다.
export type Palette = {
  bg: string;
  surface: string; // 카드·칩 배경
  text: string;
  sub: string; // 보조 글자
  accent: string; // 게이지·하이라이트·진행 바
  track: string; // 빈 게이지·진행 바 바탕
};

export const PALETTE: Palette = { bg: "#14161F", surface: "#1E212D", text: "#F4EDE1", sub: "#A9A49A", accent: "#E0A458", track: "#3A3D4A" };
