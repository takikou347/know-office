// 設定の画面。外の鍵の入れ直し、全体のルールとサービスの初期値、GitHub、セッションとパスキー、拡張。どれもゲートウェイから読む
import type { Extension } from "@know-office/core";
import { Button, List } from "knowidea-ui";
import { useState } from "react";
import type { ToggleExtension } from "../../parts/navigate.ts";
import { Part, Section, Toc } from "../../parts/section.tsx";
import { DocsRepo } from "./DocsRepo.tsx";
import { GitHubCard } from "./GitHubCard.tsx";
import { KeyReentry } from "./KeyReentry.tsx";
import { McpClients } from "./McpClients.tsx";
import { OfficeRules } from "./OfficeRules.tsx";
import { Passkey } from "./Passkey.tsx";
import { Sessions } from "./Sessions.tsx";

/** 設定の目次。長い画面なので、スマートフォンで目当ての所まで送れるようにする */
const SETTINGS_TOC = [
  { id: "rules", label: "全体のルール" },
  { id: "service-defaults", label: "サービスの初期値" },
  { id: "github", label: "GitHub" },
  { id: "sessions", label: "セッションと鍵" },
  { id: "mcp", label: "MCP" },
  { id: "extensions", label: "拡張" },
] as const;

export interface SettingsPageProps {
  /** 入口が返した拡張 */
  extensions: readonly Extension[];
  /** 拡張を入れるか切る */
  toggleExtension: ToggleExtension;
}

export function SettingsPage({ extensions, toggleExtension }: SettingsPageProps) {
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <Section>
      <Toc label="設定の目次" items={SETTINGS_TOC} />
      <KeyReentry />
      <OfficeRules />
      <div id="github" className="ko-anchor">
        <GitHubCard />
      </div>
      <DocsRepo />
      <Part title="セッションと鍵" id="sessions">
        <Sessions />
        <Passkey />
        <p>鍵は入口だけが持ち、画面には出しません</p>
      </Part>
      <McpClients />
      <Part title="拡張" id="extensions">
        {extensions.length === 0 ? (
          <p>拡張はありません</p>
        ) : (
          <List
            label="拡張"
            items={extensions.map((e) => ({
              id: e.id,
              title: e.title,
              meta: e.enabled ? "入れている" : "入れていない",
              side: (
                <Button
                  variant="secondary"
                  aria-label={`${e.title}を${e.enabled ? "外す" : "入れる"}`}
                  loading={busy === e.id}
                  onClick={() => {
                    setBusy(e.id);
                    void toggleExtension(e.id, !e.enabled).finally(() => setBusy(null));
                  }}
                >
                  {e.enabled ? "外す" : "入れる"}
                </Button>
              ),
            }))}
          />
        )}
        <p>外しても拡張のデータは消えず、入れ直すと戻ります</p>
      </Part>
    </Section>
  );
}
