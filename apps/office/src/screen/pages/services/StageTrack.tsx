// サービスの進み具合。アイデアから運用までの 5 つの段階を左から並べ、済んだ段階、今の段階、この先の段階を見分けて出し、今の段階の説明を添える (サービスと拡張の 3.1)
import type { ServiceStage } from "@know-office/core";
import { labelOf } from "@know-office/core/master/master";
import { SERVICE_STAGES } from "@know-office/core/master/service-stages";
import { Badge, Icon } from "knowidea-ui";
import { STAGE_GUIDE } from "./labels.ts";

/** 流れの順に並べる段階。見送りと閉じたは流れの外なので、印で出す */
const FLOW: readonly ServiceStage[] = ["idea", "study", "prototype", "service", "operation"];

/** 流れの外に出た時の印。見送りは注意の色、閉じたは落ち着いた色 */
const ENDED: Partial<Record<ServiceStage, { tone: "warn" | "neutral"; text: string }>> = {
  dropped: { tone: "warn", text: "見送った案" },
  closed: { tone: "neutral", text: "閉じたサービス" },
};

/**
 * 流れの 1 つの段階の様子を決める
 * @param ended 見送ったか閉じたか
 * @param index その段階の順
 * @param at 今の段階の順
 * @returns 外れた (off)、済んだ (done)、今 (now)、この先 (next)
 */
function stepState(ended: boolean, index: number, at: number): "off" | "done" | "now" | "next" {
  if (ended) return "off";
  if (index === at) return "now";
  return index < at ? "done" : "next";
}

export interface StageTrackProps {
  /** 今の段階 */
  stage: ServiceStage;
}

/**
 * 段階の流れの中で、どこまで進んだかと今の段階の説明を出す
 * @param props 今の段階
 * @returns 進み具合
 */
export function StageTrack({ stage }: StageTrackProps) {
  const at = FLOW.indexOf(stage);
  // 見送った、閉じた時は流れの外に出たので、どの段階も今にしない
  const ended = at === -1;
  const mark = ENDED[stage];
  return (
    <div className="ko-stage">
      {mark ? (
        <p className="ko-stage__ended">
          <Badge tone={mark.tone}>{mark.text}</Badge>
        </p>
      ) : null}
      <ol className="ko-stage__track" aria-label="進み具合" data-ended={ended ? "" : undefined}>
        {FLOW.map((s, i) => {
          const state = stepState(ended, i, at);
          return (
            <li key={s} className="ko-stage__step" data-state={state} aria-current={state === "now" ? "step" : undefined}>
              <span className="ko-stage__dot" aria-hidden="true">
                {state === "done" ? <Icon name="check" size={14} /> : String(i + 1)}
              </span>
              <span className="ko-stage__name">
                {labelOf(SERVICE_STAGES, s)}
                {state === "done" ? <span className="ki-sr-only"> (済み)</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="ko-stage__guide">
        <strong>今は「{labelOf(SERVICE_STAGES, stage)}」</strong> {STAGE_GUIDE[stage]}
      </p>
    </div>
  );
}
