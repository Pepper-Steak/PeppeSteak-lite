import type { ReactElement } from "react";
import type { InstanceConnection } from "../../../api/compute.ts";
import { Button } from "../../../components/ui/Button/Button.tsx";
import { Card, Section } from "../../../components/ui/Card/Card.tsx";
import { CodeBlock } from "../../../components/ui/CodeBlock/CodeBlock.tsx";
import { Notice } from "../../../components/ui/Notice/Notice.tsx";
import { Row, Stack } from "../../../components/ui/Stack/Stack.tsx";
import { StatusPill } from "../../../components/ui/StatusPill/StatusPill.tsx";
import { Switch } from "../../../components/ui/Switch/Switch.tsx";
import { Text } from "../../../components/ui/Text/Text.tsx";
import { instanceDetailCopy as copy } from "./instanceDetailCopy.ts";
import type { ReadyInstanceDetailProps } from "./instanceDetailTypes.ts";

interface ConnectionProps {
  readonly connection: InstanceConnection | undefined;
  readonly connectionError: boolean;
  readonly onRetry: () => void;
}

const fingerprint = (value: string | null): string => {
  if (value === null) {
    return copy.unknown;
  }
  return value;
};

const ReadyConnection = ({
  connection,
}: {
  readonly connection: InstanceConnection;
}): ReactElement => {
  const config = [
    `Host ${connection.instanceAddress}`,
    `  HostName ${connection.instanceAddress}`,
    `  User ${connection.instanceUser}`,
    `  ProxyJump ${connection.bastionUser}@${connection.bastionHost}:${String(connection.bastionPort)}`,
    `  HostKeyAlias ${connection.instanceAddress}`,
  ].join("\n");
  return (
    <Stack>
      <Row align="between">
        <Text>{copy.connection}</Text>
        <StatusPill label={copy.connectionReady} tone="ok" />
      </Row>
      <Text>{`踏み台: ${connection.bastionHost}:${String(connection.bastionPort)}（${connection.bastionUser}）`}</Text>
      <Text>{`VM: ${connection.instanceAddress}（${connection.instanceUser}）`}</Text>
      <Text>{`踏み台の fingerprint: ${connection.bastionHostKeyFingerprint}`}</Text>
      <Text>{`VM の fingerprint: ${fingerprint(connection.instanceHostKeyFingerprint)}`}</Text>
      <Section title="SSH 設定例">
        <Card>
          <CodeBlock value={config} />
        </Card>
      </Section>
    </Stack>
  );
};

const ConnectionDetails = ({
  connection,
  connectionError,
  onRetry,
}: ConnectionProps): ReactElement => {
  if (connectionError) {
    return (
      <Notice
        actions={
          <Button onClick={onRetry} variant="on-tint">
            {copy.retry}
          </Button>
        }
        title={copy.connectionFailed}
        tone="error"
      />
    );
  }
  if (connection === undefined || connection.status === "preparing") {
    return <Notice title={copy.connectionPreparing} tone="note" />;
  }
  if (connection.status === "host_key_unknown") {
    return <Notice title={copy.hostKeyWarning} tone="warn" />;
  }
  return <ReadyConnection connection={connection} />;
};

const ConnectionSection = (props: ReadyInstanceDetailProps): ReactElement => (
  <Section title={copy.connection}>
    <Card>
      <ConnectionDetails
        connection={props.connection}
        connectionError={props.connectionError}
        onRetry={props.onRetryConnection}
      />
    </Card>
  </Section>
);

const KeyLookupSection = ({
  instance,
  keyLookupBusy,
  onToggleKeyLookup,
}: Pick<
  ReadyInstanceDetailProps,
  "instance" | "keyLookupBusy" | "onToggleKeyLookup"
>): ReactElement => (
  <Section title="接続の鍵">
    <Card>
      <Stack>
        <Text>{copy.keyLookupHelp}</Text>
        <Switch
          checked={instance.keyLookupEnabled}
          disabled={keyLookupBusy}
          label={copy.keyLookup}
          onChange={onToggleKeyLookup}
        />
      </Stack>
    </Card>
  </Section>
);

export { ConnectionSection, KeyLookupSection };
