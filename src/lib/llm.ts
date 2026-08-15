import OpenAI from "openai";

const LLM_STUB = process.env.LLM_STUB === "1";
const LLM_BASE_URL = process.env.LLM_BASE_URL || "https://openrouter.ai/api/v1";
const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_MODEL = process.env.LLM_MODEL || "openrouter/free";
const LLM_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 30000);

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({
      baseURL: LLM_BASE_URL,
      apiKey: LLM_API_KEY || "unset",
      timeout: LLM_TIMEOUT_MS,
      maxRetries: 0, // we apply our own retry policy at the Inngest step level, not the SDK's silent default
    });
  }
  return client;
}

export class LLMAnswerInvalid extends Error {}

/**
 * Sends one decision prompt to the model and returns a strict "YES" or "NO".
 * Never returns raw model text to the caller — anything that isn't
 * unambiguously YES/NO throws, so the caller (an Inngest step) can retry
 * or fail loudly instead of silently branching on garbage.
 */
export async function askYesNo(prompt: string): Promise<"YES" | "NO"> {
  if (LLM_STUB) {
    // Deterministic stub for development: alternates based on a simple
    // hash of the prompt so different prompts can produce different
    // branches without spending any real quota.
    const hash = Array.from(prompt).reduce((acc, c) => acc + c.charCodeAt(0), 0);
    return hash % 2 === 0 ? "YES" : "NO";
  }

  const system =
    "You answer decision questions with exactly one word: YES or NO. " +
    "Never explain, never add punctuation, never say anything else. " +
    'If genuinely unsure, answer "NO".';

  const resp = await getClient().chat.completions.create({
    model: LLM_MODEL,
    temperature: 0,
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
  });

  const raw = (resp.choices[0]?.message?.content || "").trim().toUpperCase();

  if (raw === "YES" || raw === "NO") {
    return raw;
  }

  // Tolerate the model wrapping the word in light punctuation ("Yes.", "NO!")
  const cleaned = raw.replace(/[^A-Z]/g, "");
  if (cleaned === "YES" || cleaned === "NO") {
    return cleaned as "YES" | "NO";
  }

  throw new LLMAnswerInvalid(`Model returned an unusable answer: "${raw.slice(0, 100)}"`);
}
