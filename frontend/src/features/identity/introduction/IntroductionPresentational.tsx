import type { ReactElement } from "react";
import { ButtonLink } from "../../../components/ui/Button/Button.tsx";
import { Card, Section } from "../../../components/ui/Card/Card.tsx";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader.tsx";
import { Stack } from "../../../components/ui/Stack/Stack.tsx";
import { Text } from "../../../components/ui/Text/Text.tsx";
import "../../../shell/app.css";

const fee = "利用料金：メンバーに昼飯1回おごり";
const logIn = "ログイン";
const lead = "余っているパソコンの計算資源を、信頼できる少人数に貸し出すための管理画面です。";
const eligibility = "貸し手に招待されたアカウントで利用できます。";
const features = [
  { title: "容易に貸す", description: "借り手ごとの資源の上限と貸出期限を設定できます。" },
  {
    title: "容易に使う",
    description: "VM を作り、自分のパソコンを閉じても動き続ける環境に SSH で接続できます。",
  },
  { title: "セキュアに貸す", description: "借り手ごとに権限・通信・資源を分けます。" },
  { title: "確実に終える", description: "期限や貸し手の操作で貸出が終了します。" },
] as const;
const steps = [
  "貸し手がアカウントを登録します。",
  "SSH 公開鍵を登録します。",
  "VM を作ります。",
  "SSH で接続します。",
  "期限が来ると、VM への接続が利用できなくなります。",
] as const;

const IntroductionPresentational = ({ loginTo }: { readonly loginTo: string }): ReactElement => (
  <main className="ps-standalone">
    <PageHeader title="PeppeSteak の紹介" />
    <Stack>
      <Text>{lead}</Text>
      <div>
        <ButtonLink to={loginTo} variant="primary">
          {logIn}
        </ButtonLink>
      </div>
      <Text variant="muted">{eligibility}</Text>
    </Stack>
    <Section title="できること">
      <Stack>
        {features.map(({ title, description }) => (
          <Card key={title}>
            <Stack gap="small">
              <Text variant="strong">{title}</Text>
              <Text>{description}</Text>
            </Stack>
          </Card>
        ))}
      </Stack>
    </Section>
    <Section title="使い方">
      <Card>
        <ol>
          {steps.map((step) => (
            <li key={step}>
              <Text>{step}</Text>
            </li>
          ))}
        </ol>
      </Card>
    </Section>
    <Section title="利用料金">
      <Card>
        <Text>{fee}</Text>
      </Card>
    </Section>
  </main>
);

export { IntroductionPresentational };
