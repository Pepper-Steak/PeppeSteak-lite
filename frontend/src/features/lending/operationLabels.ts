import type { Operation } from "../operation/public.ts";

const operationTitles: ReadonlyMap<Operation["kind"], string> = new Map([
  ["create_instance", "VM の作成"],
  ["delete_instance", "VM の削除"],
  ["pause_lending", "貸出の一時停止"],
  ["resume_lending", "貸出の再開"],
  ["start_instance", "VM の起動"],
  ["stop_instance", "VM の停止"],
  ["terminate_lending", "貸出の終了"],
]);

const operationStatusLabels: ReadonlyMap<Operation["status"], string> = new Map([
  ["canceled", "中止"],
  ["failed", "失敗"],
  ["pending", "待機中"],
  ["running", "進行中"],
  ["succeeded", "完了"],
  ["waiting_for_input", "入力待ち"],
]);

const operationStatusTones: ReadonlyMap<
  Operation["status"],
  "ok" | "running" | "warn" | "error" | "off"
> = new Map([
  ["canceled", "off"],
  ["failed", "error"],
  ["pending", "running"],
  ["running", "running"],
  ["succeeded", "ok"],
  ["waiting_for_input", "warn"],
]);

const operationStepLabels: ReadonlyMap<string, string> = new Map([
  ["allow_bastion", "踏み台を許可"],
  ["await_host_key", "VM の鍵を確認"],
  ["block_bastion", "踏み台を停止"],
  ["clone_template", "テンプレートを複製"],
  ["configure_cloud_init", "初期設定を構成"],
  ["configure_firewall", "ファイアウォールを設定"],
  ["power_off", "VM を停止"],
  ["power_off_instances", "VM を停止"],
  ["power_on", "VM を起動"],
  ["restore_power", "電源を元に戻す"],
  ["start_cooldown", "冷却期間を開始"],
]);

const operationTargetLabels: ReadonlyMap<string, string> = new Map([
  ["instance", "VM"],
  ["lending", "貸出"],
]);

export const operationTitle = (kind: Operation["kind"]): string => {
  const title = operationTitles.get(kind);
  if (title === undefined) {
    return "操作";
  }
  return title;
};

export const operationStatusLabel = (status: Operation["status"]): string => {
  const label = operationStatusLabels.get(status);
  if (label === undefined) {
    return "不明";
  }
  return label;
};

export const operationStatusTone = (
  status: Operation["status"],
): "ok" | "running" | "warn" | "error" | "off" => {
  const tone = operationStatusTones.get(status);
  if (tone === undefined) {
    return "off";
  }
  return tone;
};

export const operationStepLabel = (name: string): string =>
  operationStepLabels.get(name) ?? name.replaceAll("_", " ");

export const operationTargetLabel = (type: string): string =>
  operationTargetLabels.get(type) ?? "対象";
