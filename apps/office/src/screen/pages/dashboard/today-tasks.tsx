// ホームの今日のタスク。多い日は頭の 8 件だけを出し、残りは押した時に出す。ホームが長くなりすぎず、承認を待つ物と並べて読める
import { Button, List, Stack } from "knowidea-ui";
import { type ComponentProps, useState } from "react";

/** 初めに出す今日のタスクの数 */
export const TODAY_SHOWN = 8;

type ListItem = ComponentProps<typeof List>["items"][number];

export interface TodayTasksProps<T> {
  /** 今日のタスク */
  tasks: readonly T[];
  /** タスクを一覧の 1 行にする */
  toItem: (task: T) => ListItem;
}

/**
 * 今日のタスクの一覧。TODAY_SHOWN 件を超える分は「ほか N 件も出す」で開く
 * @param props タスクと、1 行にする関数
 * @returns 一覧
 */
export function TodayTasks<T>({ tasks, toItem }: TodayTasksProps<T>) {
  const [all, setAll] = useState(false);
  const shown = all ? tasks : tasks.slice(0, TODAY_SHOWN);
  const rest = tasks.length - shown.length;
  return (
    <Stack gap={2}>
      <List label="今日のタスク" items={shown.map(toItem)} emptyText="今日のタスクはありません" />
      {rest > 0 ? (
        <div>
          <Button variant="secondary" onClick={() => setAll(true)}>
            ほか {rest} 件も出す
          </Button>
        </div>
      ) : null}
      {/* 押したボタンが消えるので、出した事を読み上げで伝える */}
      <p role="status" className="ki-sr-only">
        {all && tasks.length > TODAY_SHOWN ? `今日のタスクを ${String(tasks.length)} 件すべて出しました` : ""}
      </p>
    </Stack>
  );
}
