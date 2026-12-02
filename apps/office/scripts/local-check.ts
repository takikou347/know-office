// 手元で起こした画面 (pnpm local:demo か pnpm local:stress) を、1 つの物の画面も含めてスマートフォン、iPad、パソコンの幅で全部開き、横のはみ出し、画面のエラー、ゲートウェイの 5xx を確かめて、画像を残す (pnpm local:check)
import { type Browser, type BrowserContextOptions, chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { screens } from "../src/screen/routes.ts";

/** 確かめる手元の入口 */
const BASE = process.env["KO_LOCAL_URL"] ?? "http://localhost:5173";
/** 画像の置き場。e2e と開発の D1 に触れない所 */
const OUT = join(import.meta.dirname, "..", ".wrangler", "local-check");
/** 開いた後、配信と遅れて読む画面 (3D など) が落ち着くまで待つ時間 (ミリ秒) */
const SETTLE_MS = 1500;
/** 中身の枠の高さに合わせて撮る時の、画像の高さの上限 (ピクセル) */
const MAX_SHOT_HEIGHT = 8000;

/** 切り替えに無い、1 つの物の画面と深い画面。デモのデータ (pnpm local:demo) にある物を開き、上の帯の題で読み終えを待つ */
const DEEP_PAGES = [
  { path: "/staff/builder", label: "社員", name: "staff-builder" },
  { path: "/staff/builder?tab=tasks", label: "社員", name: "staff-builder-tasks" },
  { path: "/staff/builder?tab=attendance", label: "社員", name: "staff-builder-attendance" },
  { path: "/staff?view=org", label: "社員", name: "staff-org" },
  { path: "/services/019a7b00-0000-7000-8000-0000000000f4", label: "アイデアとサービス", name: "services-sample-app" },
  { path: "/approvals", label: "承認", name: "approvals" },
] as const;

/** 確かめる端末。オーナーが読むスマートフォンと iPad と、パソコンの幅 */
const WIDTHS = [
  { name: "phone", use: devices["iPhone 14"] },
  { name: "ipad", use: devices["iPad (gen 7)"] },
  { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
] as const;

/** 1 つの画面の 1 つの幅で見つけた事 */
interface Finding {
  width: string;
  path: string;
  problem: string;
}

/**
 * 1 つの幅で全部の画面を開いて確かめ、画像を残す
 * @param browser 開いたブラウザ
 * @param width 端末の名前と設定
 * @param storageState ログインセッションのクッキー
 * @returns 見つけた事
 */
async function checkWidth(browser: Browser, width: (typeof WIDTHS)[number], storageState: BrowserContextOptions["storageState"]): Promise<Finding[]> {
  const found: Finding[] = [];
  // API のレート制限は送り元ごとに数える。3 つの幅で続けて開くと 1 つの送り元の上限に届くので、幅ごとに文書用の送り元 (RFC 5737) を名乗る
  const sourceIp = `192.0.2.${String(100 + WIDTHS.indexOf(width))}`;
  const context = await browser.newContext({ ...width.use, baseURL: BASE, timezoneId: "Asia/Tokyo", storageState, extraHTTPHeaders: { "CF-Connecting-IP": sourceIp } });
  const page = await context.newPage();
  let path = "/";
  page.on("pageerror", (e) => found.push({ width: width.name, path, problem: `画面のエラー: ${e.message}` }));
  page.on("console", (m) => {
    if (m.type() === "error") found.push({ width: width.name, path, problem: `console のエラー: ${m.text()}` });
  });
  page.on("response", (r) => {
    if (r.status() >= 500) found.push({ width: width.name, path, problem: `${String(r.status())}: ${new URL(r.url()).pathname}` });
  });
  mkdirSync(join(OUT, width.name), { recursive: true });
  const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
  const pages = [...screens.map((s) => ({ path: s.path, label: s.label, name: s.path === "/" ? "home" : s.path.slice(1) })), ...DEEP_PAGES];
  for (const target of pages) {
    path = target.path;
    // 配信の口が開いたままなので networkidle にはならない。題が出るのを待つ
    await page.goto(target.path);
    await page.getByRole("heading", { level: 1, name: target.label }).waitFor();
    await page.waitForTimeout(SETTLE_MS);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) found.push({ width: width.name, path, problem: `横に ${String(overflow)}px はみ出す` });
    // 中身は AppShell の中の枠で巻くので、全体を撮るには画面の高さを中身に合わせる
    const height = await page.evaluate(() => Math.max(...[...document.querySelectorAll("*")].map((e) => e.scrollHeight)));
    await page.setViewportSize({ width: viewport.width, height: Math.min(height, MAX_SHOT_HEIGHT) });
    await page.screenshot({ path: join(OUT, width.name, `${target.name}.png`), fullPage: true });
    await page.setViewportSize(viewport);
  }
  await context.close();
  return found;
}

/**
 * オーナーのログインセッションを 1 つ作る。作る前の画面は 401 を受けてから作り直すので、確かめの前に作っておき、その 401 をエラーに数えない。
 * セッションの開始は 1 分に 10 回までなので、全部の幅で同じクッキーを使う
 * @param browser 開いたブラウザ
 * @returns ログインセッションのクッキー
 */
async function signIn(browser: Browser): Promise<BrowserContextOptions["storageState"]> {
  const context = await browser.newContext({ baseURL: BASE });
  const res = await context.request.post("/api/v1/sessions", { headers: { "Content-Type": "application/json", Origin: new URL(BASE).origin } });
  if (!res.ok()) throw new Error(`ログインセッションを作れませんでした (${String(res.status())})`);
  const state = await context.storageState();
  await context.close();
  return state;
}

/** 確かめてよい入口のホスト。送り元を名乗り、ログインセッションを作るので、手元のほかへは送らない */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * 全部の幅を確かめて、見つけた事を出す
 * @returns 見つけた事の数
 */
async function main(): Promise<number> {
  const host = new URL(BASE).hostname;
  if (!LOCAL_HOSTS.has(host)) throw new Error(`${host} は手元の入口でないので確かめない。KO_LOCAL_URL は localhost か 127.0.0.1 を指す`);
  const executablePath = process.env["PW_CHROMIUM_PATH"];
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const found: Finding[] = [];
  try {
    const state = await signIn(browser);
    for (const width of WIDTHS) found.push(...(await checkWidth(browser, width, state)));
  } finally {
    await browser.close();
  }
  for (const f of found) process.stdout.write(`NG  ${f.width} ${f.path}  ${f.problem}\n`);
  process.stdout.write(`${String(screens.length + DEEP_PAGES.length)} 画面 x ${String(WIDTHS.length)} 幅を確かめ、${String(found.length)} 件見つけた。画像は ${OUT}\n`);
  return found.length;
}

try {
  process.exitCode = (await main()) === 0 ? 0 : 1;
} catch (e) {
  // 入口が起きていない時は ECONNREFUSED になる。そのほかの失敗は理由をそのまま出す
  const down = String(e).includes("ECONNREFUSED");
  process.stderr.write(down ? `${BASE} が起きていません。先に別の端末で pnpm local か pnpm local:demo を起こしてください\n` : `確かめられませんでした: ${String(e)}\n`);
  process.exitCode = 1;
}
