import { screen } from "@testing-library/react";
import { HttpResponse, http } from "msw/http";
import { describe, expect, it } from "vitest";
import type { components } from "../../api/schema.gen.ts";
import { ownerChoices } from "../../features/identity/owner.ts";
import { ownerKey, selectOwner } from "../../features/identity/ownerSelection.ts";
import { listenConsole, mockMe, mockSshKeys, personal } from "../../testing/consoleFixtures.ts";
import { mockApiJson, mockApiOrigin } from "../../testing/mockApi.ts";
import { renderConsole } from "../../testing/renderApiContainer.tsx";

const limits = {
  cpuCores: 2,
  instanceCount: 2,
  memoryMiB: 2048,
  storageGiB: 20,
};
const okStatus = 200;
const usage = { cpuCores: 0, instanceCount: 0, memoryMiB: 0, storageGiB: 0 };

describe("持ち主の選択", () => {
  it("候補は本人だけで、他人の候補を除く", () => {
    const choices = ownerChoices(personal.id, [{ ...personal, id: "bob" }, personal]);
    expect(choices).toStrictEqual([personal]);
  });

  it("保存した持ち主が候補にないときは本人を選ぶ", () => {
    expect(selectOwner([personal], ownerKey({ ...personal, id: "bob" }))).toStrictEqual(personal);
  });
});

describe("持ち主の表示", () => {
  it("持ち主がいないときは共通レイアウトで案内する", async () => {
    const requested: string[] = [];
    const server = listenConsole(
      mockMe("borrower", []),
      mockApiJson("get", "/borrowers/{borrowerId}/instances", okStatus, {
        body: { items: [] },
        inspect: (request: Request): void => {
          requested.push(request.url);
        },
      }),
    );
    try {
      renderConsole("/console/borrower/vms");
      expect(await screen.findByText("表示できる持ち主がありません。")).toBeDefined();
      expect(requested).toStrictEqual([]);
    } finally {
      localStorage.clear();
      server.close();
    }
  });
});

describe("持ち主と API の対象", () => {
  it("本人の貸出を取得して持ち主を表示する", async () => {
    const ids: string[] = [];
    const server = listenConsole(
      mockMe("borrower", [personal]),
      mockSshKeys(),
      mockApiJson("get", "/borrowers/{borrowerId}/instances", okStatus, { body: { items: [] } }),
      mockApiJson("get", "/borrowers/{borrowerId}/operations", okStatus, { body: { items: [] } }),
      http.get<{ borrowerId: string }>(
        `${mockApiOrigin}/api/v1/borrowers/:borrowerId/lending`,
        ({ params }) => {
          ids.push(params.borrowerId);
          return HttpResponse.json<components["schemas"]["Lending"]>({
            borrower: { id: params.borrowerId, kind: "user" },
            expiresAt: "2027-12-01T00:00:00Z",
            id: "lending",
            limits,
            status: "active",
            usage,
          });
        },
      ),
    );
    try {
      renderConsole("/console/borrower");
      expect(await screen.findByText("状態: 貸出中")).toBeDefined();
      expect(ids).toStrictEqual([personal.id]);
      expect(screen.getByText("持ち主: 個人（Alice）")).toBeDefined();
    } finally {
      localStorage.clear();
      server.close();
    }
  });
});
