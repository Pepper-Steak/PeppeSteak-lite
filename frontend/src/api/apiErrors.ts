import type { ApiFailure, ApiResult } from "./client.ts";

const messages = new Map<string, string>([
  ["api.not_implemented", "この操作はまだ利用できません。"],
  ["auth.invalid_session", "もう一度ログインしてください。"],
  ["auth.owner_required", "この操作を行う権限がありません。"],
  ["auth.unauthenticated", "ログインしてください。"],
  ["borrower.not_found", "指定した持ち主が見つかりません。"],
  [
    "compute_host.capacity_below_allocated",
    "貸出容量を割当済みの使用量より小さくすることはできません。",
  ],
  ["compute_host.not_found", "提供ホストが見つかりません。"],
  ["template.not_found", "テンプレートが見つかりません。"],
  ["template.source_not_found", "指定した VMID のテンプレートが提供ホストにありません。"],
  ["lending.already_exists", "この借り手にはすでに貸出があります。"],
  ["internal", "サーバーで問題が起きました。"],
  ["lending.expired", "貸出の期限が切れています。"],
  ["lending.not_found", "貸出が見つかりません。"],
  ["lending.quota_exceeded", "貸出の上限に達しています。"],
  ["operation.not_found", "操作が見つかりません。"],
  ["operation.not_retryable", "この操作は現在再試行できません。"],
  ["request.concurrent_update", "ほかの操作で更新されました。最新の状態を確認してください。"],
  ["request.cross_origin", "この画面から操作を送信できませんでした。"],
  ["request.idempotency_mismatch", "送信済みの依頼と内容が異なります。"],
  ["request.invalid_idempotency_key", "依頼を識別できませんでした。"],
  ["request.required_field", "入力してください。"],
  ["ssh_key.already_registered", "この公開鍵はすでに登録されています。"],
  ["ssh_key.invalid_name", "鍵の名前を1〜64文字で入力してください。"],
  ["ssh_key.limit_reached", "登録できる公開鍵の上限に達しています。"],
  ["ssh_key.malformed", "公開鍵の内容を確認してください。"],
  ["ssh_key.not_found", "指定した公開鍵が見つかりません。"],
  ["ssh_key.private_key", "秘密鍵ではなく公開鍵を入力してください。"],
  ["ssh_key.unsupported_type", "Ed25519 の公開鍵を入力してください。"],
]);

const firstServerError = 500;
const lastServerError = 599;
const notImplemented = 501;
const firstClientErrorStatus = 400;
export const httpStatus = {
  conflict: 409,
  forbidden: 403,
  notFound: 404,
  unauthorized: 401,
} as const;

export const isUnauthenticated = (failure: ApiFailure): boolean =>
  failure.kind !== "network" && failure.status === httpStatus.unauthorized;

export const problemMessage = (code: string): string =>
  messages.get(code) ?? "処理を完了できませんでした。";

export const fieldErrorMessages = (error: ApiFailure, field: string): readonly string[] => {
  if (error.kind === "problem") {
    return error.errors
      .filter((item) => item.field === field)
      .map(({ code }) => problemMessage(code));
  }
  return [];
};

export const apiFailureMessage = (error: ApiFailure): string => {
  switch (error.kind) {
    case "problem":
      return problemMessage(error.code);
    case "network":
      return "通信できませんでした。接続を確認してください。";
    default:
      return "サーバーから予期しない応答が返りました。";
  }
};

export class ApiQueryError extends Error {
  readonly failure: ApiFailure;

  constructor(failure: ApiFailure) {
    super(apiFailureMessage(failure));
    this.name = "ApiQueryError";
    this.failure = failure;
  }
}

export const unwrapApiResult = <T>(result: ApiResult<T>): T => {
  if (result.kind === "success") {
    return result.data;
  }
  throw new ApiQueryError(result);
};

export const apiReadRetryLimit = 2;

export const isRetryableApiFailure = (failure: ApiFailure): boolean => {
  if (failure.kind === "network") {
    return true;
  }
  const { status } = failure;
  return (
    status !== undefined &&
    status >= firstServerError &&
    status <= lastServerError &&
    status !== notImplemented
  );
};

export const isDefinitiveApiRejection = (error: unknown): boolean => {
  if (!(error instanceof ApiQueryError) || error.failure.kind === "network") {
    return false;
  }
  const { status } = error.failure;
  return status !== undefined && status >= firstClientErrorStatus && status < firstServerError;
};
