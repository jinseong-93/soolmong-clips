// 컴포지션 등록. props.json 은 jobs/<글번호>/ 에서 읽고, 길이는 그 안의 durationFrames 를 따릅니다.
import { loadFont } from "@remotion/fonts";
import { RenderProps } from "@soolmong/schema";
import { type CalculateMetadataFunction, Composition, Folder, staticFile } from "remotion";
import { CardV1, type CardV1Props } from "./CardV1.tsx";

for (const [weight, name] of [["400", "Regular"], ["600", "SemiBold"], ["700", "Bold"], ["800", "ExtraBold"]] as const) {
  loadFont({ family: "Pretendard", url: staticFile(`fonts/Pretendard-${name}.woff2`), weight });
}

const calculateMetadata: CalculateMetadataFunction<CardV1Props> = async ({ props, abortSignal }) => {
  const res = await fetch(staticFile(`jobs/${props.postId}/props.json`), { signal: abortSignal });
  if (!res.ok) throw new Error(`jobs/${props.postId}/props.json 이 없습니다 (${res.status})`);
  const data = RenderProps.parse(await res.json());
  return { durationInFrames: data.durationFrames, fps: data.fps, width: data.width, height: data.height, props: { ...props, data } };
};

export const RemotionRoot = () => {
  return (
    <>
      <Folder name="jinmaek-store-pick">
        <Composition id="jinmaek-bamsul" component={CardV1} durationInFrames={900} fps={30} width={1080} height={1920}
          defaultProps={{ postId: "224423759599", palette: "bamsul" }} calculateMetadata={calculateMetadata} />
        <Composition id="jinmaek-hanji" component={CardV1} durationInFrames={900} fps={30} width={1080} height={1920}
          defaultProps={{ postId: "224423759599", palette: "hanji" }} calculateMetadata={calculateMetadata} />
        <Composition id="jinmaek-bottlegreen" component={CardV1} durationInFrames={900} fps={30} width={1080} height={1920}
          defaultProps={{ postId: "224423759599", palette: "bottlegreen" }} calculateMetadata={calculateMetadata} />
      </Folder>
      <Folder name="suijin-review">
        <Composition id="suijin-bamsul" component={CardV1} durationInFrames={900} fps={30} width={1080} height={1920}
          defaultProps={{ postId: "224317733873", palette: "bamsul" }} calculateMetadata={calculateMetadata} />
        <Composition id="suijin-hanji" component={CardV1} durationInFrames={900} fps={30} width={1080} height={1920}
          defaultProps={{ postId: "224317733873", palette: "hanji" }} calculateMetadata={calculateMetadata} />
        <Composition id="suijin-bottlegreen" component={CardV1} durationInFrames={900} fps={30} width={1080} height={1920}
          defaultProps={{ postId: "224317733873", palette: "bottlegreen" }} calculateMetadata={calculateMetadata} />
      </Folder>
    </>
  );
};
