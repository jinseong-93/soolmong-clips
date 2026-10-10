// PostData — 블로그 원문을 파싱한 결과(post.json). 사실의 원본이며 LLM 이 만들지 않습니다.
import { z } from "zod";

export const Category = z.enum(["whisky", "wine", "traditional"]);
export type Category = z.infer<typeof Category>;

// 게이지 값 = ● 개수 + ◐ 개수 × 0.5. 5칸이므로 0~5, 0.5 단위.
export const GaugeValue = z.number().min(0).max(5).multipleOf(0.5);

export const DatasheetItem = z
  .object({
    // 원문 항목명을 그대로 씁니다. 글마다 축 이름이 달라 enum 으로 묶지 않습니다.
    label: z.string().min(1),
    value: GaugeValue.optional(), // 게이지형
    text: z.string().min(1).optional(), // 서술형 (와인 심화형 노즈/팔레트/피니시)
    note: z.string().min(1).optional(), // 게이지 뒤 괄호 메모. 예: "40도 고도주, 알싸함 있음"
  })
  .refine((i) => (i.value === undefined) !== (i.text === undefined), {
    message: "value 와 text 중 정확히 하나만 있어야 합니다",
  });
export type DatasheetItem = z.infer<typeof DatasheetItem>;

export const Datasheet = z.object({
  title: z.string().min(1), // 예: "술몽 데이터시트: 일품진로"
  kind: z.enum(["gauge", "text"]),
  items: z.array(DatasheetItem).min(1),
});
export type Datasheet = z.infer<typeof Datasheet>;

export const Product = z.object({
  name: z.string().min(1),
  nickname: z.string().min(1).optional(),
  positioning: z.string().min(1).optional(), // 제품 섹션 인용구 한 줄
  verdict: z.string().min(1).optional(), // 술몽's 한줄평
  datasheet: Datasheet.optional(),
});
export type Product = z.infer<typeof Product>;

export const Tip = z.object({
  title: z.string().min(1), // 예: "술몽의 수이진 여름 청량 하이볼 황금 레시피"
  bullets: z.array(z.string().min(1)),
});

export const ShoppingLink = z.object({
  url: z.url(), // naver.me 단축 링크
  label: z.string().min(1).optional(), // 상품명
  ogImage: z.url().optional(),
});
export type ShoppingLink = z.infer<typeof ShoppingLink>;

export const PostData = z.object({
  version: z.literal(1),
  postId: z.string().regex(/^\d+$/),
  url: z.url(),
  title: z.string().min(1),
  category: Category,
  // 단독 리뷰도 길이 1 배열입니다. 2개 이상이면 compare/list 대상 (MVP 범위 밖)
  products: z.array(Product).min(1),
  tips: z.array(Tip),
  hashtags: z.array(z.string().min(1)),
  images: z.array(z.object({ url: z.url(), alt: z.string().optional() })),
  shoppingLinks: z.array(ShoppingLink),
  // 원문이 직접 마셔 본 체험형으로 서술했는가. 판정할 수 없으면 false.
  experienced: z.boolean(),
  hasDisclosure: z.boolean(), // 대가성 문구 존재 여부
});
export type PostData = z.infer<typeof PostData>;
