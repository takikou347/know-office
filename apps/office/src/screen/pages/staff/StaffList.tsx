// 社員の画面の入口。社員をカードで並べる一覧と、組織図をタブで分けて出し、一覧の上から社員を足す (社員と勤怠の 3.4、タスクとレビューの 3.1)
import type { StaffId, StaffOverview } from "@know-office/core";
import { labelOf } from "@know-office/core/master/master";
import { MODELS } from "@know-office/core/master/models";
import { Card, Tabs } from "knowidea-ui";
import type { Navigate } from "../../parts/navigate.ts";
import type { Loaded } from "../../parts/load.tsx";
import { FailedAlert } from "../../parts/load.tsx";
import { OrgChart } from "../../parts/org-chart.tsx";
import { StaffStatus } from "../../parts/staff-status.tsx";
import { StaffAdd } from "./StaffAdd.tsx";

const staffViews = ["list", "org"] as const;
type StaffView = (typeof staffViews)[number];

/**
 * 道の問いの view から開くタブを決める。知らない値と無い時は一覧
 * @param param 問いの view
 * @returns 開くタブ
 */
export function staffViewOf(param: string | null): StaffView {
  return staffViews.find((v) => v === param) ?? "list";
}

export interface StaffListProps {
  /** 読んだ社員 */
  loaded: Loaded<StaffOverview[]>;
  /** 開くタブ */
  view: StaffView;
  /** 組織図を読み直す数。社員を足した時と直した時に進む */
  changed: number;
  /** 画面の中を移る */
  navigate: Navigate;
  /** 社員を足した後に呼ぶ */
  onAdded: (id: StaffId) => void;
}

/**
 * 社員の一覧と組織図のタブ。一覧はカードを押すとその社員の画面に移る
 * @param props 読んだ社員、開くタブ、移り方、足した後に呼ぶ
 * @returns 一覧の画面
 */
export function StaffList({ loaded, view, changed, navigate, onAdded }: StaffListProps) {
  if (loaded.state === "failed") return <FailedAlert title="社員を読めませんでした" failure={loaded} />;
  const people = loaded.state === "ok" ? loaded.data : [];
  return (
    <div className="ko-page-tabs">
      <div className="ko-page-tabs__actions">
        <StaffAdd people={people} onAdded={onAdded} />
      </div>
      <Tabs
        label="社員の画面"
        value={view}
        onValueChange={(v) => navigate(v === "org" ? "/staff?view=org" : "/staff", { replace: true })}
        items={[
          { value: "list", label: `一覧 (${String(people.length)})`, content: <StaffCards loaded={loaded} /> },
          { value: "org", label: "組織図", content: <OrgChart key={changed} /> },
        ]}
      />
    </div>
  );
}

/**
 * 社員のカードを並べる。カードには状態、モデル、今のタスクを出す
 * @param props 読んだ社員
 * @param props.loaded 読んだ社員
 * @returns カードの並び
 */
function StaffCards({ loaded }: { loaded: Loaded<StaffOverview[]> }) {
  // 読めなかった時は StaffList が先に返すので、ここには来ない
  if (loaded.state !== "ok") return <p role="status">社員を読んでいます</p>;
  if (loaded.data.length === 0) return <p>データがありません</p>;
  return (
    <ul className="ko-cards" aria-label="社員">
      {loaded.data.map((s) => (
        <li key={s.id}>
          <Card
            as="div"
            title={s.role}
            href={`/staff/${s.id}`}
            badge={<StaffStatus state={s.state} />}
            meta={[
              { label: "モデル", value: labelOf(MODELS, s.model) },
              { label: "今のタスク", value: s.nodeTitle ?? "無い" },
            ]}
          />
        </li>
      ))}
    </ul>
  );
}
