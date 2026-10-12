// clip 명령 진입점. 사용법: pnpm clip make <글번호|URL> [--from=<단계>]
import { Command } from "commander";
import { make } from "./make.ts";
import { STAGES } from "./stages.ts";

const program = new Command("clip").description("술몽 블로그 글 → 네이버 클립 MP4 + upload.md");
program
  .command("make")
  .argument("<posts...>", "글번호 또는 블로그 URL (여러 개 가능)")
  .option("--from <stage>", `이 단계부터 다시 만듭니다 (${STAGES.join(" | ")})`)
  .action(async (posts: string[], opts: { from?: string }) => {
    let failed = 0;
    for (const p of posts) {
      try {
        await make(p, opts.from);
      } catch (e) {
        failed++;
        console.error(`❌ ${p}: ${(e as Error).message}`);
      }
    }
    if (failed) process.exitCode = 1;
  });
program
  .command("ui")
  .description("로컬 대시보드 (http://localhost:4321): 글 목록 → 영상 만들기 → 플랫폼별 업로드 기록")
  .action(async () => (await import("./ui/server.ts")).startUi());
await program.parseAsync();
