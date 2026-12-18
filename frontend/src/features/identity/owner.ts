import type { BorrowerOwner as ApiBorrowerOwner } from "../../api/identity.ts";
export type BorrowerOwner = ApiBorrowerOwner;

/** 操作できる借り手を返す。初期版は本人だけで、組織は後の版で足す。 */
export const ownerChoices = (
  viewerId: string,
  borrowers: readonly BorrowerOwner[],
): readonly BorrowerOwner[] => borrowers.filter((borrower) => borrower.id === viewerId);
