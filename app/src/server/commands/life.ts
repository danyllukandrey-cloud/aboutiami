import { eq } from "drizzle-orm";
import { z } from "zod";
import { areas, goals, lists } from "@/server/db/schema";
import { assertOwned, defineCommand } from "./define";
import { id, importance, isoDate, optionalText, text } from "./inputs";

const areaFields = {
  name: text(100),
  motive: optionalText(200),
  description: optionalText(2000),
  why: optionalText(2000),
  importance: importance.optional(),
};

export const areaCreate = defineCommand({
  description: "Створити сферу життя з мотивом і важливістю (це «Декларація»).",
  input: z.object(areaFields),
  async run(ctx, input) {
    const [row] = await ctx.tx.insert(areas).values({ ...input, userId: ctx.userId }).returning();
    return row;
  },
});

export const areaUpdate = defineCommand({
  description: "Змінити сферу життя: назву, мотив, пояснення, важливість.",
  input: z.object({ id, ...z.object(areaFields).partial().shape }),
  async run(ctx, { id: areaId, ...patch }) {
    await assertOwned(ctx, "area", areaId);
    const [row] = await ctx.tx.update(areas).set(patch).where(eq(areas.id, areaId)).returning();
    return row;
  },
});

const listFields = { name: text(100), areaId: id.nullable().optional() };

export const listCreate = defineCommand({
  description: "Створити тематичний список, за бажанням у сфері життя.",
  input: z.object(listFields),
  async run(ctx, input) {
    await assertOwned(ctx, "area", input.areaId);
    const [row] = await ctx.tx.insert(lists).values({ ...input, userId: ctx.userId }).returning();
    return row;
  },
});

export const listUpdate = defineCommand({
  description: "Перейменувати список або перенести його в іншу сферу.",
  input: z.object({ id, ...z.object(listFields).partial().shape }),
  async run(ctx, { id: listId, ...patch }) {
    await assertOwned(ctx, "list", listId);
    await assertOwned(ctx, "area", patch.areaId);
    const [row] = await ctx.tx.update(lists).set(patch).where(eq(lists.id, listId)).returning();
    return row;
  },
});

const goalFields = {
  title: text(300),
  outcome: optionalText(2000),
  successCriteria: optionalText(2000),
  importance: importance.optional(),
  targetDate: isoDate.nullable().optional(),
  targetPrecision: z.enum(["day", "month", "year"]).nullable().optional(),
  status: z.enum(["active", "achieved", "dropped"]).optional(),
};

export const goalCreate = defineCommand({
  description: "Створити ціль: бажаний результат, ознака досягнення, строк.",
  input: z.object(goalFields),
  async run(ctx, input) {
    const [row] = await ctx.tx.insert(goals).values({ ...input, userId: ctx.userId }).returning();
    return row;
  },
});

export const goalUpdate = defineCommand({
  description: "Змінити ціль або її статус.",
  input: z.object({ id, ...z.object(goalFields).partial().shape }),
  async run(ctx, { id: goalId, ...patch }) {
    await assertOwned(ctx, "goal", goalId);
    const [row] = await ctx.tx.update(goals).set(patch).where(eq(goals.id, goalId)).returning();
    return row;
  },
});
