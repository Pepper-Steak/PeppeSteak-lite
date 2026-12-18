# ネットワーク構成

状態: 設計たたき台

デスクトップ1台の構成（[最小構成の ADR](../adr/2026-12-18-minimal-single-desktop.md)）で、管理 VM、借り手の VM、家の LAN を分け、必要な通信だけを許可する。
ルータで行うのはポート転送だけにし、通信制御はデスクトップ（Proxmox の Firewall とホストの nftables）で行う。

## 構成

```mermaid
flowchart TD
    Internet[Internet] --> Router[家のルータ]
    Router -->|TCP 443・80、踏み台のポート| Desktop[デスクトップ / Proxmox VE]
    Router --- Lan[家の LAN]
    Desktop --- vmbr0[vmbr0: 家の LAN 側]
    Desktop --- vmbr1[vmbr1: 内部用、物理 NIC なし]
    vmbr0 --> Control[管理 VM]
    vmbr1 --> Control
    vmbr1 --> VMs[借り手の VM]
```

| bridge | つなぐもの | 説明 |
| --- | --- | --- |
| `vmbr0` | 物理 NIC、Proxmox の管理口、管理 VM の外向きの NIC | 家の LAN にいる。ルータのポート転送先は管理 VM のこの NIC |
| `vmbr1` | 管理 VM の内向きの NIC、借り手の VM | 物理 NIC につながない。デスクトップで NAT して外へ出す |

## サブネット

| 区分 | サブネット | 主なアドレス |
| --- | --- | --- |
| 借り手（`vmbr1`） | 10.187.100.0/24 | .1 デスクトップ（ゲートウェイ）、.2 管理 VM、.10〜.250 を割当台帳で払い出す |
| 家の LAN（`vmbr0`） | 家のルータの設定に従う | デスクトップの管理口と管理 VM は固定 IP にする |

- 10.187 は元の設計（D-41）から引き継ぐ。VM の中で使われやすい Docker・Podman・k3s・Kubernetes・Tailscale の範囲と重ならない。
- 借り手のサブネットには DHCP を置かない。IP は Cloud-Init で静的に渡す。
- 管理 VM の借り手側の IP（10.187.100.2）は `phone_home` と鍵の照会の URL としてテンプレートに入るため、変えるとテンプレートを作り直す必要がある。

## 通信制御

| 通信 | 許可する範囲 | 制御する場所 |
| --- | --- | --- |
| 外部 → 管理 VM | TCP 443・80 と踏み台のポート（IPv4） | 家のルータのポート転送 |
| 家の LAN → デスクトップの管理口 | TCP 8006・22。貸し手の端末だけにするのが望ましい | ホストの Firewall |
| 管理 VM → デスクトップの Proxmox API | TCP 8006 | ホストの Firewall |
| 管理 VM（踏み台）→ 借り手 VM | TCP 22 だけ。借り手ごとの宛先の制限は踏み台の sshd で行う | VM の Firewall |
| 借り手 VM → 管理 VM | VM 向けの受付口（ホスト鍵の受け取りと鍵の照会）だけ（D-16、D-81） | VM の Firewall |
| 借り手 VM → インターネット | IPv4 NAT。SMTP(25) は拒否（D-12） | デスクトップの nftables、VM の Firewall |
| 借り手 VM → 家の LAN・デスクトップの管理口 | 拒否 | デスクトップの nftables、VM の Firewall |
| 借り手 VM → 他の借り手 VM | 拒否。同じ借り手の VM 間は #27 | VM の Firewall |

- NAT と家の LAN 宛ての拒否は、デスクトップの nftables で `vmbr1` から入る通信に掛ける。宛先がプライベートアドレス（10.0.0.0/8、172.16.0.0/12、192.168.0.0/16、100.64.0.0/10 など）なら、管理 VM の受付口を除いて捨てる。
- 借り手の VM の DNS は、外部の公開リゾルバを使う。時刻は VM の中で公開 NTP に同期させる。
- IPv6 では何も公開しない（D-21）。`vmbr1` に IPv6 の prefix を割り当てず、RA も出さない。

## Proxmox Firewall

VM の NIC ごとに Firewall を有効にし、Worker が VM の作成と終了に合わせて設定を変える。
VM の規則はデータセンターの security group や alias を参照せず、Worker が VM ごとにすべて生成して照合する（D-62）。

- **詐称の防止**: VM の `ipfilter` を有効にし、`ipfilter-net0` の IP set に割り当てた IP だけを登録する。
- **受信**: 管理 VM（踏み台）からの TCP 22 だけを許可する。その他は拒否する。
- **送信**: 内部ネットワーク宛てと TCP 25 を拒否し、それ以外を許可する。例外として、管理 VM の VM 向けの受付口への HTTP を許可する。
- **RA**: VM の Firewall の `radv` を無効のままにする。
- **貸出終了**: 踏み台からの TCP 22 の許可を外す。

データセンターの Firewall を有効にする。無効だと VM ごとの規則が効かない。Worker は起動時と定期的にこれを読み、無効なら要対応に出して配置先から外す。
有効にすると、ホスト自体への通信も既定で遮断される。管理口を締め出さないよう、許可する端末を IP set に入れてから、SSH 接続を開いた状態で有効にする。

同じ bridge 上の VM 間の通信、IP を書き換えた VM からの通信、家の LAN への通信が遮断されることを実機で確認する。

[Proxmox Firewall](https://pve.proxmox.com/wiki/Firewall)。

## 踏み台

借り手の端末から OpenSSH の ProxyJump で踏み台を経由し、自分の VM へ接続する。
踏み台と VM の認証は、どちらも借り手の端末で行う。秘密鍵を踏み台に置かず、agent forwarding も使わない。
[ProxyJump](https://man.openbsd.org/ssh_config#ProxyJump)。

### 照会型の接続許可

照会型の接続許可は D-02 で決定済みで、実機では未検証。

- 踏み台の OS アカウントは利用者共通の1つとする。利用者は、提示された Ed25519 公開鍵の fingerprint で識別する。
- sshd は `AuthorizedKeysCommand <照会コマンド> %u %f` で、提示された鍵の fingerprint を照会コマンドへ渡す。照会コマンドは、専用の権限なしユーザーで実行する。
  - 照会コマンドは、VM の照会のスクリプト（D-81）と同じ形にする。照会専用入口へ fingerprint を HTTP で送り、返った行をそのまま出す。
  - sshd は `AuthorizedKeysCommand` の実行に上限時間を設けないので、照会コマンドが5秒で打ち切り、失敗したら何も出さない（D-83）。
  - `AuthorizedKeysCommand` と `AuthorizedKeysCommandUser` は共通アカウントの `Match` ブロックの中だけに置き、照会コマンドも `%u` が共通アカウントでなければ何も出さない。`PermitRootLogin no` とする（D-83）。応答の `restrict` はコマンドの実行を止めないので、貸し手の管理用のアカウントなど他のアカウントで照会の結果が使われると、そのアカウントでコマンドを実行できてしまう。
- 照会専用入口は、登録済みの fingerprint の利用者について、有効な貸出の VM をまとめた次の1行を返す。

  ```text
  restrict,port-forwarding,permitopen="<VM1 の IP>:22",permitopen="<VM2 の IP>:22" ssh-ed25519 <公開鍵>
  ```

- 未登録の鍵、終了処理中または終了した貸出、接続できる VM がない場合は何も返さない。鍵の一覧は取得できない形にする。
- `permitopen` は名前解決もパターン照合もしない。接続案内では宛先に VM の IP を使わせる。
- 共通アカウントの `Match` ブロックの設定:
  - `AuthorizedKeysFile none`（鍵のファイルは使わず、照会だけで決める）
  - `AuthorizedKeysCommand` と `AuthorizedKeysCommandUser`（上記）
  - `AllowTcpForwarding local`
  - `PermitListen none`
  - `PermitTTY no`
  - `MaxSessions 0`
  - `PubkeyAcceptedAlgorithms ssh-ed25519`
  - `AuthenticationMethods publickey`
- `MaxSessions 0` で、シェル・コマンド実行・SFTP を禁止したまま転送だけを許可する。
- 照会できないとき（管理 VM の停止中など）は、何も返らないので新規の認証は失敗する。
- 踏み台の sshd は管理 VM の中で動くので、照会専用入口は loopback だけで待ち受ける。踏み台には照会のための秘密情報を置かない。
- インターネットの誰でも、秘密鍵なしで公開鍵を出すだけで照会を起こせる。相手ごとの抑制は sshd の `MaxStartups`・`MaxAuthTries` と、`PerSourcePenalties`（OpenSSH 9.8 以降）で行う。
- 照会の正本は管理 DB だけにする。借り手の追加・VM の増減・貸出終了のたびに、踏み台の設定を書き換えたり sshd を再読み込みしたりしない。

[sshd_config](https://man.openbsd.org/sshd_config#AuthorizedKeysCommand)、[authorized_keys の鍵オプション](https://man.openbsd.org/sshd#AUTHORIZED_KEYS_FILE_FORMAT)。

### IP の再利用と既存接続

`permitopen` は認証した時点で決まり、その SSH 接続が続く間は有効なまま残る。
sshd には、通信の有無に関係なく接続を打ち切る最大寿命の設定がない。
そのため、借り手は別の VM との通信を続けている限り、削除した VM の IP を指す許可を持ったまま接続を保てる。
この IP が他の借り手に割り当てられると、その VM の 22番に届いてしまう。踏み台からの通信は送信元が同じなので、VM の Firewall では借り手を区別できない。

D-15 では、貸出中に削除された VM の IP をその貸出の予備として保持し、他の借り手へ回さない。
他の借り手に割り当てるのは、貸出が終了し、次の節の手順で接続を閉じた後だけにする。

### 貸出終了時の既存接続

照会で拒否するだけでは、確立済みの接続から終了した貸出の VM へ転送できてしまう。
D-11 では、踏み台に常駐処理を置かずに次の組み合わせで閉じる。

1. 照会を拒否し、新規の認証を止める。
2. VM の Firewall で踏み台からの 22番を外し、VM を停止する。以後、その VM への転送は届かない。
3. 踏み台の sshd で、無通信のチャネルを閉じ（`ChannelTimeout`）、開いたチャネルのない接続を閉じる（`UnusedConnectionTimeout`）。
4. IP は冷却期間を置いてから再割当する。冷却期間は、`ChannelTimeout`、`UnusedConnectionTimeout`、TCP の再送が打ち切られるまでの時間の合計より長くする。

手順 2 で VM を止めて Firewall で破棄すると、踏み台には RST が返らない。そのため転送チャネルは開いたまま残り、実際に閉じるのは手順 3 の `ChannelTimeout` になる。
`ChannelTimeout` は、無操作の借り手のセッションも閉じる。値は利用に支障のない長さにし、クライアント側の keepalive（`ServerAliveInterval`）で延長されるかも確認する。
各タイムアウトの値と冷却期間、利用する OpenSSH の版での動作は、実機で確認する（#21）。
停止した VM の IP への転送の開始を繰り返すと、接続が `UnusedConnectionTimeout` に掛からず残る可能性がある。これも #21 で試験する。
確認できなかった場合は、踏み台上で対象の接続を切断する処理を再検討する。
この組み合わせは、借り手が信頼できる少人数であることを前提にしている。

## 参照した仕様

- Proxmox: [ネットワーク](https://pve.proxmox.com/wiki/Network_Configuration)、[Firewall](https://pve.proxmox.com/wiki/Firewall)。
- OpenSSH: [sshd_config](https://man.openbsd.org/sshd_config)、[ssh_config](https://man.openbsd.org/ssh_config)。
