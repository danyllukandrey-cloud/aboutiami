import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { minutesUntilQuietEnds } from "@/domain/schedule";
import { followups, resources, telegramAccounts, userSettings, worldEntries } from "@/server/db/schema";
import { getSettings, isValidTimezone, localNow } from "@/server/scheduler/settings";
import { assertOwned, CommandError, defineCommand } from "./define";
import { id, optionalText, text } from "./inputs";

export const worldSave = defineCommand({
  description: "Створити або змінити запис «Картини світу» (що для мене важливо і чому).",
  input: z.object({ id: id.optional(), title: text(200).optional(), body: z.string().max(20000).optional() }),
  async run(ctx, input) {
    if (input.id) {
      const [row] = await ctx.tx
        .update(worldEntries)
        .set({ ...(input.title && { title: input.title }), ...(input.body !== undefined && { body: input.body }) })
        .where(and(eq(worldEntries.id, input.id), eq(worldEntries.userId, ctx.userId)))
        .returning();
      if (!row) throw new CommandError("entry not found", 404);
      return row;
    }
    if (!input.title) throw new CommandError("title is required", 422);
    const [row] = await ctx.tx
      .insert(worldEntries)
      .values({ userId: ctx.userId, title: input.title, body: input.body ?? "", position: 1000 })
      .returning();
    return row;
  },
});

export const resourceCreate = defineCommand({
  description: "Зберегти посилання на корисний сервіс або матеріал.",
  input: z.object({
    name: text(200),
    url: z.url({ protocol: /^https?$/ }),
    about: optionalText(500),
    topic: optionalText(100),
    areaId: id.nullable().optional(),
  }),
  async run(ctx, input) {
    await assertOwned(ctx, "area", input.areaId);
    const [row] = await ctx.tx.insert(resources).values({ ...input, userId: ctx.userId }).returning();
    return row;
  },
});

export const followupSchedule = defineCommand({
  description:
    "Запланувати повідомлення користувачеві в Telegram на пізніше: спитати, як пройшло, нагадати про обіцяний крок. Вночі (22:00–08:00) не надсилається — переноситься на ранок.",
  input: z.object({
    text: text(1000).describe("Текст повідомлення від першої особи, як його побачить людина"),
    inMinutes: z.int().min(5).max(14 * 24 * 60).describe("Через скільки хвилин надіслати"),
  }),
  async run(ctx, input) {
    const [linked] = await ctx.tx
      .select({ id: telegramAccounts.telegramId })
      .from(telegramAccounts)
      .where(eq(telegramAccounts.userId, ctx.userId));
    if (!linked) throw new CommandError("Telegram не підключено — надіслати пізніше нікуди. Підключити можна в Налаштуваннях.", 409);
    const settings = await getSettings(ctx.userId, ctx.tx);
    let dueAt = new Date(Date.now() + input.inMinutes * 60_000);
    const wait = minutesUntilQuietEnds(localNow(settings.timezone, dueAt).minutes);
    if (wait > 0) dueAt = new Date(dueAt.getTime() + wait * 60_000);
    const [row] = await ctx.tx.insert(followups).values({ userId: ctx.userId, text: input.text, dueAt }).returning();
    return { id: row.id, dueAt: row.dueAt };
  },
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Час у форматі ГГ:ХХ");

export const settingsUpdate = defineCommand({
  description:
    "Змінити налаштування: головний фокус людини (focus — одне коротке речення), нагадування (увімкнути чи вимкнути), час ранкового плану і вечірнього підсумку, часовий пояс.",
  input: z.object({
    remindersEnabled: z.boolean().optional(),
    morningAt: hhmm.optional(),
    eveningAt: hhmm.optional(),
    timezone: z.string().max(64).refine(isValidTimezone, "Невідомий часовий пояс").optional(),
    focus: optionalText(300),
  }),
  async run(ctx, input) {
    await ctx.tx
      .insert(userSettings)
      .values({ userId: ctx.userId, ...input })
      .onConflictDoUpdate({ target: userSettings.userId, set: { ...input, updatedAt: new Date() } });
    return getSettings(ctx.userId, ctx.tx);
  },
});

export const onboardingFinish = defineCommand({
  description:
    "Завершити знайомство з людиною і зафіксувати її фокус: одне коротке речення її словами про головне зараз. Викликай один раз, коли ціль і перший крок уже створені. Без focus — якщо людина відмовилася від знайомства.",
  input: z.object({ focus: optionalText(300) }),
  async run(ctx, input) {
    const patch = { onboardedAt: new Date(), ...(input.focus && { focus: input.focus }) };
    await ctx.tx
      .insert(userSettings)
      .values({ userId: ctx.userId, ...patch })
      .onConflictDoUpdate({ target: userSettings.userId, set: { ...patch, updatedAt: new Date() } });
    return getSettings(ctx.userId, ctx.tx);
  },
});
