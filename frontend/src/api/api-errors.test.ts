import { describe, expect, it } from "vitest";
import { problemMessage } from "./apiErrors.ts";

describe("エラーコードの説明", () => {
  it("登録済みの公開鍵の説明を具体的にする", () => {
    expect(problemMessage("ssh_key.already_registered")).toBe(
      "この公開鍵はすでに登録されています。",
    );
  });
});
