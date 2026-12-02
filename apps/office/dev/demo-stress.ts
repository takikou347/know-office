// 手元のデモに、データが多い時と文字が長い時の表示を確かめる行を足す (pnpm local:stress)。タスク 40 件、会話 30 件、サービス 12 件、承認 6 件、通知 3 件を、長い題と区切りの無い長い文字を混ぜて入れる。何度流しても同じ行になる
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** 1 分の長さ (ミリ秒) */
const MINUTE_MS = 60_000;
/** 区切りの無い長い文字。URL やハッシュのように折り返す所の無い物 */
const UNBROKEN = `https://example.com/know-office/${"a1b2c3d4e5".repeat(12)}`;
/** 長い日本語の題 */
const LONG_TITLE = "勤怠の月の締めで、社員ごとの延長と呼び出しと止めた時間を分け、CSV とホームの数とグラフに同じ値で出し、前の月と比べる";
/** タスクの状態を順に回す */
const STATUSES = ["todo", "doing", "review", "waiting_owner", "done", "stopped"] as const;
/** タスクを渡す社員を順に回す */
const ASSIGNEES = ["builder", "reviewer", "president"] as const;
/** サービスの段階を順に回す */
const STAGES = ["idea", "study", "prototype", "service", "operation", "dropped", "closed"] as const;

/**
 * 番号から、何度流しても同じになる ID を作る
 * @param kind 種類の番号 (1 から 9)
 * @param n 番号
 * @returns ID
 */
function stressId(kind: number, n: number): string {
  return `019a7b00-0000-7000-8002-${String(kind)}${String(n).padStart(11, "0")}`;
}

/**
 * SQL の文字に入れる値。単引用符を二重にする
 * @param text 文字
 * @returns 単引用符で包んだ文字
 */
function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

/**
 * n 番目の題。3 件に 1 件は長い題、5 件に 1 件は区切りの無い長い文字を混ぜる
 * @param head 題の頭
 * @param n 番号
 * @returns 題
 */
function titleOf(head: string, n: number): string {
  if (n % 5 === 0) return `${head} ${String(n)} ${UNBROKEN}`;
  if (n % 3 === 0) return `${head} ${String(n)}: ${LONG_TITLE}`;
  return `${head} ${String(n)}`;
}

/**
 * main の DB と今年の記録の DB に入れる文を作る
 * @param now 今の時刻
 * @returns main と記録の SQL
 */
function buildSql(now: number): { main: string[]; records: string[] } {
  const main: string[] = [];
  const records: string[] = [];
  for (let n = 1; n <= 40; n += 1) {
    const at = now - n * 7 * MINUTE_MS;
    main.push(
      `INSERT OR IGNORE INTO nodes (id, kind, parent_id, scope, title, body, task_kind, assignee, status, priority, created_by, created_at, updated_at) VALUES (${quote(stressId(1, n))}, 'task', NULL, 'office', ${quote(titleOf("確かめのタスク", n))}, NULL, 'build', '${ASSIGNEES[n % 3] ?? "builder"}', '${STATUSES[n % STATUSES.length] ?? "todo"}', ${String(100 + n)}, 'president', ${String(at)}, ${String(at)});`,
    );
  }
  for (let n = 1; n <= 30; n += 1) {
    const at = now - (31 - n) * 3 * MINUTE_MS;
    const owner = n % 2 === 1;
    const body = n % 4 === 0 ? `${LONG_TITLE}。${LONG_TITLE}。\n\n1. 調べる\n2. 直す\n3. 確かめる\n\n${UNBROKEN}` : titleOf(owner ? "頼み" : "返事", n);
    records.push(
      `INSERT OR IGNORE INTO messages (id, at, staff_id, node_id, sender, body, body_key, trace_id) VALUES (${quote(stressId(2, n))}, ${String(at)}, 'builder', NULL, '${owner ? "owner" : "staff"}', ${quote(body)}, NULL, NULL);`,
    );
  }
  for (let n = 1; n <= 12; n += 1) {
    const stage = STAGES[n % STAGES.length] ?? "idea";
    const name = n % 4 === 0 ? `とても長い名前のサービス ${String(n)} ${LONG_TITLE}` : `確かめのサービス ${String(n)}`;
    const repo = n % 3 === 0 ? `takikou347/very-long-repository-name-for-checking-the-layout-${String(n)}` : null;
    main.push(
      `INSERT OR IGNORE INTO services (id, name, kind, stage, idea_id, repo, staff_id, aim, users, cost_estimate, revenue_estimate, study_key, dropped_reason, created_at) VALUES (${quote(stressId(3, n))}, ${quote(name)}, '${n % 2 === 0 ? "library" : "web_app"}', '${stage}', NULL, ${repo === null ? "NULL" : quote(repo)}, ${repo === null ? "NULL" : "'builder'"}, ${quote(n % 4 === 0 ? LONG_TITLE : "確かめの案")}, NULL, NULL, NULL, NULL, ${stage === "dropped" ? quote("費用に見合わない") : "NULL"}, ${String(now - n * MINUTE_MS)});`,
    );
  }
  for (let n = 1; n <= 6; n += 1) {
    main.push(
      `INSERT OR IGNORE INTO approvals (id, kind, target, payload, status, requested_by, requested_at) VALUES (${quote(stressId(4, n))}, 'external_integration', ${quote(titleOf("外部のサービス", n))}, '{}', 'pending', 'builder', ${String(now - n * MINUTE_MS)});`,
    );
  }
  for (let n = 1; n <= 3; n += 1) {
    main.push(
      `INSERT OR IGNORE INTO notices (id, at, level, kind, title, body, scope) VALUES (${quote(stressId(5, n))}, ${String(now - n * MINUTE_MS)}, 'info', 'demo', ${quote(titleOf("確かめの通知", n * 5))}, ${quote(LONG_TITLE)}, 'office');`,
    );
  }
  return { main, records };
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
const now = Date.now();
const sql = buildSql(now);
const mainFile = join(dir, "stress-main.sql");
writeFileSync(mainFile, sql.main.join("\n"));
execute("DB", mainFile, persist);
const recordsFile = join(dir, "stress-rec.sql");
writeFileSync(recordsFile, sql.records.join("\n"));
execute(`REC_${new Date(now).getUTCFullYear().toString()}`, recordsFile, persist);
process.stdout.write("デモに、多いデータと長い文字の行を足しました\n");
