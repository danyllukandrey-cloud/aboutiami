import { describe, expect, it } from "vitest";
import { audioExtension } from "./transcribe";

describe("audioExtension", () => {
  it("reads it from a file name", () => {
    expect(audioExtension("music/file_3.mp3")).toBe("mp3");
    expect(audioExtension("voice/file_1.oga")).toBe("ogg");
  });

  it("reads it from a MIME type, codecs included", () => {
    expect(audioExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(audioExtension("audio/mp4")).toBe("mp4");
    expect(audioExtension("audio/x-m4a")).toBe("m4a");
  });

  it("falls back to the next hint and refuses unknown formats", () => {
    expect(audioExtension("documents/file_9", "talk.wav")).toBe("wav");
    expect(audioExtension("audio/amr", undefined)).toBeNull();
  });
});
