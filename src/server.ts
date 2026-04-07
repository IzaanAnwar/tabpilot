import express from "express";
import path from "node:path";
import fs from "node:fs";
import { z } from "zod";
import {
  ApplyRequestSchema,
  KnownSites,
  SnapshotRequestSchema,
  type AgentAction,
  type LocatorSpec,
} from "./actions";
import { BrowserSession, type BrowserKind } from "./browserSession";
import { ensureArtifactsDir, newRunId, safeFilename, writeJson } from "./artifacts";
import { actionNeedsConfirm, type ConfirmMode } from "./confirmGate";

export type ServerConfig = {
  port: number;
  headless: boolean;
  profileDir: string;
  browser: BrowserKind;
  artifactsRoot: string;
  confirmMode?: ConfirmMode;
  connectOverCdpUrl?: string;
};

export async function startServer(config: ServerConfig) {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  const confirmMode: ConfirmMode = config.confirmMode ?? "risky";
  const confirmToken = newRunId(); // stable for this server run; printed on start

  const session = new BrowserSession({
    headless: config.headless,
    profileDir: config.profileDir,
    browser: config.browser,
    connectOverCdpUrl: config.connectOverCdpUrl,
  });
  await session.start();

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/sites", (_req, res) => res.json({ ok: true, sites: KnownSites }));

  app.post("/goto", async (req, res) => {
    const Body = z.object({ url: z.string().min(1).optional(), site: z.string().min(1).optional() });
    const body = Body.parse(req.body);
    const target = body.url ?? body.site;
    if (!target) return res.status(400).json({ error: "Provide url or site." });
    await session.goto(target);
    return res.json({ ok: true, url: session.getPage().url() });
  });

  app.post("/snapshot", async (req, res) => {
    const body = SnapshotRequestSchema.parse(req.body ?? {});
    const runId = body.runId ?? newRunId();
    const run = ensureArtifactsDir(config.artifactsRoot, runId);

    const page = session.getPage();
    const title = await page.title();
    const url = page.url();

    const screenshotPath = path.join(run.dir, "page.png");
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const snapshot: Record<string, unknown> = {
      runId,
      capturedAt: new Date().toISOString(),
      url,
      title,
      knownSites: KnownSites,
    };

    if (body.includeHtml) {
      const html = await page.content();
      const htmlPath = path.join(run.dir, "page.html");
      fs.writeFileSync(htmlPath, html, "utf8");
      snapshot.htmlPath = htmlPath;
    }

    if (body.includeAccessibility ?? true) {
      const anyPage = page as unknown as { accessibility?: { snapshot?: (opts: unknown) => Promise<unknown> } };
      if (anyPage.accessibility?.snapshot) {
        const a11y = await anyPage.accessibility.snapshot({ interestingOnly: true });
        const a11yPath = path.join(run.dir, "a11y.json");
        writeJson(a11yPath, a11y);
        snapshot.a11yPath = a11yPath;
      } else {
        const text = await page.evaluate(() => document.body?.innerText ?? "");
        const textPath = path.join(run.dir, "page.txt");
        fs.writeFileSync(textPath, text.slice(0, 2_000_000), "utf8");
        snapshot.textPath = textPath;
      }
    }

    const snapshotPath = path.join(run.dir, "snapshot.json");
    writeJson(snapshotPath, snapshot);

    return res.json({
      ok: true,
      runId,
      url,
      title,
      artifacts: {
        dir: run.dir,
        screenshotPath,
        snapshotPath,
        htmlPath: snapshot.htmlPath ?? null,
        a11yPath: snapshot.a11yPath ?? null,
        textPath: snapshot.textPath ?? null,
      },
    });
  });

  app.post("/apply", async (req, res) => {
    const body = ApplyRequestSchema.parse(req.body);
    const runId = body.runId ?? newRunId();
    const run = ensureArtifactsDir(config.artifactsRoot, runId);

    const page = session.getPage();
    const results: Array<Record<string, unknown>> = [];
    const extracted: Record<string, string> = {};

    for (let i = 0; i < body.actions.length; i++) {
      const action = body.actions[i] as AgentAction;
      const stepLabel = `${String(i + 1).padStart(2, "0")}-${action.type}`;

      try {
        if (actionNeedsConfirm(action, confirmMode)) {
          if (body.confirmToken !== confirmToken) {
            results.push({
              ok: false,
              action,
              error:
                "Confirmation required for this action. Re-run with apply.confirmToken set to the server confirmToken.",
              required: { confirmToken },
            });
            break;
          }
        }
        const actionResult = await applyOneAction({
          session,
          action,
          runDir: run.dir,
          stepLabel,
          extracted,
        });
        results.push({ ok: true, action, ...actionResult });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        results.push({ ok: false, action, error: message });
        break;
      }
    }

    const finalUrl = page.url();
    const finalTitle = await page.title();

    const screenshotPath = path.join(run.dir, "after.png");
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const response = {
      ok: results.every((r) => r.ok === true),
      runId,
      finalUrl,
      finalTitle,
      extracted,
      results,
      confirm: {
        mode: confirmMode,
        tokenRequiredForRiskyActions: confirmMode !== "off",
      },
      artifacts: {
        dir: run.dir,
        screenshotPath,
      },
    };

    writeJson(path.join(run.dir, "apply.json"), response);
    return res.json(response);
  });

  app.post("/close", async (_req, res) => {
    await session.close();
    return res.json({ ok: true });
  });

  const server = app.listen(config.port, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));

  return {
    url: `http://127.0.0.1:${config.port}`,
    confirmToken,
    close: async () => {
      await session.close();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}

async function applyOneAction(args: {
  session: BrowserSession;
  action: AgentAction;
  runDir: string;
  stepLabel: string;
  extracted: Record<string, string>;
}) {
  const { session, action, runDir, stepLabel, extracted } = args;
  const page = session.getPage();
  const timeout = (ms?: number) => (ms && ms > 0 ? ms : undefined);

  const resolveTarget = (spec: LocatorSpec) => session.locatorFromSpec(page, spec);

  switch (action.type) {
    case "goto": {
      const target = action.url ?? (action.site ? KnownSites[action.site] : undefined);
      if (!target) throw new Error("goto requires url or site.");
      await session.goto(target, action.waitUntil);
      return { url: page.url() };
    }
    case "click": {
      const loc = resolveTarget(action.target);
      await loc.first().click({ timeout: timeout(action.timeoutMs) });
      return {};
    }
    case "fill": {
      const loc = resolveTarget(action.target);
      await loc.first().fill(action.value, { timeout: timeout(action.timeoutMs) });
      return {};
    }
    case "press": {
      if (action.target) {
        const loc = resolveTarget(action.target);
        await loc.first().press(action.key, { timeout: timeout(action.timeoutMs) });
      } else {
        await page.keyboard.press(action.key);
      }
      return {};
    }
    case "waitForURL": {
      await page.waitForURL(action.url, { timeout: timeout(action.timeoutMs) });
      return {};
    }
    case "waitForSelector": {
      await page.waitForSelector(action.selector, { timeout: timeout(action.timeoutMs) });
      return {};
    }
    case "sleep": {
      await page.waitForTimeout(action.ms);
      return {};
    }
    case "screenshot": {
      const name = safeFilename(action.name ?? stepLabel) || stepLabel;
      const screenshotPath = path.join(runDir, `${name}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: action.fullPage ?? false });
      return { screenshotPath };
    }
    case "extractText": {
      const loc = resolveTarget(action.target);
      const text = action.all
        ? (await loc.allInnerTexts()).join("\n")
        : await loc.first().innerText({ timeout: timeout(action.timeoutMs) });
      extracted[action.name] = text;
      return { name: action.name, value: text, all: action.all ?? false };
    }
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}
