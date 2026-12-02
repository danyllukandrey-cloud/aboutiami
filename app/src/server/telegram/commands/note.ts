import { executeCommand } from "@/server/commands/execute";
import { defineBotCommand, linked, type BotContext } from "../define";

async function saveNote(ctx: BotContext & { userId: string }, text: string) {
  await executeCommand("note.create", { text }, { userId: ctx.userId, actor: "user" });
  await ctx.reply("📝 Записав у нотатки");
}

export const note = defineBotCommand({
  command: "note",
  description: "Записати нотатку як є: /note текст",
  async run(ctx) {
    if (!linked(ctx)) return;
    if (!ctx.args) return ctx.reply("Напиши текст після команди: <code>/note думка</code>. Без команди повідомлення розбирає Компаньйон.");
    await saveNote(ctx, ctx.args);
  },
});
