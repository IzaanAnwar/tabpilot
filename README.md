# codex-web-agent

A minimal Playwright + TypeScript web automation agent meant to be used with **Codex** as the “brain”.

Design goal: keep this repo focused on **reliable execution** (Playwright + artifacts + a tiny API/CLI), while Codex plans what to do next.

## Features
- Persistent browser profile (log in once, stays logged in)
- Local server + CLI
- Deterministic “action JSON” runner (no embedded LLM harness)
- Artifact trail per run: screenshots + snapshot metadata (optionally HTML; a11y snapshot when available)
- Optional one-loop “agent mode” that uses your local `codex` CLI to plan the next actions

## Install
Prereqs:
- Node.js `>=18`

Install deps:
```bash
cd codex-web-agent
npm i
```

Install Playwright browser (one-time):
```bash
npm run pw:install
```

## Verification
Local checks:
```bash
npm run check
```

## Quickstart

1) Start the agent server (headed; keeps the browser open)
```bash
npm run dev -- start --port 3333 --profileDir .web-agent/profile --artifactsRoot .web-agent/artifacts
```

### One-time login (recommended)
For sites like LinkedIn/YouTube, do the first login manually:
1) Start the server in headed mode (default `--headless false`) with a dedicated profile dir.
2) In the opened browser window, log in once (complete 2FA/CAPTCHA if prompted).
3) Keep using the same `--profileDir` in future runs; the session persists.

Avoid “credentials files” as a default approach; persistent profiles are simpler and safer.

### Using your own Chrome (CDP attach)
If you want the agent to drive **your locally-launched Chrome** instead of Playwright launching one, start Chrome with remote debugging, then attach:

macOS (launch Chrome with a dedicated user-data-dir):
```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --remote-debugging-port=9222 \
  --user-data-dir="$PWD/.web-agent/chrome-user-data"
```

Then start the agent server in CDP mode:
```bash
codex-web-agent start --connectCdp http://127.0.0.1:9222
```

Notes:
- In CDP mode, `--profileDir/--browser/--headless` are mostly irrelevant (Chrome is already running).
- This is the best option if Google sign-in blocks the Playwright-launched browser.
- `codex-web-agent close` will disconnect the agent; it should not close your Chrome.

2) Navigate to a known site key
```bash
npm run dev -- goto linkedin
```

3) Capture a snapshot (for Codex to inspect)
```bash
npm run dev -- snapshot
```

4) Run actions from JSON
```bash
npm run dev -- apply examples/open-linkedin.json
```

Artifacts show up under:
- `.web-agent/artifacts/<runId>/`

## Using as a packaged CLI
Build:
```bash
npm run build
```

Run:
```bash
./dist/cli.js --help
```

If you publish this package to npm, users can install globally and run:
```bash
codex-web-agent start
```

Local “install as bin” (without publishing):
```bash
npm link
codex-web-agent --help
```

## API
Default base URL: `http://127.0.0.1:3333`

Endpoints:
- `GET /health`
- `GET /sites`
- `POST /goto` `{ site?: "google"|"linkedin"|"x"|"youtube", url?: string }`
- `POST /snapshot` `{ runId?: string, includeHtml?: boolean, includeAccessibility?: boolean }`
- `POST /apply` `{ runId?: string, actions: AgentAction[] }`
- `POST /close` `{}`

## “Codex as the brain” loop
Typical loop:
1) `snapshot` (or `apply` with a `screenshot`) → inspect `.web-agent/artifacts/<runId>/`
2) Ask Codex: “Generate the next `apply` JSON to accomplish X”
3) Run `apply`
4) Repeat until done

See `codex-web-agent/docs/controller.md` for a copy/paste controller workflow and prompt template.

Convenience (macOS/Linux):
```bash
./scripts/codex-loop.sh
```

### One-loop automation (Codex CLI as the planner)
If you have the `codex` CLI installed and logged in, you can run a basic automated loop:
```bash
codex-web-agent agent run --goal "Search YouTube for DIY office desk build videos and list the top 10 titles" --maxSteps 3
```

This runs: `snapshot` → calls `codex exec` to generate the next action JSON → `apply` → repeat.
It stops if the confirm-gate blocks a risky action (like Like/Comment/Post/Apply/Send).

Where the action files go:
- Generated action JSON: `.web-agent/agent-runs/run-latest/step-XX.json`
- Step results: `.web-agent/agent-runs/run-latest/step-XX.result.json`

## Safety and platform notes
- Use a **dedicated profile** folder (don’t point it at your daily Chrome profile).
- LinkedIn/X/Instagram/YouTube can have anti-bot defenses; keep automation minimal and slow.
- Before you automate “send message/post/apply”, add a confirmation step (this repo intentionally keeps semantics simple).

### Confirm gate (human-in-the-loop)
By default, the server runs with `--confirm risky` and prints a `confirmToken` on start.

Any `click` that looks risky (heuristic match: “apply/submit/send/post/publish/like/follow/connect/buy/pay/delete/remove”) will be blocked unless your `apply` request includes:
- `confirmToken: "<printed token>"`

You can also force confirmation for any click/press by adding:
- `forceConfirm: true`

Disable the gate (not recommended):
```bash
codex-web-agent start --confirm off
```

## Action JSON
Examples are in `examples/`.

Note: some sites (including Google Search) may show bot checks when automated. Prefer “open + snapshot + extract” flows, and keep actions minimal.

Supported `actions[].type`:
- `goto` (`site` or `url`)
- `click` (target by `role` / `text` / `selector`)
- `fill` (target by `role` / `text` / `selector`)
- `press` (optional `target`, otherwise global)
- `waitForURL`
- `waitForSelector`
- `sleep`
- `screenshot`
- `extractText`

## Troubleshooting
- If `--browser chrome` fails, install Chrome or use default `chromium`.
- If pages open signed-out, log in once in the headed window; the persistent profile will remember.
- External sites can change their UI/anti-bot behavior; treat platform-specific flows (job apply, likes, comments) as best-effort and keep the confirm gate enabled.
