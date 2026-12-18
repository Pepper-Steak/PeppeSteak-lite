import type { QueryKey } from "@tanstack/react-query";
import type { ApiResult } from "./client.ts";
import { browserApiClient, sendApiRequest, sendEmptyApiRequest } from "./client.ts";
import { ownerQueryKey } from "./queryKeys.ts";
import { type ApiQueryOptions, apiQueryOptions } from "./queryOptions.ts";
import type { components } from "./schema.gen.ts";

interface CurrentUser {
  readonly id: string;
  readonly displayName: string;
  readonly role: ConsoleRole;
  readonly borrowers: readonly BorrowerOwner[];
}

type ConsoleRole = "owner" | "borrower";

/** 借り手として操作できる対象。初期版は本人だけで、組織は後の版で足す。 */
interface BorrowerOwner {
  readonly id: string;
  readonly kind: "user";
  readonly displayName: string;
}

interface SessionApi {
  readonly getMe: () => Promise<ApiResult<CurrentUser>>;
  readonly logout: () => Promise<ApiResult<undefined>>;
}

interface RegisterSshKey {
  readonly name: string;
  readonly publicKey: string;
}

interface SshKey {
  readonly id: string;
  readonly name: string;
  readonly fingerprint: string;
  readonly createdAt: string;
}

interface SshKeyPort {
  readonly list: () => Promise<ApiResult<readonly SshKey[]>>;
  readonly register: (input: RegisterSshKey) => Promise<ApiResult<SshKey>>;
  readonly remove: (id: string) => Promise<ApiResult<undefined>>;
}

const toCurrentUser = ({
  id,
  displayName,
  role,
  borrowers,
}: components["schemas"]["Me"]): CurrentUser => ({
  borrowers: borrowers.map(({ id: borrowerId, displayName: name, kind }) => ({
    displayName: name,
    id: borrowerId,
    kind,
  })),
  displayName,
  id,
  role,
});

const sessionApi: SessionApi = {
  getMe: (): Promise<ApiResult<CurrentUser>> =>
    sendApiRequest(() => browserApiClient.request("get", "/me"), toCurrentUser),
  logout: (): Promise<ApiResult<undefined>> =>
    sendEmptyApiRequest(() => browserApiClient.request("post", "/auth/logout")),
};

const toSshKey = ({
  id,
  name,
  fingerprint,
  createdAt,
}: components["schemas"]["SSHKey"]): SshKey => ({
  createdAt,
  fingerprint,
  id,
  name,
});

const sshKeys: SshKeyPort = {
  list: (): Promise<ApiResult<readonly SshKey[]>> =>
    sendApiRequest(
      () => browserApiClient.request("get", "/ssh-keys"),
      ({ items }) => items.map(toSshKey),
    ),
  register: ({ name, publicKey }: RegisterSshKey): Promise<ApiResult<SshKey>> =>
    sendApiRequest(
      () => browserApiClient.request("post", "/ssh-keys", { body: { name, publicKey } }),
      toSshKey,
    ),
  remove: (sshKeyId: string): Promise<ApiResult<undefined>> =>
    sendEmptyApiRequest(() =>
      browserApiClient.request("delete", "/ssh-keys/{sshKeyId}", {
        params: { path: { sshKeyId } },
      }),
    ),
};

interface AdminUser {
  readonly id: string;
  readonly displayName: string;
}

const adminUsersKey = ["identity", "admin", "users"] as const;
const adminUsersOptions = (): ApiQueryOptions<readonly AdminUser[]> =>
  apiQueryOptions(adminUsersKey, () =>
    sendApiRequest(
      () => browserApiClient.request("get", "/admin/users"),
      ({ items }) => items.map(({ id, displayName }) => ({ id, displayName })),
    ),
  );

const sessionKey = ["identity", "me"] as const;
const identityKey = ["identity"] as const;
const sshKeysKey = (viewerId: string | undefined): QueryKey => {
  if (viewerId === undefined) {
    return ["identity", "signed-out", "ssh-keys"];
  }
  return ownerQueryKey("identity", { id: viewerId, kind: "user" }, "ssh-keys");
};
const sessionOptions = (): ApiQueryOptions<CurrentUser> =>
  apiQueryOptions(sessionKey, () => sessionApi.getMe());

const sshKeysOptions = (viewerId: string | undefined): ApiQueryOptions<readonly SshKey[]> =>
  apiQueryOptions(sshKeysKey(viewerId), () => sshKeys.list());

const identityKeys = {
  all: identityKey,
  session: sessionKey,
  adminUsers: adminUsersKey,
  sshKeys: sshKeysKey,
} as const;

export type {
  AdminUser,
  BorrowerOwner,
  ConsoleRole,
  CurrentUser,
  RegisterSshKey,
  SessionApi,
  SshKey,
  SshKeyPort,
};

export { adminUsersOptions, identityKeys, sessionApi, sessionOptions, sshKeys, sshKeysOptions };
