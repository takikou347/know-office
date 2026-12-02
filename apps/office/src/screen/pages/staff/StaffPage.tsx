// 社員と仕事の画面。社員の一覧と組織図、1 人の画面 (会話とタスクと勤怠 (今日だけの指示を含む) と設定のタブ)、タスクの詳細とレビューを道で分けて出す (社員と勤怠の 3.4、社員と自動の 3.7)
import { jstDay, Order, StaffOverview, systemClock } from "@know-office/core";
import { Badge, Breadcrumbs, EmptyState, Link, Stack, Tabs } from "knowidea-ui";
import { useState } from "react";
import { z } from "zod";
import { labelOf } from "@know-office/core/master/master";
import { MODELS } from "@know-office/core/master/models";
import { useLiveTick } from "../../parts/live.tsx";
import { FailedAlert, useLoad } from "../../parts/load.tsx";
import type { Navigate } from "../../parts/navigate.ts";
import { Part } from "../../parts/section.tsx";
import { StaffStatus } from "../../parts/staff-status.tsx";
import { AttendanceTable } from "./AttendanceTable.tsx";
import { DayOrders } from "./DayOrders.tsx";
import { Talk } from "./Talk.tsx";
import { StaffList, staffViewOf } from "./StaffList.tsx";
import { StaffSettings } from "./StaffSettings.tsx";
import { TaskDetail, TaskPile } from "./TaskDetail.tsx";

const staffTabs = ["talk", "tasks", "attendance", "settings"] as const;
type StaffTab = (typeof staffTabs)[number];
const isStaffTab = (v: string | null): v is StaffTab => staffTabs.some((t) => t === v);

/**
 * 道の問いの tab から開くタブを決める。知らない値と無い時は会話
 * @param param 問いの tab
 * @returns 開くタブ
 */
export function staffTabOf(param: string | null): StaffTab {
  return isStaffTab(param) ? param : "talk";
}

export interface StaffDetailProps {
  /** 様子を出す社員 */
  s: StaffOverview;
  /** 開くタブ */
  tab: StaffTab;
  /** 勤怠のタブで開く日。無ければ今日 */
  day: string | null;
  /** タブを替えた時に道の問いを変える */
  navigate: Navigate;
  /** 上司に選べる在籍の社員 */
  people: StaffOverview[];
  /** 設定を直した後と削除した後に呼ぶ */
  onChanged: (deleted: boolean) => void;
}

/**
 * 社員 1 人の様子。今の状態とタスク、会話とタスクと勤怠と設定のタブ。今日だけの指示は勤怠のタブで、勤怠の表の上に置く
 * @param props 社員、開くタブ、勤怠の日、在籍の社員、直した後に呼ぶ
 * @returns 様子
 */
export function StaffDetail({ s, tab, day, navigate, people, onChanged }: StaffDetailProps) {
  const today = jstDay(systemClock.now());
  const [ordersTick, setOrdersTick] = useState(0);
  const orders = useLoad(z.array(Order), (a) => a.api.v1.staff[":staffId"].orders.$get({ param: { staffId: s.id }, query: { day: today } }), ordersTick);
  const attendance = (
    <Stack gap={4}>
      <Part title="今日だけの指示">
        <DayOrders staff={s} day={today} orders={orders} onChanged={() => setOrdersTick((t) => t + 1)} />
      </Part>
      <AttendanceTable staffId={s.id} role={s.role} day={day} />
    </Stack>
  );
  return (
    <Stack gap={4}>
      <Breadcrumbs items={[{ label: "社員の一覧", href: "/staff" }, { label: s.role }]} />
      <header className="ko-person">
        <Stack direction="row" gap={2} align="center" wrap>
          <h2>{s.role}</h2>
          <StaffStatus state={s.state} />
          <Badge>{labelOf(MODELS, s.model)}</Badge>
        </Stack>
        <p className="ko-person__now">{s.nodeTitle === null ? "今のタスクは無い" : `今のタスク: ${s.nodeTitle}`}</p>
      </header>
      <Tabs
        label={`${s.role}の様子`}
        value={tab}
        onValueChange={(v) => navigate(`/staff/${s.id}?tab=${v}`, { replace: true })}
        items={[
          { value: "talk", label: "会話", content: <Talk staff={s} /> },
          { value: "tasks", label: "タスク", content: <TaskPile staff={s} /> },
          { value: "attendance", label: "勤怠", content: attendance },
          // 版が変わったら直している中身を読み直した値で始め直す。会話の入力は版で作り直さない
          { value: "settings", label: "設定", content: <StaffSettings key={s.version} s={s} people={people} onChanged={onChanged} /> },
        ]}
      />
    </Stack>
  );
}

export interface StaffPageProps {
  /** 道。/staff は一覧、/staff/<社員> はその社員の画面、/staff/<社員>/tasks/<タスク> はタスクの画面 */
  pathname: string;
  /** 道の問い。view と tab と day を読む */
  query: URLSearchParams;
  /** 画面の中を移る */
  navigate: Navigate;
}

/**
 * 社員の画面。一覧、1 人の画面、タスクの画面を道で分け、どれも幅をいっぱいに使う
 * @param props 道と問い
 * @returns 画面
 */
export function StaffPage({ pathname, query, navigate }: StaffPageProps) {
  const [, , id = "", , taskId = ""] = pathname.split("/");
  const live = useLiveTick((e) => e.type === "staff");
  const [changed, setChanged] = useState(0);
  const loaded = useLoad(z.array(StaffOverview), (a) => a.api.v1.staff.$get({ query: {} }), live + changed);
  const reload = (deleted: boolean) => {
    setChanged((t) => t + 1);
    if (deleted) navigate("/staff");
  };
  if (id === "") {
    const added = (to: string) => {
      setChanged((t) => t + 1);
      navigate(`/staff/${to}?tab=settings`);
    };
    return <StaffList loaded={loaded} view={staffViewOf(query.get("view"))} changed={changed} navigate={navigate} onAdded={added} />;
  }
  if (loaded.state === "failed") return <FailedAlert title="社員を読めませんでした" failure={loaded} />;
  if (loaded.state === "loading") return <p role="status">社員を読んでいます</p>;
  const people = loaded.data;
  const selected = people.find((s) => s.id === id);
  if (selected === undefined) {
    return (
      <EmptyState title="社員が見つかりません" action={<Link href="/staff">社員の一覧へ</Link>}>
        辞めた社員か、道が違います
      </EmptyState>
    );
  }
  // タスク ID は UUID だけを受け、ほかは社員の画面を出す
  if (z.uuid().safeParse(taskId).success) {
    return (
      <Stack gap={4}>
        <Breadcrumbs items={[{ label: "社員の一覧", href: "/staff" }, { label: selected.role, href: `/staff/${selected.id}?tab=tasks` }, { label: "タスク" }]} />
        <TaskDetail key={taskId} staffId={selected.id} nodeId={taskId} />
      </Stack>
    );
  }
  return <StaffDetail key={selected.id} s={selected} tab={staffTabOf(query.get("tab"))} day={query.get("day")} navigate={navigate} people={people} onChanged={reload} />;
}
