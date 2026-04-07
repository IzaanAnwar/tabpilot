import fs from "node:fs";
import path from "node:path";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { startServer } from "./server";
import { postJson } from "./http";
import { ApplyRequestSchema, KnownSites, SnapshotRequestSchema, type ApplyRequest } from "./actions";
import { runAgentLoop } from "./agent";

function defaultBaseUrl(port: number) {
  return `http://127.0.0.1:${port}`;
}

function isKnownSiteKey(input: string): boolean {
  return Object.prototype.hasOwnProperty.call(KnownSites, input);
}

function resolveJsonFile(filePath: string): unknown {
  const abs = path.resolve(filePath);
  return JSON.parse(fs.readFileSync(abs, "utf8"));
}

async function main() {
  await yargs(hideBin(process.argv))
    .scriptName("web-agent")
    .command(
      "start",
      "Start the local Playwright agent server (keeps the browser open)",
      (cmd) =>
        cmd
          .option("port", { type: "number", default: 3333 })
          .option("headless", { type: "boolean", default: false })
          .option("profileDir", { type: "string", default: ".web-agent/profile" })
          .option("browser", { choices: ["chromium", "chrome"] as const, default: "chromium" })
          .option("artifactsRoot", { type: "string", default: ".web-agent/artifacts" })
          .option("confirm", { choices: ["off", "risky"] as const, default: "risky" })
          .option("connectCdp", {
            type: "string",
            describe:
              "Attach to an existing Chrome instance via CDP, e.g. http://127.0.0.1:9222 (launch Chrome with --remote-debugging-port first)",
          }),
      async (argv) => {
        const server = await startServer({
          port: argv.port,
          headless: argv.headless,
          profileDir: argv.profileDir,
          browser: argv.browser as "chromium" | "chrome",
          artifactsRoot: argv.artifactsRoot,
          confirmMode: argv.confirm as "off" | "risky",
          connectOverCdpUrl: argv.connectCdp,
        });

        // eslint-disable-next-line no-console
        console.log(`web-agent server: ${server.url}`);
        // eslint-disable-next-line no-console
        console.log(`profileDir: ${path.resolve(argv.profileDir)}`);
        // eslint-disable-next-line no-console
        console.log(`artifactsRoot: ${path.resolve(argv.artifactsRoot)}`);
        // eslint-disable-next-line no-console
        console.log("known sites:", KnownSites);
        // eslint-disable-next-line no-console
        console.log(`confirmMode: ${argv.confirm}`);
        // eslint-disable-next-line no-console
        console.log(`confirmToken: ${server.confirmToken}`);
        if (argv.connectCdp) {
          // eslint-disable-next-line no-console
          console.log(`connectCdp: ${argv.connectCdp}`);
        }
        // Keep process alive until SIGINT/SIGTERM.
        process.on("SIGINT", async () => {
          await server.close().catch(() => {});
          process.exit(0);
        });
        process.on("SIGTERM", async () => {
          await server.close().catch(() => {});
          process.exit(0);
        });
      },
    )
    .command(
      "agent",
      "Run an automated controller loop using Codex CLI as the planner",
      (cmd) =>
        cmd.command(
          "run",
          "Run snapshot → Codex plan → apply in a loop (stops on confirm-gate or errors)",
          (sub) =>
            sub
              .option("goal", { type: "string", demandOption: true })
              .option("baseUrl", { type: "string", default: "http://127.0.0.1:3333" })
              .option("maxSteps", { type: "number", default: 5 })
              .option("outDir", { type: "string", default: ".web-agent/agent-runs/run-latest" })
              .option("includeHtml", { type: "boolean", default: false }),
          async (argv) => {
            const result = await runAgentLoop({
              baseUrl: argv.baseUrl,
              goal: argv.goal,
              maxSteps: argv.maxSteps,
              outDir: argv.outDir,
              includeHtml: argv.includeHtml,
            });
            // eslint-disable-next-line no-console
            console.log(JSON.stringify({ ok: result.ok, outDir: result.outDir }, null, 2));
          },
        ),
      () => {},
    )
    .command(
      "goto <target>",
      "Navigate the agent browser to a URL or a known site key (google|linkedin|x|youtube)",
      (cmd) =>
        cmd
          .positional("target", { type: "string", demandOption: true })
          .option("port", { type: "number", default: 3333 })
          .option("baseUrl", { type: "string" }),
      async (argv) => {
        const baseUrl = argv.baseUrl ?? defaultBaseUrl(argv.port);
        const target = argv.target;
        const body = isKnownSiteKey(target) ? { site: target } : { url: target };
        const out = await postJson(baseUrl, "/goto", body);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(out, null, 2));
      },
    )
    .command(
      "snapshot",
      "Capture a snapshot (screenshot + a11y tree) of the current page",
      (cmd) =>
        cmd
          .option("port", { type: "number", default: 3333 })
          .option("baseUrl", { type: "string" })
          .option("runId", { type: "string" })
          .option("includeHtml", { type: "boolean", default: false })
          .option("includeAccessibility", { type: "boolean", default: true }),
      async (argv) => {
        const baseUrl = argv.baseUrl ?? defaultBaseUrl(argv.port);
        const body = SnapshotRequestSchema.parse({
          runId: argv.runId,
          includeHtml: argv.includeHtml,
          includeAccessibility: argv.includeAccessibility,
        });
        const out = await postJson(baseUrl, "/snapshot", body);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(out, null, 2));
      },
    )
    .command(
      "apply <file>",
      "Apply a JSON action list to the current page",
      (cmd) =>
        cmd
          .positional("file", { type: "string", demandOption: true })
          .option("port", { type: "number", default: 3333 })
          .option("baseUrl", { type: "string" }),
      async (argv) => {
        const baseUrl = argv.baseUrl ?? defaultBaseUrl(argv.port);
        const raw = resolveJsonFile(argv.file);
        const parsed = ApplyRequestSchema.parse(raw) as ApplyRequest;
        const out = await postJson(baseUrl, "/apply", parsed);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(out, null, 2));
      },
    )
    .command(
      "close",
      "Close the browser and stop the agent server",
      (cmd) =>
        cmd.option("port", { type: "number", default: 3333 }).option("baseUrl", { type: "string" }),
      async (argv) => {
        const baseUrl = argv.baseUrl ?? defaultBaseUrl(argv.port);
        const out = await postJson(baseUrl, "/close", {});
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(out, null, 2));
      },
    )
    .demandCommand(1)
    .strict()
    .help()
    .parseAsync();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
