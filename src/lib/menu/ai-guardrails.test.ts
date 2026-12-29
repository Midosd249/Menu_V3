import assert from "node:assert/strict";
import test from "node:test";
import {
  aiChainBudget,
  aiMonthlyCreditLimit,
  aiOperationCredits,
  aiQuotaExhaustedMessage,
  createProviderCircuitBreaker,
  guardGuestAnswer,
} from "./ai-guardrails.ts";
import {
  callStructuredProvider,
  resetAiProviderCircuitBreakerForTests,
} from "./ai-providers.ts";

/* ---------------- plan quota (generous, env-overridable) ---------------- */

test("monthly AI credits are generous per plan and env-overridable", () => {
  assert.equal(aiMonthlyCreditLimit("free"), 5_000);
  assert.equal(aiMonthlyCreditLimit("starter"), 30_000);
  assert.equal(aiMonthlyCreditLimit("pro"), 100_000);
  assert.equal(aiMonthlyCreditLimit("unknown-plan"), 5_000);
  assert.equal(aiMonthlyCreditLimit(null), 5_000);
  assert.equal(aiMonthlyCreditLimit("free", { AI_MONTHLY_CREDITS_FREE: "9000" }), 9_000);
  assert.equal(aiMonthlyCreditLimit("pro", { AI_MONTHLY_CREDITS_PRO: "unlimited" }), Number.POSITIVE_INFINITY);
  assert.equal(aiMonthlyCreditLimit("free", { AI_MONTHLY_CREDITS_FREE: "garbage" }), 5_000);
});

test("operation credit weights charge heavy surfaces more", () => {
  assert.equal(aiOperationCredits("guest.menu_assistant"), 1);
  assert.equal(aiOperationCredits("menu.description"), 1);
  assert.equal(aiOperationCredits("menu.qa"), 5);
  assert.equal(aiOperationCredits("menu.onboarding.text.extract"), 5);
  assert.equal(aiOperationCredits("menu.onboarding.organize"), 5);
  assert.equal(aiOperationCredits("document.extract"), 25);
});

test("quota-exhausted message is clear Arabic with renewal and upgrade path", () => {
  const message = aiQuotaExhaustedMessage("free", 5_000);
  assert.match(message, /رصيد الذكاء الاصطناعي الشهري/);
  assert.match(message, /المجانية/);
  assert.match(message, /يتجدد/);
  assert.match(message, /الترقية/);
});

/* ---------------- guest answer safety filter ---------------- */

test("guest filter rejects allergen-absence and health claims in Arabic and English", () => {
  assert.equal(guardGuestAnswer({ answerAr: "هذا الطبق خالٍ من الغلوتين", answerEn: "ok" }, [20]).ok, false);
  assert.equal(guardGuestAnswer({ answerAr: "لا يحتوي على مكسرات", answerEn: "ok" }, [20]).ok, false);
  assert.equal(guardGuestAnswer({ answerAr: "آمن لمرضى السكري", answerEn: "ok" }, [20]).ok, false);
  assert.equal(guardGuestAnswer({ answerAr: "حسناً", answerEn: "This dish is gluten-free" }, [20]).ok, false);
  assert.equal(guardGuestAnswer({ answerAr: "حسناً", answerEn: "Safe for people with nut allergy" }, [20]).ok, false);
  assert.equal(guardGuestAnswer({ answerAr: "يخفض السكر في الدم", answerEn: "ok" }, [20]).ok, false);
});

test("guest filter rejects invented prices but accepts catalog prices", () => {
  assert.deepEqual(
    guardGuestAnswer({ answerAr: "سعره 99 ريال", answerEn: "It costs 99 SAR" }, [20, 35]),
    { ok: false, reason: "invented_price" },
  );
  assert.equal(guardGuestAnswer({ answerAr: "سعره ٣٥ ريال", answerEn: "It costs 35 SAR" }, [20, 35]).ok, true);
  assert.equal(guardGuestAnswer({ answerAr: "من الأصناف الخفيفة عندنا السلطة", answerEn: "A light option is the salad" }, [20]).ok, true);
});

test("guest filter rejects external links and phone numbers", () => {
  assert.equal(guardGuestAnswer({ answerAr: "زر https://example.com", answerEn: "ok" }, []).ok, false);
  assert.equal(guardGuestAnswer({ answerAr: "اتصل 0512345678", answerEn: "ok" }, []).ok, false);
});

/* ---------------- chain budget + circuit breaker ---------------- */

test("chain budget defaults bound attempts and deadline, env can raise them", () => {
  const budget = aiChainBudget({});
  assert.equal(budget.maxAttempts, 14);
  assert.equal(budget.maxKeysPerProvider, 6);
  assert.equal(budget.deadlineMs, 120_000);
  assert.equal(aiChainBudget({ AI_MAX_PROVIDER_ATTEMPTS: "18" }).maxAttempts, 18);
  assert.equal(aiChainBudget({ AI_CHAIN_DEADLINE_MS: "999999999" }).deadlineMs, 300_000);
});

test("circuit breaker opens after repeated failures and half-opens after cooldown", () => {
  let now = 1_000_000;
  const breaker = createProviderCircuitBreaker({ threshold: 3, cooldownMs: 60_000, now: () => now });
  assert.equal(breaker.allow("groq"), true);
  breaker.recordFailure("groq");
  breaker.recordFailure("groq");
  assert.equal(breaker.allow("groq"), true);
  breaker.recordFailure("groq");
  assert.equal(breaker.allow("groq"), false);
  assert.equal(breaker.isOpen("groq"), true);
  now += 60_001;
  assert.equal(breaker.allow("groq"), true);
  breaker.recordSuccess("groq");
  assert.equal(breaker.isOpen("groq"), false);
});

/* ---------------- provider dispatch: keys never cross hosts ---------------- */

const AI_ENV_NAMES = [
  "AI_PROVIDER", "AI_PROVIDER_ORDER", "AI_MULTIMODAL_PROVIDER_ORDER",
  "AI_MAX_PROVIDER_ATTEMPTS", "AI_MAX_KEYS_PER_PROVIDER",
  "AI_CHAIN_DEADLINE_MS", "AI_ATTEMPT_TIMEOUT_MS",
  "INCEPTION_API_KEY", "INCEPTION_API_KEY_2", "INCEPTION_API_KEY_3",
  "INCEPTION_API_KEY_4", "INCEPTION_API_KEY_5", "INCEPTION_API_KEY_6",
  "GOOGLE_GEMINI_API_KEY", "ZAI_API_KEY", "OPENROUTER_API_KEY", "XKIRO_API_KEY",
  "GROQ_API_KEY", "NVIDIA_API_KEY", "NVIDIA_API_KEY_2",
  "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "CEREBRAS_API_KEY",
  "TYPESAFE_API_KEY", "TYPESAFE_API_KEY_2", "TYPESAFE_API_KEY_3",
  "MISTRAL_API_KEY", "XKIRO_VISION_MODEL",
];

type CapturedCall = { url: string; authorization: string; body: string };

function installFetchMock(handler: (call: CapturedCall) => Response) {
  const calls: CapturedCall[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const call: CapturedCall = {
      url: String(input),
      authorization: headers.Authorization ?? headers["x-goog-api-key"] ?? "",
      body: typeof init?.body === "string" ? init.body : "",
    };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function withCleanAiEnv(env: Record<string, string>) {
  const saved = new Map(AI_ENV_NAMES.map((name) => [name, process.env[name]]));
  for (const name of AI_ENV_NAMES) delete process.env[name];
  Object.assign(process.env, env);
  resetAiProviderCircuitBreakerForTests();
  return () => {
    for (const name of AI_ENV_NAMES) {
      const value = saved.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    resetAiProviderCircuitBreakerForTests();
  };
}

const structuredArgs = {
  prompt: "Say ok",
  systemPrompt: "test",
  responseFormat: { name: "t", strict: true, schema: { type: "object" } },
  maxTokens: 100,
  temperature: 0,
  operation: "test.op",
};

function okChatResponse() {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

test("cloudflare token is sent only to api.cloudflare.com with the account id", async () => {
  const restoreEnv = withCleanAiEnv({
    AI_PROVIDER_ORDER: "cloudflare",
    CLOUDFLARE_API_TOKEN: "cf-secret-token",
    CLOUDFLARE_ACCOUNT_ID: "acct-123",
  });
  const mock = installFetchMock(() => okChatResponse());
  try {
    const result = await callStructuredProvider(structuredArgs);
    assert.equal(result.ok, true);
    assert.equal(mock.calls.length, 1);
    assert.match(mock.calls[0].url, /^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/acct-123\/ai\/v1\//);
    assert.equal(mock.calls[0].authorization, "Bearer cf-secret-token");
  } finally {
    mock.restore();
    restoreEnv();
  }
});

test("cloudflare without account id is safely disabled and its token reaches no host", async () => {
  const restoreEnv = withCleanAiEnv({
    AI_PROVIDER_ORDER: "cloudflare,xkiro",
    CLOUDFLARE_API_TOKEN: "cf-secret-token",
    // No CLOUDFLARE_ACCOUNT_ID: provider must be skipped entirely.
    XKIRO_API_KEY: "xkiro-key",
  });
  const mock = installFetchMock(() => okChatResponse());
  try {
    const result = await callStructuredProvider(structuredArgs);
    assert.equal(result.ok, true);
    assert.equal(mock.calls.length, 1);
    assert.match(mock.calls[0].url, /^https:\/\/api\.xkiro\.com\//);
    assert.equal(mock.calls[0].authorization, "Bearer xkiro-key");
    for (const call of mock.calls) {
      assert.ok(!call.url.includes("cf-secret-token"));
      assert.ok(!call.authorization.includes("cf-secret-token"));
      assert.ok(!call.body.includes("cf-secret-token"));
    }
  } finally {
    mock.restore();
    restoreEnv();
  }
});

test("full-pool failure stays within attempt budget and no key crosses hosts", async () => {
  const restoreEnv = withCleanAiEnv({
    INCEPTION_API_KEY: "mercury-1", INCEPTION_API_KEY_2: "mercury-2",
    INCEPTION_API_KEY_3: "mercury-3", INCEPTION_API_KEY_4: "mercury-4",
    INCEPTION_API_KEY_5: "mercury-5", INCEPTION_API_KEY_6: "mercury-6",
    GOOGLE_GEMINI_API_KEY: "gemini-key", ZAI_API_KEY: "zai-key",
    OPENROUTER_API_KEY: "openrouter-key", XKIRO_API_KEY: "xkiro-key",
    GROQ_API_KEY: "groq-key", NVIDIA_API_KEY: "nvidia-1", NVIDIA_API_KEY_2: "nvidia-2",
    CLOUDFLARE_API_TOKEN: "cf-secret-token", CLOUDFLARE_ACCOUNT_ID: "acct-123",
    CEREBRAS_API_KEY: "cerebras-key",
  });
  const mock = installFetchMock(() => new Response("{}", { status: 500 }));
  try {
    const result = await callStructuredProvider(structuredArgs);
    assert.equal(result.ok, false);
    // Bounded chain: capped at 14 execution attempts by default.
    assert.ok(mock.calls.length <= 14, `expected <=14 attempts, got ${mock.calls.length}`);
    const hostKeyRules: Array<[RegExp, RegExp]> = [
      [/api\.inceptionlabs\.ai/, /^Bearer mercury-\d$/],
      [/generativelanguage\.googleapis\.com/, /^gemini-key$/],
      [/api\.z\.ai/, /^Bearer zai-key$/],
      [/openrouter\.ai/, /^Bearer openrouter-key$/],
      [/api\.xkiro\.com/, /^Bearer xkiro-key$/],
      [/api\.groq\.com/, /^Bearer groq-key$/],
      [/integrate\.api\.nvidia\.com/, /^Bearer nvidia-\d$/],
      [/api\.cloudflare\.com/, /^Bearer cf-secret-token$/],
      [/api\.cerebras\.ai/, /^Bearer cerebras-key$/],
    ];
    for (const call of mock.calls) {
      const rule = hostKeyRules.find(([host]) => host.test(call.url));
      assert.ok(rule, `unexpected host ${call.url}`);
      assert.match(call.authorization, rule[1], `key/host mismatch for ${call.url}`);
    }
    // The Cloudflare token appears in exactly its own host's calls.
    const cfLeaks = mock.calls.filter(
      (call) => call.authorization.includes("cf-secret-token") && !call.url.includes("api.cloudflare.com"),
    );
    assert.equal(cfLeaks.length, 0);
  } finally {
    mock.restore();
    restoreEnv();
  }
});

test("attempt budget env cap is honored", async () => {
  const restoreEnv = withCleanAiEnv({
    AI_MAX_PROVIDER_ATTEMPTS: "2",
    INCEPTION_API_KEY: "mercury-1", INCEPTION_API_KEY_2: "mercury-2",
    INCEPTION_API_KEY_3: "mercury-3", GOOGLE_GEMINI_API_KEY: "gemini-key",
  });
  const mock = installFetchMock(() => new Response("{}", { status: 503 }));
  try {
    const result = await callStructuredProvider(structuredArgs);
    assert.equal(result.ok, false);
    assert.equal(mock.calls.length, 2);
  } finally {
    mock.restore();
    restoreEnv();
  }
});

test("guest budget is latency-tight but can walk past dead keys", () => {
  const guest = aiChainBudget({}, "guest.menu_assistant");
  assert.equal(guest.deadlineMs, 30_000);
  assert.equal(guest.attemptTimeoutMs, 10_000);
  assert.equal(guest.maxKeysPerProvider, 6);
});

test("401 keys are remembered and skipped; the one alive key answers next time first", async () => {
  const restoreEnv = withCleanAiEnv({
    AI_PROVIDER_ORDER: "mercury",
    INCEPTION_API_KEY: "dead-1",
    INCEPTION_API_KEY_2: "alive-2",
    INCEPTION_API_KEY_3: "dead-3",
  });
  const mock = installFetchMock((call) =>
    call.authorization === "Bearer alive-2"
      ? okChatResponse()
      : new Response("{}", { status: 401 }),
  );
  try {
    const first = await callStructuredProvider(structuredArgs);
    assert.equal(first.ok, true);
    assert.equal(mock.calls.length, 2); // dead-1, then alive-2
    const second = await callStructuredProvider(structuredArgs);
    assert.equal(second.ok, true);
    // Proven key first, dead keys never retried.
    assert.equal(mock.calls.length, 3);
    assert.equal(mock.calls[2].authorization, "Bearer alive-2");
  } finally {
    mock.restore();
    restoreEnv();
  }
});

test("402/410 provider failure stops the key loop and skips the provider after", async () => {
  const restoreEnv = withCleanAiEnv({
    AI_PROVIDER_ORDER: "nvidia,groq",
    NVIDIA_API_KEY: "nv-1",
    NVIDIA_API_KEY_2: "nv-2",
    GROQ_API_KEY: "groq-key",
  });
  const mock = installFetchMock((call) =>
    call.url.includes("nvidia")
      ? new Response("{}", { status: 410 })
      : okChatResponse(),
  );
  try {
    const first = await callStructuredProvider(structuredArgs);
    assert.equal(first.ok, true);
    // One NVIDIA attempt only (not both keys), then Groq.
    assert.equal(mock.calls.filter((c) => c.url.includes("nvidia")).length, 1);
    const second = await callStructuredProvider(structuredArgs);
    assert.equal(second.ok, true);
    // Long cooldown: NVIDIA not retried at all.
    assert.equal(mock.calls.filter((c) => c.url.includes("nvidia")).length, 1);
  } finally {
    mock.restore();
    restoreEnv();
  }
});
