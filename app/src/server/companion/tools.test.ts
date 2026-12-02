import { describe, expect, it } from "vitest";
import { z } from "zod";
import { companionTools } from "./shared";

describe("companion tools", () => {
  const tools = companionTools("user-1", []);

  it("exposes app commands, but nothing destructive", () => {
    const names = tools.map((t) => t.name);
    expect(names).toContain("task_create");
    expect(names).toContain("note_toTask");
    expect(names).not.toContain("task_delete");
    expect(names).not.toContain("demo_load");
  });

  it("gives every tool a valid name and an object JSON schema", () => {
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
      const schema = z.toJSONSchema(tool.schema, { io: "input", target: "draft-7" }) as { type?: string };
      expect(schema.type, tool.name).toBe("object");
    }
  });
});
