import fs from "node:fs";
import path from "node:path";

export type RunArtifacts = {
  runId: string;
  dir: string;
};

export function newRunId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `run-${stamp}-${Math.random().toString(16).slice(2, 8)}`;
}

export function ensureArtifactsDir(rootDir: string, runId: string): RunArtifacts {
  const dir = path.resolve(rootDir, runId);
  fs.mkdirSync(dir, { recursive: true });
  return { runId, dir };
}

export function writeJson(filePath: string, value: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n", "utf8");
}

export function safeFilename(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

