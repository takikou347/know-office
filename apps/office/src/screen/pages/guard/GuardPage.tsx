// ハーネスの画面。上から確かめて設定できるよう、今止まっている物と再開と手で止めるボタン、基準の設定、止めた記録と判定、効き目と蒸留した学びの順に置く。どれもゲートウェイから読む (自動停止の 3.6)
import { Stack } from "knowidea-ui";
import { useCallback, useState } from "react";
import { Part, Section, Toc } from "../../parts/section.tsx";
import { GuardEffectView, LessonList } from "./GuardLearning.tsx";
import { StopHistory, StoppedList } from "./GuardStops.tsx";
import { useStaffOptions } from "../../parts/staff-list.ts";
import { StopButton } from "./StopButton.tsx";
import { Thresholds } from "./Thresholds.tsx";

/** ハーネスの目次。基準の表が長く、止めた記録と学びが下に隠れるので、上から飛べるようにする */
const GUARD_TOC = [
  { id: "stops", label: "今止まっている物" },
  { id: "thresholds", label: "基準の設定" },
  { id: "history", label: "止めた記録" },
  { id: "lessons", label: "学び" },
] as const;

export function GuardPage() {
  // 止めた、再開した、判定を付けた後に、止めている物と記録を読み直す
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const people = useStaffOptions(tick);
  return (
    <Section>
      <Toc label="ハーネスの目次" items={GUARD_TOC} />
      <Part title="今止まっている物" id="stops">
        <StoppedList tick={tick} onChanged={reload} />
        <Stack direction="row" gap={2} wrap>
          {people.map((p) => (
            <StopButton key={p.value} scope="staff" target={p.value} label={`${p.label}を止める`} onStopped={reload} />
          ))}
          <StopButton scope="office" target="office" label="すべての社員を止める" onStopped={reload} />
        </Stack>
      </Part>
      <Part title="基準の設定" id="thresholds">
        <Thresholds />
      </Part>
      <Part title="止めた記録" id="history">
        <StopHistory tick={tick} onChanged={reload} />
      </Part>
      <Part title="学び" id="lessons">
        <GuardEffectView />
        <LessonList />
      </Part>
    </Section>
  );
}
