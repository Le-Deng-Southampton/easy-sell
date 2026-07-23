import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AiProviderConfigurationError,
  AiProviderRequestError,
  DeepSeekChatProvider,
  GovernedAiProvider,
  MockAiProvider,
  OpenAiResponsesProvider,
  createAiProvider,
  getAiProviderStatus,
  resolveAiProviderName
} from "./index";

test("mock batch generation applies preferred and avoided feedback directions", async () => {
  const result = await new MockAiProvider().generate({
    type: "batch_generation",
    promptName: "batch-generation",
    promptVersion: "0.2.0",
    input: {
      productName: "示例商品",
      generation_count: 3,
      duration_options: [30],
      user_feedback: {
        signals_used: 2,
        preferred_directions: [{ angle: "真实场景问答", note: "用户愿意看" }],
        avoided_directions: [{ angle: "流程演示", note: "同质化" }]
      }
    }
  });

  const items = result.output.batch_items as Array<{ angle: string; script_brief: string }>;
  assert.equal(items[0]?.angle, "延展方向：真实场景问答");
  assert.equal(items.some((item) => item.angle === "流程演示"), false);
  assert.match(items[0]?.script_brief ?? "", /已吸收 2 条用户反馈/);
});

test("governed provider persists provenance and closure metadata", async () => {
  const input: Record<string, unknown> = { productId: "product_1", productName: "示例商品" };
  const result = await new GovernedAiProvider(new MockAiProvider()).generate({
    type: "product_analysis",
    promptName: "product-analysis",
    promptVersion: "0.1.0",
    systemPrompt: "分析商品",
    input
  });
  assert.ok(input._governance);
  assert.equal(result.governance?.closure.status, "passed");
  assert.ok(result.output._governance);
});

test("OpenAI provider sends a strict Responses API schema and parses token usage", async () => {
  let requestUrl = "";
  let requestBody: Record<string, unknown> = {};
  const fetchImpl: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        model: "gpt-5.6-sol-2026-07-01",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  rewritten_text: "全新原创表达",
                  changes: ["调整句式"],
                  risk_reduction_notes: ["不复用来源原文"]
                })
              }
            ]
          }
        ],
        usage: { input_tokens: 123, output_tokens: 45 }
      }),
      { status: 200, headers: { "Content-Type": "application/json", "x-request-id": "req_test" } }
    );
  };
  const provider = new OpenAiResponsesProvider({ apiKey: "test-key", fetchImpl });

  const result = await provider.generate({
    type: "rewrite_generation",
    promptName: "rewrite",
    promptVersion: "1.0.0",
    systemPrompt: "只输出结构化结果",
    input: { source_text: "来源文本" }
  });

  assert.equal(requestUrl, "https://api.openai.com/v1/responses");
  assert.equal(requestBody.model, "gpt-5.6-sol");
  assert.equal((requestBody.text as { format: { type: string } }).format.type, "json_schema");
  assert.equal((requestBody.text as { format: { strict: boolean } }).format.strict, true);
  assert.equal(result.model, "gpt-5.6-sol-2026-07-01");
  assert.equal(result.output.rewritten_text, "全新原创表达");
  assert.deepEqual(result.usage, { inputTokens: 123, outputTokens: 45, costCents: 0 });
});

test("OpenAI provider fails safely when the API key is missing", () => {
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const previousLegacyKey = process.env.AI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    assert.throws(() => new OpenAiResponsesProvider(), AiProviderConfigurationError);
  } finally {
    restoreEnvironmentValue("OPENAI_API_KEY", previousOpenAiKey);
    restoreEnvironmentValue("AI_API_KEY", previousLegacyKey);
  }
});

test("OpenAI provider exposes API failures without leaking the API key", async () => {
  const provider = new OpenAiResponsesProvider({
    apiKey: "secret-that-must-not-appear",
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: { message: "Incorrect API key provided: sk-secret_that_must_not_appear********" } }), {
        status: 403,
        headers: { "Content-Type": "application/json", "x-request-id": "req_denied" }
      })
  });

  await assert.rejects(
    provider.generate({
      type: "product_analysis",
      promptName: "analysis",
      promptVersion: "1.0.0",
      input: { productName: "测试商品" }
    }),
    (error: unknown) => {
      assert.ok(error instanceof AiProviderRequestError);
      assert.equal(error.status, 403);
      assert.equal(error.requestId, "req_denied");
      assert.match(error.message, /REDACTED_API_KEY/);
      assert.doesNotMatch(error.message, /secret_that_must_not_appear|secret-that-must-not-appear/);
      return true;
    }
  );
});

test("DeepSeek provider sends JSON Output chat completions and parses usage", async () => {
  let requestUrl = "";
  let requestBody: Record<string, unknown> = {};
  const fetchImpl: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        model: "deepseek-v4-flash",
        choices: [
          {
            message: {
              role: "assistant",
              content: JSON.stringify({
                rewritten_text: "全新原创表达",
                changes: ["调整句式"],
                risk_reduction_notes: ["不复用来源原文"]
              })
            },
            finish_reason: "stop"
          }
        ],
        usage: { prompt_tokens: 88, completion_tokens: 31 }
      }),
      { status: 200, headers: { "Content-Type": "application/json", "x-request-id": "ds_req_test" } }
    );
  };
  const provider = new DeepSeekChatProvider({ apiKey: "test-key", fetchImpl });
  const result = await provider.generate({
    type: "rewrite_generation",
    promptName: "rewrite",
    promptVersion: "1.0.0",
    systemPrompt: "只输出结构化结果",
    input: { source_text: "来源文本" }
  });

  assert.equal(requestUrl, "https://api.deepseek.com/chat/completions");
  assert.equal(requestBody.model, "deepseek-v4-flash");
  assert.deepEqual(requestBody.response_format, { type: "json_object" });
  assert.deepEqual(requestBody.thinking, { type: "disabled" });
  assert.match(
    ((requestBody.messages as Array<{ content: string }>)[0]?.content ?? ""),
    /Return exactly one valid JSON object/
  );
  assert.equal(result.output.rewritten_text, "全新原创表达");
  assert.deepEqual(result.usage, { inputTokens: 88, outputTokens: 31, costCents: 0 });
});

test("DeepSeek provider requires its server-side API key", () => {
  const previousKey = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  try {
    assert.throws(() => new DeepSeekChatProvider(), AiProviderConfigurationError);
  } finally {
    restoreEnvironmentValue("DEEPSEEK_API_KEY", previousKey);
  }
});

test("DeepSeek provider redacts API keys from upstream errors", async () => {
  const provider = new DeepSeekChatProvider({
    apiKey: "secret-that-must-not-appear",
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: { message: "Authentication fails for sk-private_key_that_must_not_appear" } }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      })
  });
  await assert.rejects(
    provider.generate({
      type: "product_analysis",
      promptName: "analysis",
      promptVersion: "1.0.0",
      input: { productName: "测试商品" }
    }),
    (error: unknown) => {
      assert.ok(error instanceof AiProviderRequestError);
      assert.match(error.message, /REDACTED_API_KEY/);
      assert.doesNotMatch(error.message, /private_key_that_must_not_appear|secret-that-must-not-appear/);
      return true;
    }
  );
});

test("provider selection never silently falls back to mock", () => {
  assert.throws(() => createAiProvider("unknown-provider"), /Unsupported AI_PROVIDER/);
  assert.equal(getAiProviderStatus("unknown-provider").ready, false);
});

test("all environments default to DeepSeek instead of silently enabling mock", () => {
  assert.equal(resolveAiProviderName(undefined, "production"), "deepseek");
  assert.equal(resolveAiProviderName(undefined, "development"), "deepseek");
  assert.equal(resolveAiProviderName("mock", "production"), "mock");
});

function restoreEnvironmentValue(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
