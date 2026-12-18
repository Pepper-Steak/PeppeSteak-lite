import type { ComputeHost } from "../../api/compute.ts";
import type { BorrowerLending, LendingDeadline } from "../../api/lending.ts";

type HostCapacity = ComputeHost;

const nearestDeadlines = (items: readonly LendingDeadline[]): readonly LendingDeadline[] =>
  items
    .filter(({ status }) => status !== "terminated")
    .toSorted((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));

const unknownBorrower = (id: string): string => `利用者（表示名不明、ID: ${id}）`;

const toDeadlines = (lendings: readonly BorrowerLending[]): readonly LendingDeadline[] =>
  lendings.map(({ borrowerId, expiresAt, id, name, status }) => ({
    borrower: name ?? unknownBorrower(borrowerId),
    expiresAt,
    id,
    status,
  }));

export type { LendingDeadline } from "../../api/lending.ts";
export { type HostCapacity, nearestDeadlines, toDeadlines };
