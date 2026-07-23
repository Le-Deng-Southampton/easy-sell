import type { AiGenerateInput, AiGenerateResult, AiProvider } from "./index";
import {
  AiProviderConfigurationError,
  AiProviderRequestError,
  schemaFor
} from "./openai-responses";

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";
const DEFAULT_TIMEOUT_MS = 90_000;

type FetchImplementation = typeof globalThis.fetch;

export interface DeepSeekChatProviderOptions {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: FetchImplementation;
}

export class DeepSeekChatProvider implements AiProvider {
  readonly name = "deepseek-chat";
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchImplementation;

  constructor(options: DeepSeekChatProviderOptions = {}) {
    this.apiKey = options.apiKey?.trim() || readDeepSeekApiKey();
    if (!this.apiKey) {
      throw new AiProviderConfigurationError("DeepSeek API key is missing. Set DEEPSEEK_API_KEY.");
    }
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? process.env.DEEPSEEK_BASE_URL ?? DEFAULT_BASE_URL);
    this.model = options.model?.trim() || process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL;
    this.timeoutMs = normalizeTimeout(options.timeoutMs ?? Number(process.env.DEEPSEEK_TIMEOUT_MS));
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
      response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            {
              role: "system",
              content: buildSystemPrompt(input)
            },
            {
              role: "user",
              content: JSON.stringify({
                task: input.type,
                prompt_name: input.promptName,
                prompt_version: input.promptVersion,
                payload: input.input
              })
            }
          ],
          response_format: { type: "json_object" },
          thinking: { type: "disabled" },
          max_tokens: 4_000,
          stream: false
        }),
        signal: controller.signal
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new AiProviderRequestError(`DeepSeek request timed out after ${this.timeoutMs} ms.`);
      }
      throw new AiProviderRequestError(
        `DeepSeek request failed: ${error instanceof Error ? error.message : "unknown network error"}`
      );
    } finally {
      clearTimeout(timeout);
    }

    const requestId = response.headers.get("x-request-id") ?? response.headers.get("x-ds-request-id");
    const payload = await readJsonResponse(response);
    if (!response.ok) {
      throw new AiProviderRequestError(readApiError(payload, response.status), response.status, requestId);
    }

    const outputText = extractOutputText(payload);
    if (!outputText) {
      throw new AiProviderRequestError("DeepSeek returned no structured text output.", response.status, requestId);
    }

    let output: unknown;
    try {
      output = JSON.parse(stripCodeFence(outputText));
    } catch {
      throw new AiProviderRequestError("DeepSeek returned invalid structured JSON.", response.status, requestId);
    }
    if (!isRecord(output)) {
      throw new AiProviderRequestError("DeepSeek structured output must be a JSON object.", response.status, requestId);
    }

    const usage = isRecord(payload.usage) ? payload.usage : {};
    return {
      model: readString(payload.model) || this.model,
      output,
      usage: {
        inputTokens: readFiniteNumber(usage.prompt_tokens),
        outputTokens: readFiniteNumber(usage.completion_tokens),
        costCents: 0
      }
    };
  }
}

export function readDeepSeekApiKey(): string {
  return process.env.DEEPSEEK_API_KEY?.trim() || "";
}

export function deepSeekModel(): string {
  return process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL;
}

function buildSystemPrompt(input: AiGenerateInput): string {
  return [
    input.systemPrompt?.trim() || "You generate structured commercial content.",
    "Return exactly one valid JSON object. Do not use Markdown or code fences.",
    `The JSON object must conform to this schema: ${JSON.stringify(schemaFor(input.type))}`
  ].join("\n\n");
}

function normalizeBaseUrl(value: string): string {
  const normalized = value.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    throw new AiProviderConfigurationError("DEEPSEEK_BASE_URL must be a valid absolute URL.");
  }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new AiProviderConfigurationError("DEEPSEEK_BASE_URL must use HTTPS unless it targets localhost.");
  }
  return normalized;
}

function normalizeTimeout(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return DEFAULT_TIMEOUT_MS;
  }
  return Math.min(Math.max(Math.floor(value), 1_000), 300_000);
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
  return message ? `DeepSeek request failed (${status}): ${message}` : `DeepSeek request failed with HTTP ${status}.`;
}

function sanitizeApiError(message: string): string {
  return message
    .replace(/sk-[a-z0-9_*\-]{8,}/gi, "[REDACTED_API_KEY]")
    .replace(/Bearer\s+[a-z0-9._*\-]+/gi, "Bearer [REDACTED]");
}

function extractOutputText(payload: Record<string, unknown>): string {
  if (!Array.isArray(payload.choices)) {
    return "";
  }
  const choice = payload.choices.find(isRecord);
  const message = choice && isRecord(choice.message) ? choice.message : {};
  return readString(message.content);
}

function stripCodeFence(value: string): string {
  return value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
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
