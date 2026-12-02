import { describe, expect, it } from "vitest";
import { signInitData, verifyInitData } from "./initData";

const token = "123456:TEST-TOKEN";
const now = Date.UTC(2026, 11, 1, 12, 0, 0);
const fields = {
  auth_date: String(Math.floor(now / 1000) - 60),
  query_id: "AAE",
  user: JSON.stringify({ id: 42, first_name: "Ann", username: "ann" }),
};

describe("verifyInitData", () => {
  it("accepts data signed with the bot token", () => {
    expect(verifyInitData(signInitData(fields, token), token, { now })).toMatchObject({ id: 42, username: "ann" });
  });

  it("rejects a different bot token", () => {
    expect(verifyInitData(signInitData(fields, token), "999:OTHER", { now })).toBeNull();
  });

  it("rejects tampered fields", () => {
    const signed = new URLSearchParams(signInitData(fields, token));
    signed.set("user", JSON.stringify({ id: 1, first_name: "Eve" }));
    expect(verifyInitData(signed.toString(), token, { now })).toBeNull();
  });

  it("rejects stale data", () => {
    const old = { ...fields, auth_date: String(Math.floor(now / 1000) - 2 * 86400) };
    expect(verifyInitData(signInitData(old, token), token, { now })).toBeNull();
  });

  it("rejects data without a hash", () => {
    expect(verifyInitData(new URLSearchParams(fields).toString(), token, { now })).toBeNull();
  });
});
