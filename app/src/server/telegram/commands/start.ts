import { defineBotCommand, linked } from "../define";
import { greet } from "../onboarding";

export const start = defineBotCommand({
  command: "start",
  description: "Почати роботу з ботом",
  requiresLink: false,
  hidden: true,
  async run(ctx) {
    // Everyone who writes to the bot has a user by now; the check only narrows the type.
    if (linked(ctx)) await greet(ctx);
  },
});
