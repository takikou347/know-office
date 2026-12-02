// 切り替えのホームに出す、承認を待つ件数を読む。どの画面にいても、オーナーが決める物が来た事に気付けるようにする (画面の全体の 1 章の端末)
import { useState } from "react";
import { usePendingApprovals } from "../pages/approvals/pending.ts";
import { useLiveTick } from "./live.tsx";

/**
 * 承認を待つ件数。通知と仕事の配信が届いた時と、画面を移った時に読み直す。読めない時は 0 にして印を出さない
 * @param pathname 今の道。変わったら読み直し、ホームで決めた後の件数に合わせる
 * @returns 件数
 */
export function useWaitingCount(pathname: string): number {
  const live = useLiveTick((e) => e.type === "notice" || e.type === "node");
  // 道が変わった描き直しの中で数を進める。effect で進めると 1 度余分に描く (React の「描く間に状態を合わせる」形)
  const [seen, setSeen] = useState({ pathname, moved: 0 });
  if (seen.pathname !== pathname) setSeen({ pathname, moved: seen.moved + 1 });
  const pending = usePendingApprovals(live + seen.moved);
  return pending.state === "ok" ? pending.data.length : 0;
}
