import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { ApiQueryError } from "../../../api/apiErrors.ts";
import { type AdminUser, adminUsersOptions } from "../../../api/identity.ts";
import type { LendingEndImpact } from "../../../api/lending.ts";
import {
  adminLendingInstancesOptions,
  adminLendingOptions,
  type BorrowerLending,
} from "../../../api/lending.ts";
import type { LendingRead } from "../useNamedLendings.ts";

const missingBorrowerName = new ApiQueryError({ kind: "unexpected", status: undefined });

const useBorrowerName = (
  lending: BorrowerLending | undefined,
): UseQueryResult<string | undefined> =>
  useQuery({
    ...adminUsersOptions(),
    enabled: lending !== undefined,
    select: (rows: readonly AdminUser[]): string | undefined =>
      rows.find(({ id }) => id === lending?.borrowerId)?.displayName,
  });

const useLendingImpact = (id: string): LendingRead<LendingEndImpact> => {
  const lending = useQuery(adminLendingOptions(id));
  const borrower = lending.data;
  const owner = useBorrowerName(borrower);
  const instances = useQuery({
    ...adminLendingInstancesOptions(id),
    enabled: borrower !== undefined,
  });
  const error = lending.error ?? owner.error ?? instances.error;
  const refetch = (): void => {
    lending.refetch().catch(() => undefined);
    if (borrower !== undefined) {
      owner.refetch().catch(() => undefined);
      instances.refetch().catch(() => undefined);
    }
  };
  if (error !== null || borrower === undefined || owner.isPending || instances.data === undefined) {
    return { data: undefined, error: error ?? undefined, refetch };
  }
  return impactResult({ borrower, instances: instances.data, name: owner.data, refetch });
};

interface ImpactValues {
  readonly borrower: BorrowerLending;
  readonly name: string | undefined;
  readonly instances: readonly { readonly name: string }[];
  readonly refetch: () => void;
}

const impactResult = ({
  borrower,
  name,
  instances,
  refetch,
}: ImpactValues): LendingRead<LendingEndImpact> => {
  if (name === undefined || name.trim().length === 0) {
    return { data: undefined, error: missingBorrowerName, refetch };
  }
  return {
    data: {
      id: borrower.id,
      instances: instances.map((instance) => instance.name),
      name,
      status: borrower.status,
    },
    error: undefined,
    refetch,
  };
};

export { useLendingImpact };
