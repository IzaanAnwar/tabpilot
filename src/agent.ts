import fs from "node:fs";
import path from "node:path";
import { postJson } from "./http";
import { SnapshotRequestSchema, ApplyRequestSchema, type ApplyRequest } from "./actions";
import { generateNextActionsJsonWithCodex } from "./codexController";

export type AgentRunArgs = {
  baseUrl: string;
  goal: string;
  maxSteps: number;
  outDir: string;
  includeHtml: boolean;
};

export async function runAgentLoop(args: AgentRunArgs): Promise<{ ok: boolean; outDir: string }> {
  const outDir = path.resolve(args.outDir);
  fs.mkdirSync(outDir, { recursive: true });

  const schemaHintPath = path.resolve("src/actions.ts");

  for (let step = 1; step <= args.maxSteps; step++) {
    const snapReq = SnapshotRequestSchema.parse({
      includeHtml: args.includeHtml,
      includeAccessibility: true,
    });
    const snap = (await postJson<any>(args.baseUrl, "/snapshot", snapReq)) as any;
    const artifactDir = String(snap?.artifacts?.dir ?? "");
    if (!artifactDir) throw new Error("snapshot did not return artifacts.dir");

    const pagePng = path.join(artifactDir, "page.png");
    const images = fs.existsSync(pagePng) ? [pagePng] : [];

    const generated = generateNextActionsJsonWithCodex({
      goal: args.goal,
      artifactDir,
      schemaHintPath,
      imagePaths: images,
    });

    const applyReq = ApplyRequestSchema.parse(generated) as ApplyRequest;
    const stepFile = path.join(outDir, `step-${String(step).padStart(2, "0")}.json`);
    fs.writeFileSync(stepFile, JSON.stringify(applyReq, null, 2) + "\n", "utf8");

    const apply = await postJson<any>(args.baseUrl, "/apply", applyReq);
    const applyFile = path.join(outDir, `step-${String(step).padStart(2, "0")}.result.json`);
    fs.writeFileSync(applyFile, JSON.stringify(apply, null, 2) + "\n", "utf8");

    if (!apply?.ok) {
      return { ok: false, outDir };
    }
  }

  return { ok: true, outDir };
}

