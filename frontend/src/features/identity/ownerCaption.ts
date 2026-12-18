import type { BorrowerOwner } from "./ownerSelection.ts";

export const ownerCaption = ({ displayName }: Pick<BorrowerOwner, "displayName">): string =>
  `個人（${displayName}）`;
