import { describe, expect, it } from "vitest";
import { confirmationFacts } from "./lendingEndView.ts";

describe("貸出終了の影響", () => {
  it("取得した VM を停止と残るディスクの項目に出す", () => {
    const facts = confirmationFacts({
      id: "lending-1",
      instances: ["vm-a"],
      name: "借り手",
      status: "active",
    });
    expect(facts).toContainEqual({ detail: "vm-a", lost: true, term: "停止する VM" });
    expect(facts).toContainEqual({ detail: "vm-a", term: "残るディスク（VM 名）" });
  });

  it("停止する VM がなければ対象なしと出す", () => {
    const facts = confirmationFacts({
      id: "lending-1",
      instances: [],
      name: "借り手",
      status: "active",
    });
    expect(facts).toContainEqual({ detail: "対象なし", lost: true, term: "停止する VM" });
  });
});
