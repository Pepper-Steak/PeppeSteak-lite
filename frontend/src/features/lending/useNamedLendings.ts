import { useQuery } from "@tanstack/react-query";
import { type AdminUser, adminUsersOptions } from "../../api/identity.ts";
import { adminLendingsOptions, type BorrowerLending } from "../../api/lending.ts";

interface LendingRead<Data> {
  readonly data: Data | undefined;
  readonly error: Error | undefined;
  readonly refetch: () => void;
}

const namesByUser = (users: readonly AdminUser[]): Map<string, string> =>
  new Map(users.map((user) => [user.id, user.displayName]));

const useNamedLendings = (): LendingRead<readonly BorrowerLending[]> => {
  const lendings = useQuery(adminLendingsOptions());
  const hasLendings = (lendings.data?.length ?? 0) > 0;
  const users = useQuery({ ...adminUsersOptions(), enabled: hasLendings });
  if (lendings.data === undefined || (hasLendings && users.status === "pending")) {
    return { data: undefined, error: lendings.error ?? undefined, refetch: lendings.refetch };
  }
  const names = namesByUser(users.data ?? []);
  const data = lendings.data.map((lending) => ({
    ...lending,
    name: names.get(lending.borrowerId),
  }));
  return { data, error: lendings.error ?? undefined, refetch: lendings.refetch };
};

export type { LendingRead };
export { useNamedLendings };
