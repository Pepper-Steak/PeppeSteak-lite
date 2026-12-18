# アーキテクチャ全体

状態: 設計たたき台

目的と完成条件は [PRD](../PRD.md)、事実・決定・未決事項は [索引](../decisions.md) から対象別の事実、ADR、GitHub Issues を参照する。
ここに書く構成は設計であり、実機には未構築。初期版はデスクトップ1台で動かす（[最小構成の ADR](../adr/2026-12-18-minimal-single-desktop.md)）。

## 資料の分担

各トピックの正本は1か所に置き、他の資料はリンクで参照する。

| トピック | 正本 |
| --- | --- |
| 構成、リソース、処理の流れ | この資料 |
| 配置、構築の手順、管理 VM の配置と更新、秘密情報、ログと記録、保存と復旧、再起動と停電、停止の影響 | [インフラ構成](infrastructure.md) |
| bridge とサブネット、通信制御、Proxmox Firewall、踏み台 | [ネットワーク構成](network.md) |
| 管理 UI 向け API の契約と規約 | [管理 UI 向け API](api.md) |
| Worker、外部製品との連携 | [バックエンド](backend.md) |
| 画面と状態表示 | [フロントエンド](frontend.md) |

## 構成

コードは DDD に沿って書く（D-01）。コンテキストは identity / lending / compute の3つとする。
管理 VM に、管理 UI・Backend・Worker・管理 DB・Caddy・踏み台の sshd をまとめる。管理 UI・Backend・Worker は1つのバイナリで配る（D-52）。
借り手の VM は、管理 VM と同じデスクトップの Proxmox に置く。

```mermaid
flowchart LR
    Owner[貸し手] -->|HTTPS| Caddy
    Borrower[借り手] -->|HTTPS| Caddy
    Borrower -->|SSH / ProxyJump| Bastion
    API -->|OIDC・OAuth 2.0| IdP[外部 IdP（Google・GitHub）]

    subgraph Desktop[デスクトップ / Proxmox VE]
        subgraph Management[管理 VM]
            Caddy[Caddy] --> UI[管理 UI]
            Caddy --> API[Backend API]
            API --> DB[(管理 DB)]
            Worker[Worker] <--> DB
            Lookup[照会専用入口] --> DB
            VMGate[VM 向けの受付口] --> DB
            Bastion[sshd / 踏み台] -->|鍵の照会| Lookup
        end
        VM1[借り手の VM]
        VM2[借り手の VM]
    end

    Worker -->|Proxmox API| Desktop
    Bastion -->|TCP 22 のみ| VM1
    Bastion -->|TCP 22 のみ| VM2
    VM1 -->|phone_home・鍵の照会| VMGate
    VM2 -->|phone_home・鍵の照会| VMGate
```

| 部分 | 責任 |
| --- | --- |
| 管理 UI | 紹介ページ、貸し手の登録・割当・終了、借り手の VM の操作、状態と進捗の表示、貸し手への要対応の表示 |
| Backend API | ログイン、対象単位の認可、上限・期限・入力の検証、依頼の永続化 |
| Worker | Proxmox への反映、結果の確認、再試行、期限の検出 |
| 管理 DB | 利用者、貸出、割当台帳、提供ホスト、VM、処理履歴 |
| 照会専用入口 | 踏み台からの鍵の照会に応じ、その時点の貸出から許可を返す |
| VM 向けの受付口 | 借り手の VM が初回起動時に送る SSH ホスト公開鍵を受け取り（D-16）、VM の sshd からのログインのたびの鍵の照会に答える（D-81） |
| Caddy | 管理 UI の TLS 終端と証明書の取得・更新。経路は固定 |
| 踏み台 | 借り手の SSH 認証と、自分の VM の 22番への転送だけを許可する。状態を持たない |
| Proxmox | VM・ディスク・NIC と、VM の NIC ごとの Firewall |

Frontend は Backend API だけを使う。Proxmox の認証情報はブラウザと借り手の VM へ渡さない。
管理画面の名前（ドメイン）は未決とし、DNS は手で1件登録するだけにする。Worker は DNS を操作しない。

## 主なリソース

| リソース | 内容 |
| --- | --- |
| 貸出 (Lending) | 借り手（個人）と期限。状態は有効・一時停止・終了処理中・終了（D-68） |
| 割当台帳 (AllocationLedger) | 提供ホストの貸出容量、貸出ごとの割当上限、予約、IP の状態（D-18） |
| VM (Instance) | 提供ホスト・VMID・サイズ・使用する予約、ホスト鍵、作成から削除までの段階、鍵の照会のオン・オフ（D-81）、希望する状態と観測した状態 |
| 処理 (Operation) | 作成・起動・停止・終了などの依頼。対象と借り手、状態、段階、外部タスク ID、試行回数、止まった段階と理由 |

- 借り手は `kind`（当面は `user` だけ）と `id` の組で表す（[借り手を単位にした API の ADR](../adr/2026-11-20-borrower-scoped-api.md)）。組織は後の版で足す。
- IP の状態は、空き・予約・使用中・予備・冷却中。貸出中に削除された VM の IP は、その貸出の予備に戻る（D-15）。借り手による自分の VM の削除は D-37、削除時の資源処理の詳細は #29。
- VM が Proxmox 上に残っている間、その IP は停止中や貸出の終了後も使用中のままにする（D-46）。
- VM の希望する状態は、借り手が最後に選んだ起動・停止とし、Proxmox の `onboot` に写す。VM の中からの shutdown も停止として扱う（D-47）。

## 処理の流れ

外部製品への変更は Worker が非同期に行う。API は依頼を受け付けると Operation の ID を返し、画面はその ID で進捗を取得する。
Operation は、その借り手本人と貸し手が見られる。

### VM 作成

1. 依頼者が貸出の本人であること、貸出が有効で期限内であること、テンプレート、サイズを検証する。
2. 割当台帳で、借り手の上限・ホストの容量・IP をまとめて検査し、予約する。IP は貸出の予備を優先して使う。
3. VM と Operation を、予約と同じトランザクションで保存する。
4. Proxmox で VMID を採番し、テンプレートから full clone で VM を作る（D-65）。VM の tags に Operation ID を付ける。
5. Cloud-Init で、借り手本人の SSH 公開鍵と IP を設定する。後から登録した鍵は、ログインのたびの鍵の照会で届ける（D-81）。
6. VM の NIC の Firewall を設定し、`onboot=1` にしてから起動する（D-47）。設定内容は [ネットワーク構成](network.md#proxmox-firewall)。
7. 起動後、VM が `phone_home` で送るホスト鍵を受け取り、借り手に fingerprint を表示する。受け取れなかった場合の接続可否と再送方法は #32。

[Proxmox の Cloud-Init](https://pve.proxmox.com/wiki/Cloud-Init_Support)。VM の中のアプリの配置は借り手が行う。VM 内の Web アプリは、借り手が `ssh -L` で手元から確認する。

### 貸出の終了

貸し手の操作か、Worker による期限到来の検出で始まる（D-10）。

1. 貸出を終了処理中にする。この時点から、借り手の新しい操作と踏み台の新規認証は拒否される。
2. 踏み台から VM への通信を Firewall で遮断する（`block_bastion`）。
3. `onboot=0` にしてから VM を停止する（`power_off_instances`、D-47）。
4. 削除済みの VM の IP を冷却中にする（`start_cooldown`）。冷却期間を過ぎるまで、他の借り手へ割り当てない。残っている VM の IP は、Worker が VM の削除を確認してから冷却中にする（D-46）。
5. すべての段階を確認してから、貸出を終了と表示する。

- 確立済みの SSH 接続を閉じる仕組みは [ネットワーク構成](network.md#貸出終了時の既存接続) に書く（D-11）。
- ディスクは削除まで容量を使用中として数える。削除は貸出の終了とは別の操作とし、終了した貸出に残った VM は貸し手が削除できる（[ADR](../adr/2026-11-19-lender-management-api.md)）。保持期間と Worker による自動の削除は #26。

### 貸出の一時停止と再開

悪用が分かったときなどに、貸し手が行う（D-68）。

1. 貸出を一時停止にする。この時点から、借り手の新しい操作と踏み台の新規認証は拒否される。
2. 踏み台から VM への通信を Firewall で遮断し（`block_bastion`）、`onboot=0` にしてから VM を停止する（`power_off_instances`）。
3. 再開では、借り手が最後に選んだ電源の状態（`restore_power`、D-47）と踏み台からの許可（`allow_bastion`）を戻す。

- ディスク・IP・容量の予約は保持する。期限は止まらず、一時停止中に期限が来れば終了する。

## 失敗時の方針

Proxmox の操作を一括で更新するトランザクションは持たない。
各段階の結果を保存し、希望する状態と実際の状態を照合して、未完了の段階だけを再実行する。

- タイムアウトしたら、外部側の結果を確認してから再試行する。VM は tags の Operation ID で確認する。
- 再試行の直前に貸出の状態を確認する。終了した貸出の処理は、接続を復活させずに打ち切る。
- 管理下に登録していない VM には触れない。
- 再試行で直らない失敗と Worker の停止は、貸し手の画面の「要対応」に出す。製品から通知は送らない（D-50）。
