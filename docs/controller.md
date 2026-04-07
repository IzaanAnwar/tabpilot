# Controller loop (Codex-first)

This project intentionally does **not** embed its own LLM harness.

Instead, you use **Codex** as the controller (planner + memory), and `codex-web-agent` as the executor (browser actions + artifacts).

## What the controller does
- Reads the latest snapshot artifacts (screenshots + page text)
- Decides the next step(s)
- Generates the next `apply` JSON
- Writes durable “memory” files (notes, extracted data, TODOs) to your repo

## Quick loop
Start the server (headed) with a persistent profile:
```bash
codex-web-agent start --profileDir .web-agent/profile --artifactsRoot .web-agent/artifacts
```

Navigate somewhere:
```bash
codex-web-agent goto linkedin
```

Take a snapshot (creates a new run folder):
```bash
codex-web-agent snapshot
```

Now point Codex at the artifacts folder and ask it to generate the next action JSON.

Apply it:
```bash
codex-web-agent apply path/to/next-actions.json
```

Repeat until done.

## Automated loop (optional)
If you have the `codex` CLI installed and logged in, you can run a basic loop automatically:
```bash
codex-web-agent agent run --goal "Search YouTube for DIY office desk build videos and extract titles" --maxSteps 3
```

The generated action files and step results are saved under:
- `.web-agent/agent-runs/run-latest/`

## Prompt template for Codex
Paste something like this into Codex:

```
Goal: <what you want done>

Context:
- I am running codex-web-agent with profileDir: .web-agent/profile
- Latest artifacts are in: .web-agent/artifacts/<runId>/
- Please read the latest snapshot/apply JSON + screenshots from that folder.

Output required:
1) Create a new action file at: .web-agent/next-actions.json
2) The JSON must match the supported schema in codex-web-agent/src/actions.ts
3) Add a screenshot action at the end, named "step-result"
4) If the action is risky (apply/submit/send/post/like), tell me whether I should pass confirmToken.
```

## “Memory” (recommended structure)
Keep your long-term state outside the browser:
- `.web-agent/memory/notes.md` (free-form notes)
- `.web-agent/memory/targets.json` (profiles/jobs URLs)
- `.web-agent/memory/history.ndjson` (append-only run outcomes)

The browser profile (`profileDir`) is only for session persistence (cookies/login).
