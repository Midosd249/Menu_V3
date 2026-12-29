import type { AiCapability } from "./ai-capabilities.ts";

export type AiProviderFamily =
  | "mercury" | "gemini" | "zai" | "openrouter" | "xkiro"
  | "typesafe" | "nvidia" | "groq" | "cloudflare" | "cerebras" | "mistral" | "deepgram";

export type AiProviderTransport =
  | "openai_compatible" | "gemini_native" | "typesafe_system_one"
  | "mistral_document_ai" | "deepgram_stt";

export type AiProviderRole =
  | "execution" | "decision_orchestrator" | "document_specialist" | "audio_specialist";

export type AiProviderLifecycle = "active" | "planned";

export type AiProviderDescriptor = {
  id: AiProviderFamily;
  lifecycle: AiProviderLifecycle;
  transport: AiProviderTransport;
  role: AiProviderRole;
  candidateCapabilities: readonly AiCapability[];
  runtimeEligible: boolean;
  modelSelection: "fixed_default" | "configured" | "dynamic_catalog" | "typed_decision";
  keyPoolSize: number;
  notes: string;
};

export const AI_PROVIDER_REGISTRY: Readonly<Record<AiProviderFamily, AiProviderDescriptor>> = {
  mercury: { id:"mercury", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:6, notes:"Inception/Mercury. Live key test 2026-12-29: only 1 of 6 keys alive (rest 401); dead keys are remembered and skipped per instance." },
  gemini: { id:"gemini", lifecycle:"active", transport:"gemini_native", role:"execution", candidateCapabilities:["structured","image","pdf"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Existing structured and multimodal provider; exact model capabilities remain model-specific." },
  zai: { id:"zai", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured","image","pdf"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Existing structured and multimodal path." },
  openrouter: { id:"openrouter", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured","image","pdf"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Existing OpenAI-compatible fallback; actual capabilities are model-specific." },
  xkiro: { id:"xkiro", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Existing text path; vision remains explicit opt-in." },
  typesafe: { id:"typesafe", lifecycle:"active", transport:"typesafe_system_one", role:"decision_orchestrator", candidateCapabilities:["typed_decision"], runtimeEligible:true, modelSelection:"typed_decision", keyPoolSize:3, notes:"Jev/System One is the optional high-level decision layer; execution still falls back to validated providers when Jev is unavailable or low-confidence." },
  nvidia: { id:"nvidia", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured"], runtimeEligible:true, modelSelection:"dynamic_catalog", keyPoolSize:2, notes:"NVIDIA hosted catalog, text-only. Previous default model retired (410, verified 2026-12-29); default model must be a live-verified free endpoint." },
  groq: { id:"groq", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Groq structured execution adapter verified against the current OpenAI-compatible Chat Completions and Structured Outputs contract; model is configurable with a production default." },
  cloudflare: { id:"cloudflare", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured"], runtimeEligible:true, modelSelection:"dynamic_catalog", keyPoolSize:1, notes:"Workers AI OpenAI-compatible structured execution; Account ID and API token are required." },
  cerebras: { id:"cerebras", lifecycle:"active", transport:"openai_compatible", role:"execution", candidateCapabilities:["structured"], runtimeEligible:true, modelSelection:"dynamic_catalog", keyPoolSize:1, notes:"Cerebras verified 402 (no balance) 2026-12-29: removed from the default structured order; AI_PROVIDER_ORDER can re-add it after topping up." },
  mistral: { id:"mistral", lifecycle:"active", transport:"mistral_document_ai", role:"document_specialist", candidateCapabilities:["ocr_document","image","pdf"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Mistral OCR verified 402 (no subscription) 2026-12-29: opt-in via AI_MISTRAL_OCR_ENABLED=1 after subscribing; generic text routing remains isolated." },
  deepgram: { id:"deepgram", lifecycle:"active", transport:"deepgram_stt", role:"audio_specialist", candidateCapabilities:["audio_stt"], runtimeEligible:true, modelSelection:"configured", keyPoolSize:1, notes:"Deepgram pre-recorded STT specialist via POST /v1/listen; isolated from generic LLM routing and streaming transport." },
};

export function getAiProviderDescriptor(provider: AiProviderFamily): AiProviderDescriptor {
  return AI_PROVIDER_REGISTRY[provider];
}

export function getRuntimeEligibleProviders(capability: AiCapability): AiProviderFamily[] {
  return Object.values(AI_PROVIDER_REGISTRY)
    .filter((descriptor) => descriptor.runtimeEligible && descriptor.candidateCapabilities.includes(capability))
    .map((descriptor) => descriptor.id);
}
