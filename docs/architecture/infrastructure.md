# インフラ構成

状態: 設計たたき台

初期版は、メンバーが用意するデスクトップ1台で動かす（[最小構成の ADR](../adr/2026-12-18-minimal-single-desktop.md)）。
元のリポジトリ（Pepper-Steak/PeppeSteak）の、IX3315・管理ホスト・提供ホスト3台を前提にした構成は使わない。

## 配置

```text
家のルータ
├─ TCP 443（と証明書の取得用の 80）→ 管理 VM / Caddy
└─ TCP <踏み台のポート>             → 管理 VM / sshd（踏み台）

デスクトップ（Proxmox VE）
├─ 管理 VM（Debian 13）
│  ├─ Caddy … 管理画面の HTTPS だけ。経路は固定
│  ├─ 管理 UI + Backend API + Worker + 照会専用入口 + VM 向けの受付口
│  ├─ 管理 DB（SQLite）
│  └─ sshd … 踏み台（照会型、D-02）
└─ 借り手の VM … 内部用の bridge に置き、デスクトップで NAT して外へ出す
```

- 管理 VM は貸し手が作る。PeppeSteak は管理 VM 自身を Proxmox から操作しない。
- 提供ホストは管理 DB に1台だけ登録する。配置のコードは複数のホストを扱えるが、初期版の完成条件には含めない。
- 管理 DB は SQLite とする（[保存方式の ADR](../adr/2026-12-11-persistence-strategy.md)）。Caddy の Admin API は使わず、設定ファイルで固定する。
- ネットワークの詳細は [ネットワーク構成](network.md)。

## 構築先の要件

| 対象 | 要件 |
| --- | --- |
| デスクトップ | Proxmox VE を入れてよい、24時間動かせる x86-64 の機器。CPU の仮想化支援（`/dev/kvm`）が使えること |
| 回線とルータ | IPv4 のポート転送ができること（他の契約者と IPv4 を共有する方式では不可）。固定 IP でなくてもよい |
| DNS | 管理画面の名前を1つ、デスクトップの家の公開 IPv4 に向けられること（ドメインは未決） |
| ログイン | 外部 IdP。初期版は Google（OIDC）と GitHub（GitHub App）（D-77） |

ポート転送ができない場合は、Cloudflare Tunnel などで入口を作る案を検討する（[最小構成の ADR](../adr/2026-12-18-minimal-single-desktop.md#検討した案)）。

## 構築の手順

1. デスクトップに Proxmox VE を入れる。VM 用のディスクは LVM-thin とし、thin pool のゼロ埋めを有効にする（D-64）。
2. 内部用の bridge と NAT と Firewall を設定する（[ネットワーク構成](network.md)）。
3. pool `peppesteak` と `peppesteak-templates` を作り、Worker 用の `peppesteak@pve!worker` の token と ACL を作る（D-60）。
4. Cloud-Init に対応した Linux のテンプレートを1つ作る（下の「VM の払い出し」）。
5. 管理 VM を作り、管理アプリと Caddy と踏み台の sshd を置く（下の「管理 VM の配置と更新」）。
6. 家のルータでポート転送を設定し、DNS に管理画面の名前を登録する。
7. 管理 VM のバックアップを取り、戻す手順を一度試す（下の「保存と復旧」）。

### Proxmox の権限

| ACL のパス | ロール（D-60） |
| --- | --- |
| `/pool/peppesteak` | 自作のロール。`VM.Allocate`・`VM.Audit`・`VM.PowerMgmt` と、`VM.Config` の CPU・Memory・Disk・Network・Options・Cloudinit |
| `/pool/peppesteak-templates` | `PVETemplateUser` |
| VM 用の storage | `PVEDatastoreUser` |
| 借り手用の bridge | `PVESDNUser` |
| `/`（下位に伝えない） | `Sys.Audit` だけを持つ自作のロール |

token は管理 VM の credstore に置く（D-54）。API の接続先とホストの CA（`/etc/pve/pve-root-ca.pem`、D-61）は管理 DB の提供ホストの行に置く。

## 貸出容量とストレージ

- 貸出に使える CPU・メモリ・ディスクを、貸し手が割当台帳に登録する（D-89 の規則）。管理 VM の分（2 vCPU・2 GiB・16 GiB）とホスト用の 4 GiB を先に除く。
- VM のディスクは SSD の LVM-thin に置く。割当台帳では仮想的な大きさで数え、割り当て過ぎをしない（D-65）。
- snapshot は使わない。VM はテンプレートから full clone で作る。テンプレートのディスクは `discard=on`・`ssd=1` とする。
- 停止した VM や貸出終了後のディスクも、削除するまで容量を使用中として数える。

## VM の払い出し

- テンプレートは Cloud-Init に対応した Linux を1つ用意する（#22 の初期値）。CPU type はホストが1台なので `host` でよい。
- Backend は、借り手本人の検証済みの Ed25519 公開鍵と静的な IP を Cloud-Init で渡す（D-81）。
- IP は借り手用サブネットの専用範囲から割り当てる。割当・予備・冷却・解放は割当台帳で追跡する（D-15、D-18）。
- テンプレートの sshd は公開鍵認証だけを受け付け、`PubkeyAcceptedAlgorithms ssh-ed25519` とする。
- SSH のホスト鍵は VM ごとに生成し、テンプレートに残さない。

### ホスト鍵の受け取りと鍵の照会

- テンプレートの `/etc/cloud/cloud.cfg.d/` に、VM 向けの受付口の URL を固定した `phone_home` を置く（D-16）。URL は管理 VM の借り手用 bridge 側の IP を使う。
- VM 向けの受付口は、送信元 IP が「初回起動待ち」の VM に割り当てた IP のときだけ、1回だけ受け付ける。送信元 IP は Proxmox Firewall の `ipfilter` で詐称できない。
- テンプレートに鍵の照会（D-81）の sshd 設定と照会のスクリプトを入れる。照会は5秒で打ち切り、失敗したら何も出さない。

## 管理 VM の配置と更新

D-52 に従う。

```text
/opt/peppesteak/releases/<版>/peppesteak   # UI とマイグレーションの SQL を埋め込んだバイナリ
/opt/peppesteak/current -> releases/<版>
/etc/peppesteak/                           # 起動設定
/etc/credstore/peppesteak.*                # 秘密情報（D-54）
/var/lib/peppesteak/                       # 管理 DB と、マイグレーションの前の複製
```

- 専用のシステムユーザーで動かし、systemd の制限で書き込める場所を `/var/lib/peppesteak/` に絞る。
- unit は `Type=notify` とし、`Restart=on-failure` で再起動する。
- 更新は、版のタグからビルドしたバイナリを SSH で `releases/<版>/` へ送り、`current` を切り替えて起動し直す。直前の版は残す。
- マイグレーションは前に進めるだけにし、適用前に `VACUUM INTO` で複製を取る（[保存方式の ADR](../adr/2026-12-11-persistence-strategy.md)）。

## 秘密情報

D-54・D-55 に従う。

| 秘密情報 | 使う部分 | 期限 |
| --- | --- | --- |
| Proxmox の API token | Worker | 1年 |
| Google の OAuth クライアントのシークレット（D-77） | API | なし。年に1回入れ替える |
| GitHub App のクライアントシークレット（D-77） | API | なし。年に1回入れ替える |

- `/etc/credstore/` に root だけが読めるファイルとして置き、unit の `LoadCredential=` で渡す。環境変数・起動設定のファイル・管理 DB・リポジトリには置かない。
- 漏えいしたときは、発行元で無効にし、新しいものを発行して credstore を書き換え、再起動する。

## ログと記録

- アプリのログ（`log/slog` の JSON）と踏み台の sshd のログは、管理 VM の journald に90日残す。
- 監査の記録と IP の割当の履歴は管理 DB に1年残す。
- 借り手の VM の外向きの通信は、デスクトップの nftables で送信元と宛先を記録する（悪用の苦情への対応）。記録の方式と保存期間は未決。
- セッションの検証子・cookie・招待のトークン・ID Token・秘密情報は記録しない（D-73）。

## 保存と復旧

| 対象 | 保持するもの |
| --- | --- |
| 管理 DB | 利用者、貸出、割当台帳、SSH 公開鍵、提供ホスト、VM とホスト鍵、処理履歴 |
| 管理 VM | 起動設定、秘密情報、踏み台の SSH ホスト鍵、Caddy の証明書 |
| 借り手の VM | 対象外。VM の中のデータは借り手が自分で守る |

- 管理 VM は Proxmox の `vzdump` で、デスクトップとは別のディスクにバックアップする。秘密情報を含むので、読める人を絞る。
- 管理 DB は SQLite のオンラインバックアップなど、整合性を保てる方法で保存する。
- 復旧では、管理 DB を戻してから、Proxmox の状態と照合して再照合を始める。
- 借り手の VM を復元するときは、先に割当台帳で IP を予約する（D-46）。

## 再起動と停電

- デスクトップの BIOS で、AC 電源の復帰時に電源を入れる設定にする。
- 管理 VM は `onboot=1` にする。借り手の VM は、Worker が希望する状態を写した `onboot` で起動する（D-47）。
- 管理 VM が起動すると、Worker は期限切れの貸出を終了処理中にしてから、Proxmox との照合を続ける（D-48）。
- 管理 DB の SQLite は WAL と `synchronous=FULL` を使う。

## 停止の影響

| 停止するもの | 影響 |
| --- | --- |
| デスクトップ・家の回線 | すべてが止まる。借り手の VM も止まる |
| 管理 VM だけ | 管理画面が止まり、踏み台の新しい SSH 認証も止まる。借り手の VM は動き続ける |
| 管理アプリの更新・再起動 | 管理画面と踏み台の新しい SSH 認証が止まる。確立済みの SSH と借り手の VM は続く |

管理 VM・デスクトップ・家の回線が止まっても、製品から誰にも知らされない。貸し手が画面を開くか、借り手からの連絡で気づく（D-50）。
