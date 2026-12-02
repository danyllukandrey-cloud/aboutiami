import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { CompanionError, INSTRUCTIONS, MAX_STEPS, type CompanionRequest, type ProviderReply } from "./shared";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/** Claude via the Messages API; the SDK tool runner drives the tool-call loop. */
export async function askClaude(req: CompanionRequest): Promise<ProviderReply> {
  const client = new Anthropic();
  const usage = { model: MODEL, inputTokens: 0, outputTokens: 0 };

  const runner = client.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium" },
    // If a safety classifier declines a request, the API retries it on a fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [
      { type: "text", text: INSTRUCTIONS },
      { type: "text", text: `Знімок даних користувача:\n\n${req.snapshot}` },
    ],
    tools: req.tools.map((tool) =>
      betaZodTool({ name: tool.name, description: tool.description, inputSchema: tool.schema, run: (input) => tool.run(input) }),
    ),
    max_iterations: MAX_STEPS,
    messages: [
      ...req.history.map((turn) => ({
        role: turn.role === "me" ? ("user" as const) : ("assistant" as const),
        content: turn.text,
      })),
      { role: "user" as const, content: req.message },
    ],
  });

  let final: Anthropic.Beta.BetaMessage | undefined;
  try {
    for await (const step of runner) {
      final = step;
      usage.model = step.model;
      usage.inputTokens +=
        step.usage.input_tokens + (step.usage.cache_read_input_tokens ?? 0) + (step.usage.cache_creation_input_tokens ?? 0);
      usage.outputTokens += step.usage.output_tokens;
    }
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      throw new CompanionError("Ключ Anthropic API недійсний. Перевір ANTHROPIC_API_KEY.", 503);
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new CompanionError("Забагато запитів до Claude. Спробуй за хвилину.", 429);
    }
    if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) {
      throw new CompanionError("На рахунку Anthropic API немає коштів — поповни баланс, і Claude запрацює.", 402);
    }
    if (error instanceof Anthropic.APIError) {
      console.error("anthropic API error", error.status, error.message);
      throw new CompanionError("Claude зараз недоступний. Спробуй ще раз.", 502);
    }
    throw error;
  }

  if (!final) throw new CompanionError("Claude не відповів. Спробуй ще раз.", 502);
  if (final.stop_reason === "refusal") {
    return { ...usage, reply: "На це я відповісти не можу. Спробуй сформулювати інакше." };
  }
  const reply = final.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
  return { ...usage, reply: reply || (final.stop_reason === "max_tokens" ? "Відповідь вийшла задовгою. Спитай вужче." : "Готово.") };
}
