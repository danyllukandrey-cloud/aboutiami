import { appUrl, openAppKeyboard } from "../api";
import { createEnterToken } from "../link";
import { defineBotCommand, type BotCallback, type BotCommand } from "../define";
import { inbox, task } from "./task";
import { markDone, today } from "./today";
import { note } from "./note";
import { moveAllTomorrow, reminderDone, reminderSnooze, reminderTomorrow } from "./reminders";
import { focus } from "./focus";
import { start } from "./start";
import { HOW_TO_TALK } from "../texts";

const help = defineBotCommand({
  command: "help",
  description: "Що вміє бот",
  requiresLink: false,
  async run(ctx) {
    const list = visibleCommands().map((c) => `/${c.command} — ${c.description}`);
    await ctx.reply(`${list.join("\n")}\n\n${HOW_TO_TALK}`, openAppKeyboard());
  },
});

const app = defineBotCommand({
  command: "app",
  description: "Відкрити застосунок",
  requiresLink: false,
  async run(ctx) {
    const keyboard = openAppKeyboard();
    if (ctx.userId) {
      // Opens the same account in an ordinary browser, where Google sign-in works.
      keyboard.inline_keyboard.push([{ text: "Відкрити в браузері", url: appUrl(`/enter?token=${await createEnterToken(ctx.userId)}`) }]);
    }
    await ctx.reply("Усі розділи — у застосунку:", keyboard);
  },
});

/** Register new bot features here. */
export const botCommands: BotCommand[] = [start, today, focus, task, inbox, note, app, help];
export const botCallbacks: BotCallback[] = [markDone, reminderDone, reminderSnooze, reminderTomorrow, moveAllTomorrow];

export function visibleCommands(): BotCommand[] {
  return botCommands.filter((c) => !c.hidden);
}
