import { z } from "zod";

export const id = z.uuid();
export const isoDate = z.iso.date();
export const importance = z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable();
export const text = (max: number) => z.string().trim().min(1).max(max);
export const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
