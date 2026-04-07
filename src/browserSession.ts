import path from "node:path";
import fs from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page, type Locator } from "playwright";
import { KnownSites, type LocatorSpec } from "./actions";

export type BrowserKind = "chromium" | "chrome";

export type SessionConfig = {
  headless: boolean;
  profileDir: string;
  browser: BrowserKind;
  connectOverCdpUrl?: string;
};

export class BrowserSession {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private readonly config: SessionConfig;
  private readonly mode: "persistent" | "cdp";

  constructor(config: SessionConfig) {
    this.config = config;
    this.mode = config.connectOverCdpUrl ? "cdp" : "persistent";
  }

  async start(): Promise<void> {
    if (this.context) return;

    if (this.mode === "cdp") {
      const url = this.config.connectOverCdpUrl!;
      this.browser = await chromium.connectOverCDP(url);
      this.context = this.browser.contexts()[0] ?? (await this.browser.newContext());
      const pages = this.context.pages();
      this.page =
        pages.find((p) => !/^about:blank$/.test(p.url())) ??
        pages[0] ??
        (await this.context.newPage());
      await this.page.bringToFront();
      return;
    }

    const profileDir = path.resolve(this.config.profileDir);
    fs.mkdirSync(profileDir, { recursive: true });

    const channel = this.config.browser === "chrome" ? "chrome" : undefined;
    this.context = await chromium.launchPersistentContext(profileDir, {
      headless: this.config.headless,
      channel,
      viewport: { width: 1280, height: 800 },
    });

    const pages = this.context.pages();
    this.page = pages[0] ?? (await this.context.newPage());
    await this.page.bringToFront();
  }

  getPage(): Page {
    if (!this.page) throw new Error("Browser session not started.");
    return this.page;
  }

  async close(): Promise<void> {
    // In CDP mode we should avoid closing the user's Chrome instance.
    if (this.mode === "cdp") {
      // Disconnect from the remote browser; this should not close Chrome.
      try {
        await this.browser?.close();
      } catch {
        // ignore
      }
      this.browser = null;
      this.context = null;
      this.page = null;
      return;
    }

    await this.context?.close();
    this.context = null;
    this.page = null;
  }

  async goto(urlOrSite: string, waitUntil: "load" | "domcontentloaded" | "networkidle" = "load") {
    const page = this.getPage();
    const url = (KnownSites as Record<string, string>)[urlOrSite] ?? urlOrSite;
    await page.goto(url, { waitUntil });
  }

  locatorFromSpec(page: Page, spec: LocatorSpec): Locator {
    switch (spec.kind) {
      case "selector":
        return page.locator(spec.selector);
      case "text":
        return page.getByText(spec.text, { exact: spec.exact });
      case "role":
        // Playwright roles are typed, but we keep this flexible for now.
        return page.getByRole(spec.role as never, { name: spec.name, exact: spec.exact });
      default: {
        const exhaustive: never = spec;
        return exhaustive;
      }
    }
  }
}
