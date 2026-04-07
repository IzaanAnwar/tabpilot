import type { AgentAction, LocatorSpec } from "./actions";

export type ConfirmMode = "off" | "risky";

export function actionNeedsConfirm(action: AgentAction, mode: ConfirmMode): boolean {
  if (mode === "off") return false;
  if (action.type === "click") {
    if (action.forceConfirm) return true;
    return locatorLooksRisky(action.target);
  }
  if (action.type === "press") return Boolean(action.forceConfirm);
  return false;
}

export function locatorLooksRisky(target: LocatorSpec): boolean {
  const risky = /\b(apply|submit|send|post|publish|like|follow|connect|buy|pay|delete|remove)\b/i;
  if (target.kind === "role" && typeof target.name === "string") return risky.test(target.name);
  if (target.kind === "text") return risky.test(target.text);
  if (target.kind === "selector") return risky.test(target.selector);
  return false;
}

