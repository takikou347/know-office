// 決めていない承認を画面の全体で 1 度だけ読み、切り替えのホームの件数の印とホームの「承認を待つ物」に配る。決めた画面が読み直しを頼むと、印もその場で減る (画面の全体の 1 章の端末)
import type { Approval } from "@know-office/core";
import { createContext, type ReactNode, use, useState } from "react";
import { usePendingApprovals } from "../pages/approvals/pending.ts";
import { useLiveTick } from "./live.tsx";
import type { Loaded } from "./load.tsx";

/** 決めていない承認と、読み直しを頼む口 */
export interface Waiting {
  /** 決めていない承認。古い順に 100 件まで */
  pending: Loaded<Approval[]>;
  /** 承認を決めた後に呼び、読み直す */
  refresh: () => void;
}

const WaitingContext = createContext<Waiting>({ pending: { state: "loading" }, refresh: () => {} });

export interface WaitingProviderProps {
  /** 今の道。変わったら読み直し、ほかの画面で決めた後の件数に合わせる */
  pathname: string;
  /** 中身 */
  children: ReactNode;
}

/**
 * 決めていない承認を読んで配る。言葉の配信のほかの配信が届いた時、道が変わった時、決めた画面が頼んだ時に読み直す
 * @param props 今の道と中身
 * @returns 中身を包んだ物
 */
export function WaitingProvider({ pathname, children }: WaitingProviderProps) {
  // ホームが前から読み直していた配信と同じ物で読み直す。承認を求めた事は通知の配信で届く
  const live = useLiveTick((e) => e.type !== "message");
  const [refreshed, setRefreshed] = useState(0);
  // 道が変わった描き直しの中で数を進める。effect で進めると 1 度余分に描く (React の「描く間に状態を合わせる」形)
  const [seen, setSeen] = useState({ pathname, moved: 0 });
  if (seen.pathname !== pathname) setSeen({ pathname, moved: seen.moved + 1 });
  const pending = usePendingApprovals(live + seen.moved + refreshed);
  return <WaitingContext value={{ pending, refresh: () => setRefreshed((n) => n + 1) }}>{children}</WaitingContext>;
}

/**
 * 決めていない承認と、読み直しを頼む口を受け取る
 * @returns 決めていない承認と読み直す口
 */
export function useWaiting(): Waiting {
  return use(WaitingContext);
}

/**
 * 切り替えの印に出す、承認を待つ件数。読めない時は 0 にして印を出さない。読めなかった事はホームの「承認を待つ物」が FailedAlert で出す
 * @returns 件数
 */
export function useWaitingCount(): number {
  const { pending } = useWaiting();
  return pending.state === "ok" ? pending.data.length : 0;
}
