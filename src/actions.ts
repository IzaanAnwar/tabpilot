import { z } from "zod";

export const SiteKeySchema = z.enum(["google", "linkedin", "x", "youtube"]);
export type SiteKey = z.infer<typeof SiteKeySchema>;

export const KnownSites: Record<SiteKey, string> = {
  google: "https://www.google.com",
  linkedin: "https://www.linkedin.com",
  x: "https://x.com",
  youtube: "https://www.youtube.com",
};

const LocatorByRoleSchema = z.object({
  kind: z.literal("role"),
  role: z.string().min(1),
  name: z.string().min(1).optional(),
  exact: z.boolean().optional(),
});

const LocatorByTextSchema = z.object({
  kind: z.literal("text"),
  text: z.string().min(1),
  exact: z.boolean().optional(),
});

const LocatorBySelectorSchema = z.object({
  kind: z.literal("selector"),
  selector: z.string().min(1),
});

export const LocatorSchema = z.discriminatedUnion("kind", [
  LocatorByRoleSchema,
  LocatorByTextSchema,
  LocatorBySelectorSchema,
]);
export type LocatorSpec = z.infer<typeof LocatorSchema>;

export const ActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("goto"),
    url: z.string().min(1).optional(),
    site: SiteKeySchema.optional(),
    waitUntil: z.enum(["load", "domcontentloaded", "networkidle"]).optional(),
  }),
  z.object({
    type: z.literal("click"),
    target: LocatorSchema,
    timeoutMs: z.number().int().positive().optional(),
    forceConfirm: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("fill"),
    target: LocatorSchema,
    value: z.string(),
    timeoutMs: z.number().int().positive().optional(),
  }),
  z.object({
    type: z.literal("press"),
    target: LocatorSchema.optional(),
    key: z.string().min(1),
    timeoutMs: z.number().int().positive().optional(),
    forceConfirm: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("waitForURL"),
    url: z.string().min(1),
    timeoutMs: z.number().int().positive().optional(),
  }),
  z.object({
    type: z.literal("waitForSelector"),
    selector: z.string().min(1),
    timeoutMs: z.number().int().positive().optional(),
  }),
  z.object({
    type: z.literal("sleep"),
    ms: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("screenshot"),
    name: z.string().min(1).optional(),
    fullPage: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("extractText"),
    target: LocatorSchema,
    name: z.string().min(1),
    timeoutMs: z.number().int().positive().optional(),
    all: z.boolean().optional(),
  }),
]);

export type AgentAction = z.infer<typeof ActionSchema>;

export const ApplyRequestSchema = z.object({
  actions: z.array(ActionSchema).min(1),
  runId: z.string().min(1).optional(),
  confirmToken: z.string().min(1).optional(),
});

export const SnapshotRequestSchema = z.object({
  runId: z.string().min(1).optional(),
  includeHtml: z.boolean().optional(),
  includeAccessibility: z.boolean().optional(),
});

export const StartRequestSchema = z.object({
  port: z.number().int().positive().optional(),
  headless: z.boolean().optional(),
  profileDir: z.string().min(1).optional(),
  browser: z.enum(["chromium", "chrome"]).optional(),
});

export type ApplyRequest = z.infer<typeof ApplyRequestSchema>;
export type SnapshotRequest = z.infer<typeof SnapshotRequestSchema>;
export type StartRequest = z.infer<typeof StartRequestSchema>;
