// 手元のデモに、今日までの 14 日分の勤怠と Claude API の費用を足す (pnpm local:demo)。demo.sql は日が決まっているので、記録とホームの今月の数が空にならないよう、流した日から数えて作る
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** 何日前から作るか。今日を含む */
const DAYS = 14;
/** 1 日の長さ (ミリ秒) */
const DAY_MS = 86_400_000;
/** 1 時間の長さ (ミリ秒) */
const HOUR_MS = 3_600_000;
/** 日本時間と協定世界時の差 (ミリ秒) */
const JST_OFFSET_MS = 9 * HOUR_MS;

/** 社員ごとの、勤怠の頭の時刻 (日本時間の時) と、1 日の費用の目安 (100 万分の 1 ドル) と、手を付けるタスク */
const STAFF = [
  { id: "president", index: 1, startHour: 9, costMicroUsd: 300_000, model: "claude-opus-5-5", nodeId: "019a7b00-0000-7000-8000-0000000000d4", title: "勤怠の訂正を出す" },
  { id: "builder", index: 2, startHour: 9, costMicroUsd: 1_200_000, model: "claude-sonnet-5-5", nodeId: "019a7b00-0000-7000-8000-0000000000f2", title: "勤怠の CSV を書き出す" },
  { id: "reviewer", index: 3, startHour: 10, costMicroUsd: 600_000, model: "claude-opus-5-5", nodeId: "019a7b00-0000-7000-8000-0000000000d9", title: "空の日の勤怠を 0 で出す" },
] as const;

/**
 * 日本時間の日 YYYY-MM-DD を返す
 * @param at 時刻
 * @returns 日
 */
function jstDay(at: number): string {
  return new Date(at + JST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * 日と社員と種類から、何度流しても同じになる ID を作る。UUID の形にそろえ、INSERT OR IGNORE で重ならないようにする
 * @param day 日 YYYY-MM-DD
 * @param staffIndex 社員の番号
 * @param kind 種類の番号 (0 から 999)
 * @returns ID
 */
function demoId(day: string, staffIndex: number, kind: number): string {
  return `019a7b00-0000-7000-8001-${day.replaceAll("-", "")}${String(staffIndex)}${String(kind).padStart(3, "0")}`;
}

/**
 * 日ごとに揺れる倍率。乱数を使わず、日付から決めるので流し直しても同じ値になる
 * @param day 日
 * @param staffIndex 社員の番号
 * @returns 0.5 から 1.5 の倍率
 */
function wobble(day: string, staffIndex: number): number {
  const n = Number(day.replaceAll("-", "")) * 31 + staffIndex * 17;
  return 0.5 + (n % 101) / 100;
}

/** 作った SQL。main の DB と、年ごとの記録の DB に分ける */
interface DemoSql {
  main: string[];
  records: Map<number, string[]>;
}

/**
 * 今日までの日ごとの勤怠、仕事、日の合計、費用の行を作る。今日は今の時刻までで切る
 * @param now 今の時刻
 * @returns SQL の文
 */
function buildSql(now: number): DemoSql {
  const out: DemoSql = { main: [], records: new Map() };
  const todayStart = Date.parse(`${jstDay(now)}T00:00:00+09:00`);
  for (let back = DAYS - 1; back >= 0; back -= 1) {
    const dayStart = todayStart - back * DAY_MS;
    const day = jstDay(dayStart);
    // 土日は休む。勤務の時刻の初期値 (平日 9 時から 17 時) に合わせる
    const weekday = new Date(dayStart + JST_OFFSET_MS).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    for (const s of STAFF) {
      const start = dayStart + s.startHour * HOUR_MS;
      const end = Math.min(start + 8 * HOUR_MS, now);
      if (end <= start) continue;
      const worked = end - start;
      out.main.push(
        `INSERT OR IGNORE INTO attendance (id, staff_id, day, kind, started_at, ended_at, reason, corrects, note, created_at) VALUES ('${demoId(day, s.index, 1)}', '${s.id}', '${day}', 'scheduled', ${String(start)}, ${String(end)}, 'schedule', NULL, NULL, ${String(end)});`,
        `INSERT OR IGNORE INTO work_entries (id, staff_id, day, node_id, scope, title, started_at, ended_at, active_ms, result, corrects) VALUES ('${demoId(day, s.index, 2)}', '${s.id}', '${day}', '${s.nodeId}', 'office', '${s.title}', ${String(start)}, ${String(end)}, ${String(Math.round(worked * 0.8))}, 'continued', NULL);`,
        `INSERT OR REPLACE INTO daily_totals (staff_id, day, clock_in, clock_out, worked_ms, extension_ms, call_ms, stopped_ms, waiting_ms, reasons) VALUES ('${s.id}', '${day}', ${String(start)}, ${String(end)}, ${String(worked)}, 0, 0, 0, 0, '[]');`,
      );
      const cost = Math.round(s.costMicroUsd * wobble(day, s.index) * (worked / (8 * HOUR_MS)));
      const year = Number(day.slice(0, 4));
      const rows = out.records.get(year) ?? [];
      rows.push(
        `INSERT OR IGNORE INTO usage (id, at, staff_id, node_id, scope, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_micro_usd, request_id, waited_ms, trace_id) VALUES ('${demoId(day, s.index, 3)}', ${String(end)}, '${s.id}', '${s.nodeId}', 'office', '${s.model}', ${String(Math.round(cost / 4))}, ${String(Math.round(cost / 20))}, ${String(Math.round(cost / 2))}, 0, ${String(cost)}, NULL, NULL, NULL);`,
      );
      out.records.set(year, rows);
    }
  }
  return out;
}

/**
 * SQL を手元の D1 に流す
 * @param binding D1 のバインディング名
 * @param file SQL のファイル
 * @param persist 手元の D1 の置き場
 */
function execute(binding: string, file: string, persist: string): void {
  execFileSync("wrangler", ["d1", "execute", binding, "--local", "--persist-to", persist, `--file=${file}`], { stdio: ["ignore", "ignore", "inherit"] });
}

const persist = process.env.KO_PERSIST_DIR ?? ".wrangler/state";
const dir = join(".wrangler", "demo");
mkdirSync(dir, { recursive: true });
const sql = buildSql(Date.now());
const mainFile = join(dir, "main.sql");
writeFileSync(mainFile, sql.main.join("\n"));
execute("DB", mainFile, persist);
for (const [year, rows] of sql.records) {
  const file = join(dir, `rec-${String(year)}.sql`);
  writeFileSync(file, rows.join("\n"));
  execute(`REC_${String(year)}`, file, persist);
}
process.stdout.write(`デモに ${String(DAYS)} 日分の勤怠と費用を足しました\n`);
