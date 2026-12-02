// アイデアとサービスの画面の、段階を移すボタンと出来事の名前、お金の書き方、値が無い時の文。段階と種類の名前はマスタデータ
import type { ServiceStage } from "@know-office/core";

/** 段階を移すボタンの文 */
export const MOVE_LABEL: Record<ServiceStage, string> = {
  idea: "アイデアに戻す",
  study: "検討に進める",
  prototype: "作ると決める",
  service: "サービスにする",
  operation: "運用に入る",
  dropped: "見送る",
  closed: "閉じる",
};

/** 出来事の種類の名前 */
export const EVENT_LABEL: Record<string, string> = { stage: "段階", deploy: "デプロイ", rollback: "前のバージョンに戻した", release: "公開", uses: "使う版" };

/**
 * 100 万分の 1 ドルを、セントまでのドルの文にする
 * @param micro 100 万分の 1 ドル
 * @returns 「1.23 ドル」
 */
export const dollars = (micro: number): string => `${(micro / 1_000_000).toFixed(2)} ドル`;

/** 値が無い項目に出す文 */
export const UNSET = "未設定";

/** 選び肢の「その他」の値。選ぶと理由を書く欄が出る */
export const OTHER_REASON = "__other__";

/** 段階ごとの、今どういう段階かの説明。進み具合の下に出す */
export const STAGE_GUIDE: Record<ServiceStage, string> = {
  idea: "思いついた案です。まだ何も作っていません。",
  study: "社長が案を調べ、作るかどうかの材料を出している段階です。",
  prototype: "設計書を書き、選んだリポジトリで試作を作っている段階です。最初の設計書はあなたの承認を待ちます。",
  service: "本番に出せる段階です。様子のタブから本番にデプロイできます。",
  operation: "本番で運用している段階です。数値は様子のタブで見られます。",
  dropped: "見送った案です。理由と元の案は記録に残っています。",
  closed: "閉じたサービスです。記録は残っています。",
};

/** 次の段階に進めると何が起きるか。次の段階を選んだ時に、送るボタンの上に出す。アイデアへは戻せないので無い */
export const MOVE_RESULT: Record<Exclude<ServiceStage, "idea">, string> = {
  study: "社長に、案を調べるタスクが足されます。",
  prototype: "選んだリポジトリをこのサービスにつなぎ、開発担当に設計書を書くタスクが足されます。最初の設計書は、あなたが承認するまで main に入りません。",
  service: "本番にデプロイする条件 (チェックとレビュー担当の承認) がそろっているかを確かめてから進めます。足りなければ、足りない条件を出します。",
  operation: "運用の段階に移します。",
  dropped: "案は見送った理由と一緒に残り、いつでも読めます。",
  closed: "このサービスを閉じます。記録は残ります。",
};
