import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { extractFirstJsonObject } from "./utils/extractJson";

export type CodexGenerateArgs = {
  goal: string;
  artifactDir: string;
  schemaHintPath: string;
  imagePaths?: string[];
  timeoutMs?: number;
};

export function generateNextActionsJsonWithCodex(args: CodexGenerateArgs): unknown {
  const artifactDir = path.resolve(args.artifactDir);
  const prompt = buildPrompt({
    goal: args.goal,
    artifactDir,
    schemaHintPath: args.schemaHintPath,
  });

  const outFile = path.join(artifactDir, "codex-next-actions.json");
  const outputLastMessage = path.join(artifactDir, "codex-last-message.txt");

  const codexArgs: string[] = [
    "exec",
    "--sandbox",
    "read-only",
    "--skip-git-repo-check",
    "--output-last-message",
    outputLastMessage,
    "-",
  ];

  for (const img of args.imagePaths ?? []) {
    codexArgs.splice(codexArgs.length - 1, 0, "-i", img);
  }

  const res = spawnSync("codex", codexArgs, {
    input: prompt,
    encoding: "utf8",
    timeout: args.timeoutMs ?? 180_000,
  });

  if (res.error) throw res.error;
  if (res.status !== 0) {
    const stderr = String(res.stderr ?? "");
    throw new Error(`codex exec failed (exit ${res.status}): ${stderr}`.trim());
  }

  const last = fs.readFileSync(outputLastMessage, "utf8").trim();
  const jsonText = extractFirstJsonObject(last);
  fs.writeFileSync(outFile, jsonText + "\n", "utf8");
  return JSON.parse(jsonText) as unknown;
}

function buildPrompt(args: { goal: string; artifactDir: string; schemaHintPath: string }): string {
  const { goal, artifactDir, schemaHintPath } = args;
  const pageTxt = path.join(artifactDir, "page.txt");
  const snapshotJson = path.join(artifactDir, "snapshot.json");
  const applyJson = path.join(artifactDir, "apply.json");

  return `You are generating the NEXT Playwright action file for an existing web agent.

Goal:
${goal}

Inputs (read these files if present):
- Artifact dir: ${artifactDir}
- ${pageTxt}
- ${snapshotJson}
- ${applyJson}
- Action schema hint: ${schemaHintPath}

Requirements:
- Output ONLY valid JSON (no markdown, no commentary).
- The JSON must match: { "actions": AgentAction[], "runId"?: string, "confirmToken"?: string }.
- Keep it safe: do NOT include confirmToken. Avoid actions that Like/Comment/Post/Apply/Send unless strictly necessary.
- Prefer 1-6 actions max per step.
- Always end with { "type": "screenshot", "name": "step-result", "fullPage": true }.
`;
}
