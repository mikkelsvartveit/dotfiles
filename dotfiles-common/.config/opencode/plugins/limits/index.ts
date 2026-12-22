import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const FORM_SOURCE = "limits-plugin";
const CLAUDE_DESCRIPTION =
  "Claude CLI has no non-interactive quota command. Run /usage in interactive Claude Code or check https://claude.ai/settings/usage";
const OPENAI_USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";

type FormOption = {
  value: string;
  label: string;
  description?: string;
};

type LimitsResult = {
  title: string;
  options: FormOption[];
};

function unwrap<T>(value: any): T {
  return value && typeof value === "object" && "data" in value ? value.data : value;
}

function formatResetDate(input?: string | number): string | undefined {
  if (input === undefined || input === null || input === "") return undefined;
  const date = typeof input === "number" ? new Date(input) : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function formatWindowDuration(seconds?: number): string {
  if (typeof seconds !== "number" || seconds <= 0) return "Window";
  if (seconds % 604_800 === 0) {
    const weeks = seconds / 604_800;
    return weeks === 1 ? "Weekly" : `${weeks}w`;
  }
  if (seconds % 86_400 === 0) return `${seconds / 86_400}d`;
  if (seconds % 3_600 === 0) return `${seconds / 3_600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
}

function decodeJwtPayload(token: string): Record<string, any> | undefined {
  const parts = token.split(".");
  if (parts.length < 2) return undefined;
  try {
    const b64 = parts[1].replaceAll("-", "+").replaceAll("_", "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
  } catch {
    return undefined;
  }
}

async function resolveProviderID(ctx: any, sessionID: string): Promise<string | undefined> {
  const session = unwrap<any>(await ctx.session.get({ sessionID }));
  if (session?.model?.providerID) return session.model.providerID;
  if (typeof ctx.model?.default === "function") {
    const def = unwrap<any>(await ctx.model.default());
    if (def?.providerID) return def.providerID;
  }
  return undefined;
}

async function getAntigravityLimits(): Promise<LimitsResult> {
  const { stdout } = await execFileAsync("agy", ["usage", "--json"], { timeout: 15_000 });
  const parsed = JSON.parse(stdout);
  const groups = parsed?.command?.data?.groups;
  const options: FormOption[] = [];

  if (Array.isArray(groups)) {
    for (const group of groups) {
      for (const bucket of group.buckets ?? []) {
        const pct =
          typeof bucket.remaining_fraction === "number"
            ? `${Math.round(bucket.remaining_fraction * 100)}%`
            : "?";
        const windowLabel =
          bucket.window === "5h"
            ? "5h"
            : bucket.window === "weekly"
              ? "Weekly"
              : bucket.name ?? bucket.id;
        const reset = formatResetDate(bucket.reset_time);
        options.push({
          value: String(bucket.id ?? `${group.name}-${windowLabel}`),
          label: `${group.name} · ${windowLabel} — ${pct} remaining`,
          ...(reset ? { description: `Resets ${reset}` } : {}),
        });
      }
    }
  }

  if (options.length === 0) {
    const raw = (parsed?.response ?? stdout).trim();
    options.push({
      value: "ok",
      label: "Quota output",
      description: raw || "No quota data returned",
    });
  }

  return { title: "Antigravity Limits", options };
}

function appendOpenAiRateLimit(
  options: FormOption[],
  prefix: string,
  rateLimit: any,
  keyPrefix: string,
): void {
  if (!rateLimit || typeof rateLimit !== "object") return;
  const windows: Array<[string, any]> = [
    ["primary", rateLimit.primary_window],
    ["secondary", rateLimit.secondary_window],
  ];

  for (const [slot, win] of windows) {
    if (!win || typeof win !== "object") continue;
    const used = typeof win.used_percent === "number" ? win.used_percent : undefined;
    const remaining = used !== undefined ? Math.max(0, Math.round(100 - used)) : undefined;
    const windowLabel = formatWindowDuration(win.limit_window_seconds);
    const resetMs =
      typeof win.reset_at === "number"
        ? win.reset_at * 1000
        : typeof win.reset_after_seconds === "number"
          ? Date.now() + win.reset_after_seconds * 1000
          : undefined;
    const reset = formatResetDate(resetMs);
    const limitNote = rateLimit.limit_reached ? "Limit reached" : undefined;
    const descParts = [limitNote, reset ? `Resets ${reset}` : undefined].filter(Boolean);

    options.push({
      value: `${keyPrefix}-${slot}`,
      label: `${prefix} · ${windowLabel} — ${remaining !== undefined ? `${remaining}% remaining` : "?"}`,
      ...(descParts.length > 0 ? { description: descParts.join(" · ") } : {}),
    });
  }
}

async function getOpenAiLimits(ctx: any): Promise<LimitsResult> {
  const connection = await ctx.integration?.connection?.active?.("openai");
  const cred = connection ? await ctx.integration.connection.resolve(connection) : undefined;

  if (!cred) {
    return {
      title: "OpenAI Limits",
      options: [{ value: "unauth", label: "OpenAI is not signed in" }],
    };
  }

  if (cred.type !== "oauth" || !cred.access) {
    return {
      title: "OpenAI Limits",
      options: [
        {
          value: "api-key",
          label: "API key billing (no OAuth quota)",
          description: "Check https://platform.openai.com/usage",
        },
      ],
    };
  }

  const jwt = decodeJwtPayload(cred.access);
  const accountId =
    cred.metadata?.accountId ??
    cred.metadata?.account_id ??
    cred.metadata?.chatgpt_account_id ??
    jwt?.["https://api.openai.com/auth"]?.chatgpt_account_id;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${cred.access}`,
    Accept: "application/json",
    originator: "Codex Desktop",
  };
  if (typeof accountId === "string" && accountId.length > 0) {
    headers["ChatGPT-Account-Id"] = accountId;
  }

  const res = await fetch(OPENAI_USAGE_URL, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ChatGPT usage endpoint`);
  }

  const data: any = await res.json();
  const options: FormOption[] = [];
  const plan = typeof data.plan_type === "string" ? data.plan_type : undefined;
  const title = plan ? `OpenAI Limits (${plan})` : "OpenAI Limits";

  appendOpenAiRateLimit(options, "Codex", data.rate_limit, "codex");
  appendOpenAiRateLimit(options, "Code Review", data.code_review_rate_limit, "review");

  if (Array.isArray(data.additional_rate_limits)) {
    for (const [idx, extra] of data.additional_rate_limits.entries()) {
      const name = extra?.limit_name ?? extra?.metered_feature ?? `Limit ${idx + 1}`;
      appendOpenAiRateLimit(options, String(name), extra?.rate_limit, `extra-${idx}`);
    }
  }

  if (data.credits?.has_credits) {
    const balance =
      data.credits.unlimited === true
        ? "Unlimited"
        : data.credits.balance !== undefined && data.credits.balance !== null
          ? String(data.credits.balance)
          : "Available";
    options.push({
      value: "credits",
      label: `Credits — ${balance}`,
    });
  }

  if (options.length === 0) {
    options.push({
      value: "ok",
      label: "No rate limit windows returned",
      description: "Check https://chatgpt.com/codex/settings/usage",
    });
  }

  return { title, options };
}

async function fetchOpenCodeUsageLimits(ctx: any): Promise<any> {
  if (typeof ctx.usage?.limits === "function") {
    return unwrap<any>(await ctx.usage.limits());
  }
  const { stdout } = await execFileAsync("opencode", ["api", "GET", "/api/experimental/usage/limits"], {
    timeout: 15_000,
  });
  return unwrap<any>(JSON.parse(stdout));
}

async function getOpenCodeLimits(ctx: any, providerID: string): Promise<LimitsResult> {
  const data = await fetchOpenCodeUsageLimits(ctx);
  const options: FormOption[] = [];
  const isGo = providerID === "opencode-go";
  const title = isGo ? "OpenCode Go Limits" : "OpenCode Limits";

  if (data?.go && typeof data.go === "object") {
    const meters: Array<[string, string, any]> = [
      ["rolling", "Go · Rolling", data.go.rolling],
      ["weekly", "Go · Weekly", data.go.weekly],
      ["monthly", "Go · Monthly", data.go.monthly],
    ];
    for (const [key, label, meter] of meters) {
      if (!meter || typeof meter !== "object") continue;
      const pct =
        typeof meter.percent === "number" ? Math.max(0, Math.round(100 - meter.percent)) : undefined;
      const reset = formatResetDate(meter.resetsAt);
      const descParts = [meter.limited ? "Limit reached" : undefined, reset ? `Resets ${reset}` : undefined].filter(
        Boolean,
      );
      options.push({
        value: `go-${key}`,
        label: `${label} — ${pct !== undefined ? `${pct}% remaining` : "?"}`,
        ...(descParts.length > 0 ? { description: descParts.join(" · ") } : {}),
      });
    }
  }

  if (Array.isArray(data?.budgets)) {
    for (const budget of data.budgets) {
      const spent = typeof budget.spent === "number" ? `$${budget.spent.toFixed(2)}` : "?";
      const limit = typeof budget.limit === "number" ? `$${budget.limit.toFixed(2)}` : "?";
      const label =
        budget.coverage === "all"
          ? "Console Budget (All models)"
          : Array.isArray(budget.models) && budget.models.length > 0
            ? `Budget (${budget.models.map((m: any) => m.name ?? m.modelID).join(", ")})`
            : `Budget (${budget.id})`;
      const reset = formatResetDate(budget.resetsAt);
      options.push({
        value: `budget-${budget.id}`,
        label: `${label} — ${spent} / ${limit}`,
        ...(reset ? { description: `Resets ${reset}` } : {}),
      });
    }
  }

  if (options.length === 0) {
    const wsName = data?.workspace?.name ?? data?.workspace?.id ?? "Default";
    const usageURL = data?.workspace?.usageURL;
    options.push({
      value: "none",
      label: isGo ? "No active OpenCode Go allowance reported" : "No active Console budgets or Go allowance",
      description: usageURL ? `Workspace: ${wsName} · ${usageURL}` : `Workspace: ${wsName}`,
    });
  }

  return { title, options };
}

// OpenCode 2.4.4 exposes forms over HTTP but omits them from the plugin context.
async function showLimits(ctx: any, sessionID: string, result: LimitsResult): Promise<void> {
  const path = `/api/session/${sessionID}/form`;
  const api = (...args: string[]) => execFileAsync("opencode", ["api", ...args], { timeout: 15_000 });
  const form = ctx.session.form;
  try {
    const response = form ? await form.list({ sessionID }) : JSON.parse((await api("GET", path)).stdout);
    for (const previous of unwrap<any[]>(response) ?? []) {
      if (previous.metadata?.source !== FORM_SOURCE) continue;
      if (form) await form.cancel({ sessionID, formID: previous.id, message: "Refreshed" });
      else await api("DELETE", `${path}/${previous.id}`);
    }
  } catch {
    // Best-effort cleanup of stale limits forms.
  }

  const payload = {
    title: result.title,
    metadata: { source: FORM_SOURCE },
    fields: [
      {
        key: "limits",
        type: "string",
        title: "Tap any row or cancel to dismiss",
        required: false,
        options: result.options,
      },
    ],
  };
  if (form) await form.create({ sessionID, ...payload });
  else await api("POST", path, "--data", JSON.stringify(payload));
}

export default {
  id: "limits",
  async setup(ctx: any) {
    await ctx.command.transform((editor: any) => {
      editor.add({
        name: "limits",
        description: "Show current provider quota limits",
        execute: async ({ sessionID }: { sessionID: string }) => {
          const providerID = await resolveProviderID(ctx, sessionID);
          let result: LimitsResult;

          try {
            if (providerID === "antigravity-acp") {
              result = await getAntigravityLimits();
            } else if (providerID === "openai") {
              result = await getOpenAiLimits(ctx);
            } else if (providerID === "opencode-go" || providerID === "opencode") {
              result = await getOpenCodeLimits(ctx, providerID);
            } else if (providerID === "claude-agent") {
              result = {
                title: "Claude Limits",
                options: [
                  {
                    value: "ok",
                    label: "No CLI quota command available",
                    description: CLAUDE_DESCRIPTION,
                  },
                ],
              };
            } else {
              result = {
                title: "Provider Limits",
                options: [
                  {
                    value: "ok",
                    label: `No quota command for ${providerID ?? "unknown"}`,
                  },
                ],
              };
            }
          } catch (err: any) {
            result = {
              title: "Provider Limits",
              options: [
                {
                  value: "error",
                  label: `Failed to fetch limits for ${providerID ?? "unknown"}`,
                  description: err?.message ?? String(err),
                },
              ],
            };
          }

          await showLimits(ctx, sessionID, result);
        },
      });
    });
  },
};
