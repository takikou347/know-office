// アイデアとサービスの画面。一覧 (段階のフィルター、追加、カード) と 1 つのサービスの画面を道で分けて出す (サービスと拡張の 3.1 から 3.3)
import { labelOf, optionsOf } from "@know-office/core/master/master";
import { SERVICE_KINDS } from "@know-office/core/master/service-kinds";
import { SERVICE_STAGES } from "@know-office/core/master/service-stages";
import { ServiceCard, ServiceStage } from "@know-office/core";
import { Badge, Card, EmptyState, Field, Select, Stack } from "knowidea-ui";
import { useState } from "react";
import { z } from "zod";
import { FailedAlert, useLoad } from "../../parts/load.tsx";
import type { Navigate } from "../../parts/navigate.ts";
import { IdeaForm } from "./IdeaForm.tsx";
import { UNSET } from "./labels.ts";
import { ServiceView } from "./ServiceView.tsx";

export interface ServicesPageProps {
  /** 今の道。`/services/<サービス ID>` なら詳細を出す */
  pathname: string;
  /** 道を移す */
  navigate: Navigate;
}

/** 段階のフィルターの、すべてを出す値 */
const ALL = "all";

/** アイデアとサービスの画面 */
export function ServicesPage({ pathname, navigate }: ServicesPageProps) {
  const id = z.uuid().safeParse(pathname.split("/")[2]);
  const [tick, setTick] = useState(0);
  const [stage, setStage] = useState<ServiceStage | typeof ALL>(ALL);
  const loaded = useLoad(z.array(ServiceCard), (a) => a.api.v1.services.$get({ query: { limit: "100" } }), tick);
  const reload = () => setTick((t) => t + 1);
  const all = loaded.state === "ok" ? loaded.data : [];
  const shown = stage === ALL ? all : all.filter((c) => c.stage === stage);

  if (id.success) return <ServiceView key={id.data} serviceId={id.data} tick={tick} onChanged={reload} />;
  return (
    <Stack gap={4}>
      <div className="ko-toolbar">
        <Field label="段階">
          <Select
            aria-label="段階"
            value={stage}
            options={[{ value: ALL, label: "すべて" }, ...optionsOf(SERVICE_STAGES)]}
            onValueChange={(v) => {
              const next = ServiceStage.safeParse(v);
              setStage(next.success ? next.data : ALL);
            }}
          />
        </Field>
        <IdeaForm
          onAdded={(card) => {
            setStage(ALL);
            reload();
            navigate(`/services/${card.id}`);
          }}
        />
      </div>
      {loaded.state === "failed" ? <FailedAlert title="サービスを読めませんでした" failure={loaded} /> : null}
      {loaded.state === "loading" ? <p role="status">サービスを読んでいます</p> : null}
      {loaded.state === "ok" ? <ServiceCards shown={shown} /> : null}
    </Stack>
  );
}

/**
 * サービスのカードを並べる。カードには段階、種類、リポジトリを出す
 * @param props 出すサービス
 * @param props.shown 段階で絞ったサービス
 * @returns カードの並び
 */
function ServiceCards({ shown }: { shown: ServiceCard[] }) {
  if (shown.length === 0) return <EmptyState title="データがありません">「アイデアを足す」から始められます</EmptyState>;
  return (
    <ul className="ko-cards" aria-label="アイデアとサービス">
      {shown.map((s) => (
        <li key={s.id}>
          <Card
            as="div"
            title={s.name}
            href={`/services/${s.id}`}
            badge={<Badge>{labelOf(SERVICE_STAGES, s.stage)}</Badge>}
            meta={[
              { label: "種類", value: labelOf(SERVICE_KINDS, s.kind) },
              { label: "リポジトリ", value: s.repo ?? UNSET },
            ]}
          />
        </li>
      ))}
    </ul>
  );
}
