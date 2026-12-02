import OpenAI from "openai";
import { z } from "zod";
import { CompanionError, INSTRUCTIONS, MAX_STEPS, type CompanionRequest, type ProviderReply } from "./shared";

const MODEL = process.env.OPENAI_MODEL || "gpt-6.2-sol";
/** Low keeps a chat reply fast; the model still thinks before it files things. */
const EFFORT = (process.env.OPENAI_REASONING_EFFORT || "low") as OpenAI.ReasoningEffort;

/**
 * ChatGPT via the Responses API with function tools; the loop runs here.
 * Nothing is stored on OpenAI's side: every step sends the whole exchange,
 * reasoning items included (encrypted), so the model keeps its train of thought.
 */
export async function askChatGPT(req: CompanionRequest): Promise<ProviderReply> {
  const client = new OpenAI();
  const usage = { model: MODEL, inputTokens: 0, outputTokens: 0 };
  const toolsByName = new Map(req.tools.map((t) => [t.name, t]));

  const input: OpenAI.Responses.ResponseInputItem[] = [
    ...req.history.map((turn) => ({
      role: turn.role === "me" ? ("user" as const) : ("assistant" as const),
      content: turn.text,
    })),
    { role: "user", content: req.message },
  ];
  const tools: OpenAI.Responses.FunctionTool[] = req.tools.map((tool) => ({
    type: "function",
    name: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(tool.schema, { io: "input", target: "draft-7" }) as Record<string, unknown>,
    // Command inputs have optional fields, which strict mode does not allow; the command validates anyway.
    strict: false,
  }));

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const response = await client.responses.create({
        model: MODEL,
        instructions: `${INSTRUCTIONS}\n\nЗнімок даних користувача:\n\n${req.snapshot}`,
        input,
        ...(tools.length > 0 && { tools }),
        reasoning: { effort: EFFORT },
        include: ["reasoning.encrypted_content"],
        store: false,
        max_output_tokens: 16000,
      });
      usage.model = response.model;
      usage.inputTokens += response.usage?.input_tokens ?? 0;
      usage.outputTokens += response.usage?.output_tokens ?? 0;

      const calls = response.output.filter((item) => item.type === "function_call");
      if (calls.length === 0) {
        const reply = response.output_text.trim();
        const cutShort = response.incomplete_details?.reason === "max_output_tokens";
        return { ...usage, reply: reply || (cutShort ? "Відповідь вийшла задовгою. Спитай вужче." : "Готово.") };
      }

      // The model's own items (reasoning, calls) go back as they came, then one result per call.
      input.push(...(response.output as OpenAI.Responses.ResponseInputItem[]));
      const results = await Promise.all(
        calls.map(async (call) => {
          const tool = toolsByName.get(call.name);
          if (!tool) return { id: call.call_id, output: `Помилка: невідомий інструмент ${call.name}.` };
          let args: unknown;
          try {
            args = JSON.parse(call.arguments || "{}");
          } catch {
            return { id: call.call_id, output: "Помилка: аргументи не є коректним JSON." };
          }
          return { id: call.call_id, output: await tool.run(args) };
        }),
      );
      for (const r of results) input.push({ type: "function_call_output", call_id: r.id, output: r.output });
    }
  } catch (error) {
    if (error instanceof OpenAI.AuthenticationError) {
      throw new CompanionError("Ключ OpenAI API недійсний. Перевір OPENAI_API_KEY.", 503);
    }
    if (error instanceof OpenAI.RateLimitError) {
      // OpenAI reports an empty balance as a 429 too.
      if (/credits|quota|billing/i.test(error.message)) {
        throw new CompanionError("На рахунку OpenAI API немає коштів — поповни баланс, і ChatGPT запрацює.", 402);
      }
      throw new CompanionError("Забагато запитів до ChatGPT. Спробуй за хвилину.", 429);
    }
    if (error instanceof OpenAI.APIError) {
      console.error("openai API error", error.status, error.message);
      throw new CompanionError("ChatGPT зараз недоступний. Спробуй ще раз.", 502);
    }
    throw error;
  }
  return { ...usage, reply: "Зупинився: забагато кроків для одного запиту. Спробуй розбити прохання на частини." };
}
