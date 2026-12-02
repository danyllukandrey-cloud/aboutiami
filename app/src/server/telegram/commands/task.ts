import { executeCommand } from "@/server/commands/execute";
import { escapeHtml, todayInAppZone } from "../api";
import { defineBotCommand, linked } from "../define";

export const task = defineBotCommand({
  command: "task",
  description: "Додати справу на сьогодні: /task назва",
  async run(ctx) {
    if (!linked(ctx)) return;
    if (!ctx.args) return ctx.reply("Напиши назву після команди: <code>/task купити хліб</code>");
    await executeCommand(
      "task.create",
      { title: ctx.args, plannedDate: todayInAppZone() },
      { userId: ctx.userId, actor: "user" },
    );
    await ctx.reply(`Додано на сьогодні: ${escapeHtml(ctx.args)}\n/today — показати план`);
  },
});

export const inbox = defineBotCommand({
  command: "inbox",
  description: "Додати справу без дати: /inbox назва",
  async run(ctx) {
    if (!linked(ctx)) return;
    if (!ctx.args) return ctx.reply("Напиши назву після команди: <code>/inbox записатися до лікаря</code>");
    await executeCommand("task.create", { title: ctx.args }, { userId: ctx.userId, actor: "user" });
    await ctx.reply(`Додано у справи: ${escapeHtml(ctx.args)}`);
  },
});
