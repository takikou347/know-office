// 開発の回し方の通しが共有する手伝い。サービスを試作に進めて設計書のリポジトリを選び、タスクの木から題でタスクを探す
import type { Page } from "@playwright/test";
import { z } from "zod";
import { expect } from "../../helpers/test.ts";
import { connectGitHub } from "./github.ts";
import { useOwnerPasskey } from "./passkey.ts";
import { freeRepoNames, seedMain } from "./seed.ts";
import { Held } from "./staff-work.ts";
import { addIdea, choose, chooseDocsRepo, move } from "./services.ts";

/** 代わりの GitHub がインストールで選ぶ、サービスのリポジトリ */
export const REPO = "example/know-office";

/**
 * 木の返事から、題が合うタスクの ID を探す
 * @param tree 木の返事
 * @param title 探す題
 * @returns タスク ID。無ければ null
 */
export function findTaskId(tree: unknown, title: string): string | null {
  const pending: unknown[] = [tree];
  const Item = z.object({ id: z.string().optional(), title: z.string().optional() }).loose();
  while (pending.length > 0) {
    const node = pending.pop();
    const list = z.array(z.unknown()).safeParse(node);
    if (list.success) {
      pending.push(...list.data);
      continue;
    }
    const item = Item.safeParse(node);
    if (!item.success) continue;
    if (item.data.title === title && item.data.id !== undefined) return item.data.id;
    pending.push(...Object.values(item.data));
  }
  return null;
}

/**
 * 設計書のリポジトリを選び、案を足して試作に進める。サービスのリポジトリは REPO
 * @param page 開いているページ
 * @param label 案の名前の頭
 * @returns 設計書のリポジトリ、案の名前、サービス ID
 */
export async function prototypeService(page: Page, label = "Issue の案"): Promise<{ docs: string; title: string; serviceId: string }> {
  await useOwnerPasskey(page);
  freeRepoNames();
  await page.goto("/services");
  await connectGitHub(page);
  const docs = await chooseDocsRepo(page);

  const title = `${label} ${crypto.randomUUID().slice(0, 8)}`;
  const serviceId = await addIdea(page, title);
  const main = page.getByRole("main");
  await move(page, "検討に進める", "調べる価値がある");
  await expect(main.getByRole("combobox", { name: "次の段階" })).toHaveText(/作ると決める/);
  await choose(page, "次の段階", "作ると決める");
  await choose(page, "リポジトリ", REPO);
  await move(page, "作ると決める", "作る");
  await expect(main.getByText(`リポジトリ: ${REPO}、担当: 開発担当`)).toBeVisible();
  return { docs, title, serviceId };
}

/**
 * setAsideTasks で外したタスクを、待ちのタスクとしてその社員に戻す
 * @param ids 外したタスクの ID を SQL の並びにした物
 * @param staffId 戻す先の社員。無ければ開発担当
 */
export function giveBackTasks(ids: string, staffId = "builder"): void {
  if (ids !== "") seedMain(`UPDATE nodes SET assignee = '${staffId}', status = 'todo' WHERE id IN (${ids})`);
}

/**
 * 社員が持つ (持っているかもしれない) タスクを、見送りにして離させる。作業中のタスクは画面から取り消せないので、待ちに戻し、担当をその社員にしてから取り消す。取り消しが前の担当の社員を離れさせる
 * @param page 画面を開いたページ
 * @param id タスク ID
 * @param staffId 持っているかもしれない社員の ID
 */
export async function releaseTask(page: Page, id: string, staffId: string): Promise<void> {
  seedMain(`UPDATE nodes SET status = 'todo', assignee = '${staffId}' WHERE id = '${id}'`);
  const { version } = z.object({ data: z.object({ version: z.number() }).loose() }).parse(await (await page.request.get(`/api/v1/nodes/${id}`)).json()).data;
  expect((await page.request.patch(`/api/v1/nodes/${id}`, { headers: { Origin: new URL(page.url()).origin }, data: { version, status: "dropped" } })).status()).toBe(200);
}

/**
 * 開発担当が持つ (持っているかもしれない) タスクを、見送りにして離させる
 * @param page 画面を開いたページ
 * @param id タスク ID
 */
export async function releaseBuilderTask(page: Page, id: string): Promise<void> {
  await releaseTask(page, id, "builder");
}

/**
 * レビュー担当が持つ (持っているかもしれない) 「レビュー: …」のタスクを見送りにし、レビュー担当が離れるまで待つ。消すと、持ったまま続きを呼んで落ち、後の通しの社員を塞ぐ
 * @param page 画面を開いたページ
 * @param id タスク ID
 */
export async function releaseReviewTask(page: Page, id: string): Promise<void> {
  await expect(() => releaseTask(page, id, "reviewer")).toPass({ timeout: 10_000 });
  await expect
    .poll(async () => Held.parse(await (await page.request.get("/api/v1/staff")).json()).data.find((x) => x.id === "reviewer")?.nodeId ?? null, { timeout: 30_000 })
    .not.toBe(id);
}

const Assigned = z.object({ data: z.array(z.object({ id: z.string(), status: z.string() }).loose()) });

/**
 * 社員に割り振られた、その状態のタスクを読む
 * @param page 画面を開いたページ
 * @param staffId 社員
 * @param status 状態
 * @returns 先頭の 100 件
 */
async function assigned(page: Page, staffId: string, status: string): Promise<{ id: string; status: string }[]> {
  return Assigned.parse(await (await page.request.get(`/api/v1/nodes?assignee=${staffId}&status=${status}&limit=100`)).json()).data;
}

/**
 * 社員のまだ済んでいないタスクをその社員から外す。持っているタスクは見送りにして離させる
 * @param page 画面を開いたページ
 * @param staffId 外す社員。無ければ開発担当
 * @returns 外したタスクの ID を SQL の並びにした物。戻す時は、待ちのタスクとしてその社員に戻す
 */
export async function setAsideTasks(page: Page, staffId = "builder"): Promise<string> {
  const aside = new Set<string>();
  const listed = () => [...aside].map((id) => `'${id}'`).join(", ");
  const held = async () => Held.parse(await (await page.request.get("/api/v1/staff")).json()).data.find((s) => s.id === staffId)?.nodeId ?? null;
  // 待ちに戻してから取り消すので、Issue を持つタスクでも重なって待つ兄弟を起こさない (起こすのは作業中かレビューの見送りだけ)
  const release = async (id: string) => {
    aside.add(id);
    await releaseTask(page, id, staffId);
  };
  try {
    // 外す間にも社員は待ちのタスクを取り、呼び出し中の社員は版を進めるので、持つ物も待つ物も無くなるまで読み直す
    await expect(async () => {
      const holding = await held();
      if (holding !== null) await release(holding);
      // 済んだタスクの多い社員 (社長) もいるので、作業中と待ちを分けて読む。上限の 100 件に当たったら取りこぼすので、外し切れないとして落とす
      const all = [...(await assigned(page, staffId, "doing")), ...(await assigned(page, staffId, "todo"))];
      expect(all.length).toBeLessThan(100);
      for (const n of all.filter((x) => x.status === "doing")) await release(n.id);
      const todo = all.filter((x) => x.status === "todo").map((x) => x.id);
      for (const id of todo) aside.add(id);
      if (todo.length > 0) seedMain(`UPDATE nodes SET assignee = NULL WHERE id IN (${todo.map((id) => `'${id}'`).join(", ")})`);
      expect(await held()).toBeNull();
    }).toPass({ timeout: 60_000 });
  } catch (error) {
    // 離れずに落ちても、外したタスクを後の通しに残さない
    giveBackTasks(listed(), staffId);
    throw error;
  }
  return listed();
}
