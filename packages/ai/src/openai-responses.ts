import type { GenerationType } from "@content-growth/types";
import type { AiGenerateInput, AiGenerateResult, AiProvider } from "./index";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-5.6-sol";
const DEFAULT_TIMEOUT_MS = 90_000;
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";

type FetchImplementation = typeof globalThis.fetch;

export interface OpenAiResponsesProviderOptions {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: FetchImplementation;
}

export interface AiProviderStatus {
  provider: string;
  ready: boolean;
  model: string | null;
  reason: string | null;
}

export class AiProviderConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiProviderConfigurationError";
  }
}

export class AiProviderRequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
    readonly requestId: string | null = null
  ) {
    super(message);
    this.name = "AiProviderRequestError";
  }
}

export class OpenAiResponsesProvider implements AiProvider {
  readonly name = "openai-responses";
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchImplementation;

  constructor(options: OpenAiResponsesProviderOptions = {}) {
    this.apiKey = options.apiKey?.trim() || readOpenAiApiKey();
    if (!this.apiKey) {
      throw new AiProviderConfigurationError(
        "OpenAI API key is missing. Set OPENAI_API_KEY (preferred) or AI_API_KEY."
      );
    }
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? process.env.OPENAI_BASE_URL ?? DEFAULT_BASE_URL);
    this.model = options.model?.trim() || process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
    this.timeoutMs = normalizeTimeout(options.timeoutMs ?? Number(process.env.OPENAI_TIMEOUT_MS));
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (typeof this.fetchImpl !== "function") {
      throw new AiProviderConfigurationError("The current runtime does not provide fetch().");
    }
  }

  async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;

    try {
      response = await this.fetchImpl(`${this.baseUrl}/responses`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: this.model,
          instructions: input.systemPrompt,
          input: buildUserInput(input),
          text: {
            format: {
              type: "json_schema",
              name: schemaName(input.type),
              strict: true,
              schema: schemaFor(input.type)
            }
          },
          max_output_tokens: 4_000,
          store: false
        }),
        signal: controller.signal
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new AiProviderRequestError(`OpenAI request timed out after ${this.timeoutMs} ms.`);
      }
      throw new AiProviderRequestError(
        `OpenAI request failed: ${error instanceof Error ? error.message : "unknown network error"}`
      );
    } finally {
      clearTimeout(timeout);
    }

    const requestId = response.headers.get("x-request-id");
    const payload = await readJsonResponse(response);
    if (!response.ok) {
      throw new AiProviderRequestError(readApiError(payload, response.status), response.status, requestId);
    }

    const outputText = extractOutputText(payload);
    if (!outputText) {
      throw new AiProviderRequestError("OpenAI returned no structured text output.", response.status, requestId);
    }

    let output: unknown;
    try {
      output = JSON.parse(outputText);
    } catch {
      throw new AiProviderRequestError("OpenAI returned invalid structured JSON.", response.status, requestId);
    }
    if (!isRecord(output)) {
      throw new AiProviderRequestError("OpenAI structured output must be a JSON object.", response.status, requestId);
    }

    const usage = isRecord(payload.usage) ? payload.usage : {};
    return {
      model: readString(payload.model) || this.model,
      output,
      usage: {
        inputTokens: readFiniteNumber(usage.input_tokens),
        outputTokens: readFiniteNumber(usage.output_tokens),
        costCents: 0
      }
    };
  }
}

export function getAiProviderStatus(provider?: string): AiProviderStatus {
  const normalized = resolveAiProviderName(provider);
  if (normalized === "mock") {
    return { provider: "mock", ready: true, model: "mock-commercial-model", reason: null };
  }
  if (normalized === "openai" || normalized === "openai-responses") {
    const ready = Boolean(readOpenAiApiKey());
    return {
      provider: "openai-responses",
      ready,
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
      reason: ready ? null : "missing_api_key"
    };
  }
  if (normalized === "deepseek" || normalized === "deepseek-chat") {
    const ready = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
    return {
      provider: "deepseek-chat",
      ready,
      model: process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL,
      reason: ready ? null : "missing_api_key"
    };
  }
  return { provider: normalized || "unknown", ready: false, model: null, reason: "unsupported_provider" };
}

export function resolveAiProviderName(provider?: string, nodeEnv = process.env.NODE_ENV): string {
  const configured = (provider ?? process.env.AI_PROVIDER)?.trim().toLowerCase();
  if (configured) {
    return configured;
  }
  return "deepseek";
}

function readOpenAiApiKey(): string {
  return process.env.OPENAI_API_KEY?.trim() || process.env.AI_API_KEY?.trim() || "";
}

function normalizeBaseUrl(value: string): string {
  const normalized = value.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    throw new AiProviderConfigurationError("OPENAI_BASE_URL must be a valid absolute URL.");
  }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new AiProviderConfigurationError("OPENAI_BASE_URL must use HTTPS unless it targets localhost.");
  }
  return normalized;
}

function normalizeTimeout(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return DEFAULT_TIMEOUT_MS;
  }
  return Math.min(Math.max(Math.floor(value), 1_000), 300_000);
}

function buildUserInput(input: AiGenerateInput): string {
  return JSON.stringify({
    task: input.type,
    prompt_name: input.promptName,
    prompt_version: input.promptVersion,
    payload: input.input
  });
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  try {
    const payload: unknown = await response.json();
    return isRecord(payload) ? payload : {};
  } catch {
    return {};
  }
}

function readApiError(payload: Record<string, unknown>, status: number): string {
  const error = isRecord(payload.error) ? payload.error : {};
  const message = sanitizeApiError(readString(error.message));
  return message ? `OpenAI request failed (${status}): ${message}` : `OpenAI request failed with HTTP ${status}.`;
}

function sanitizeApiError(message: string): string {
  return message
    .replace(/sk-[a-z0-9_*\-]{8,}/gi, "[REDACTED_API_KEY]")
    .replace(/Bearer\s+[a-z0-9._*\-]+/gi, "Bearer [REDACTED]");
}

function extractOutputText(payload: Record<string, unknown>): string {
  const direct = readString(payload.output_text);
  if (direct) {
    return direct;
  }
  if (!Array.isArray(payload.output)) {
    return "";
  }
  for (const item of payload.output) {
    if (!isRecord(item) || !Array.isArray(item.content)) {
      continue;
    }
    for (const content of item.content) {
      if (isRecord(content) && content.type === "output_text") {
        const text = readString(content.text);
        if (text) {
          return text;
        }
      }
    }
  }
  return "";
}

function schemaName(type: GenerationType): string {
  return `${type.replace(/[^a-z0-9_]/gi, "_")}_result`;
}

function stringArraySchema(): Record<string, unknown> {
  return { type: "array", items: { type: "string" } };
}

function objectSchema(
  properties: Record<string, unknown>,
  required = Object.keys(properties)
): Record<string, unknown> {
  return { type: "object", properties, required, additionalProperties: false };
}

export function schemaFor(type: GenerationType): Record<string, unknown> {
  switch (type) {
    case "product_analysis":
      return objectSchema({
        advantages: stringArraySchema(),
        weaknesses: stringArraySchema(),
        buyingReasons: stringArraySchema(),
        customerConcerns: stringArraySchema(),
        contentOpportunities: stringArraySchema(),
        riskNotes: stringArraySchema()
      });
    case "content_angle_generation":
      return objectSchema({
        angles: {
          type: "array",
          items: objectSchema({
            title: { type: "string" },
            reason: { type: "string" },
            target_audience: { type: "string" },
            shooting_scene: { type: "string" },
            risk_note: { type: "string" }
          })
        }
      });
    case "competitor_breakdown":
      return objectSchema({
        hook_type: { type: "string" },
        structure_steps: stringArraySchema(),
        selling_point_order: stringArraySchema(),
        conversion_pattern: { type: "string" },
        structure_tags: stringArraySchema(),
        do_not_copy_notes: stringArraySchema()
      });
    case "script_generation":
      return objectSchema({
        title: { type: "string" },
        duration_seconds: { type: "number" },
        hook: { type: "string" },
        sections: {
          type: "array",
          items: objectSchema({
            name: { type: "string" },
            voiceover: { type: "string" },
            visual_hint: { type: "string" }
          })
        },
        cta: { type: "string" },
        risk_notes: stringArraySchema()
      });
    case "shot_plan_generation":
      return objectSchema({
        shots: {
          type: "array",
          items: objectSchema({
            index: { type: "number" },
            duration: { type: "string" },
            visual: { type: "string" },
            action: { type: "string" },
            voiceover: { type: "string" }
          })
        },
        subtitles: stringArraySchema(),
        cover_copies: stringArraySchema(),
        shooting_checklist: stringArraySchema()
      });
    case "rewrite_generation":
      return objectSchema({
        rewritten_text: { type: "string" },
        changes: stringArraySchema(),
        risk_reduction_notes: stringArraySchema()
      });
    case "platform_rewrite":
      return objectSchema({
        variants: {
          type: "array",
          items: objectSchema({
            platform: { type: "string" },
            title: { type: "string" },
            hook: { type: "string" },
            body: stringArraySchema(),
            cta: { type: "string" },
            hashtags: stringArraySchema(),
            notes: stringArraySchema()
          })
        }
      });
    case "batch_generation":
      return objectSchema({
        batch_items: {
          type: "array",
          items: objectSchema({
            angle: { type: "string" },
            duration_seconds: { type: "number" },
            script_brief: { type: "string" }
          })
        }
      });
    default:
      return objectSchema({
        summary: { type: "string" },
        items: stringArraySchema()
      });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readFiniteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}
