import { executeCommand } from "@/server/commands/execute";
import { todayInAppZone } from "../api";
import { defineBotCallback, defineBotCommand, linked } from "../define";
import { renderToday } from "../today";

export const today = defineBotCommand({
  command: "today",
  description: "План на сьогодні",
  async run(ctx) {
    if (!linked(ctx)) return;
    const { text, keyboard } = await renderToday(ctx.userId);
    await ctx.reply(text, keyboard);
  },
});

/** "✓ task" button under the plan: marks it done and refreshes the message. */
export const markDone = defineBotCallback({
  prefix: "done",
  async run(ctx) {
    await executeCommand(
      "task.complete",
      { id: ctx.data, occurrenceDate: todayInAppZone() },
      { userId: ctx.userId, actor: "user" },
    ).catch(() => undefined); // already done or deleted: just refresh
    const { text, keyboard } = await renderToday(ctx.userId);
    await ctx.edit(text, keyboard);
  },
});
