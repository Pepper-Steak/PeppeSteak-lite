import { type QueryKey, type UseQueryResult, useQuery } from "@tanstack/react-query";
import type { ComputeInstance, InstanceConnection } from "../../../api/compute.ts";
import { connectionOptions, instanceOptions } from "../../../api/compute.ts";
import { lendingOptions } from "../../../api/lending.ts";
import { refetchWhile } from "../../../lib/refetchWhile.ts";
import type { BorrowerOwner } from "../../identity/public.ts";
import type { Lending } from "../../lending/public.ts";

interface InstanceDetailReads {
  readonly instance: UseQueryResult<ComputeInstance, Error>;
  readonly connection: UseQueryResult<InstanceConnection, Error>;
  readonly lending: UseQueryResult<Lending, Error>;
  readonly instanceKey: QueryKey;
}

interface InstanceDetailQueryDependencies {
  readonly owner: BorrowerOwner;
  readonly instanceId: string;
  readonly isDeleting: boolean;
}

const useInstanceDetailQueries = ({
  owner,
  instanceId,
  isDeleting,
}: InstanceDetailQueryDependencies): InstanceDetailReads => {
  const key = instanceOptions(owner, instanceId).queryKey;
  const instance = useQuery<ComputeInstance>({
    ...instanceOptions(owner, instanceId),
    enabled: instanceId.length > 0 && !isDeleting,
    refetchInterval: refetchWhile(
      ({ activeOperationId }: ComputeInstance) => activeOperationId !== undefined,
    ),
  });
  const connection = useQuery<InstanceConnection>({
    ...connectionOptions(owner, instanceId),
    enabled: instance.data !== undefined,
    refetchInterval: refetchWhile(({ status }: InstanceConnection) => status === "preparing"),
  });
  const lending = useQuery<Lending>({
    ...lendingOptions(owner),
  });
  return { connection, instance, instanceKey: key, lending };
};

const useInstanceDetailReads = (
  owner: BorrowerOwner,
  instanceId: string,
  isDeleting: boolean,
): InstanceDetailReads =>
  useInstanceDetailQueries({
    instanceId,
    isDeleting,
    owner,
  });

export type { InstanceDetailReads };
export { useInstanceDetailReads };
