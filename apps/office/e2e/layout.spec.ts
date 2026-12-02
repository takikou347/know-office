// スマートフォンと iPad で読みやすくする形の確かめ。設定の目次、ホームの数の札と下の切り替えを 1 行に収める事、組織図の説明文を開いて読む事、一覧と 1 つの物の画面を分ける事、会話の入力を流れの下に置く事、サービスの進み具合、済んだ仕事を畳む事、タブとホーム画面のアイコン
import { z } from "zod";
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/test.ts";

/**
 * 狭い幅のプロジェクトかを返す
 * @param page 開くページ
 * @returns 幅が 600 より狭ければ true
 */
const narrow = (page: { viewportSize: () => { width: number } | null }) => (page.viewportSize()?.width ?? 0) < 600;

/**
 * 画面の上の目次のリンクを順に押し、どれも飛び先の見出しまで送られる事を確かめる
 * @param page 開くページ
 * @param path 画面の道
 * @param label 目次の名
 * @param count 目次のリンクの数
 */
async function walkToc(page: Page, path: string, label: string, count: number) {
  await page.goto(path);
  const links = page.getByRole("navigation", { name: label }).getByRole("link");
  await expect(links).toHaveCount(count);
  for (const link of await links.all()) {
    const id = (await link.getAttribute("href"))?.slice(1) ?? "";
    const target = page.locator(`[id="${id}"]`);
    await expect(target).toHaveCount(1);
    // 部分は開いた後に読み終えて長さが変わるので、読み終える前に押して送った先がずれた時は押し直す
    await expect(async () => {
      await link.click();
      await expect(target).toBeInViewport({ timeout: 1000 });
    }).toPass();
  }
}

test.describe("画面の一覧", () => {
  test("設定を目次で送る", async ({ page }) => {
    await walkToc(page, "/settings", "設定の目次", 6);
  });

  test("ハーネスを目次で送る", async ({ page }) => {
    await walkToc(page, "/guard", "ハーネスの目次", 4);
  });
});

test.describe("端末", () => {
  test("タブとホーム画面にアイコンを出す", async ({ page, request }) => {
    await page.goto("/");
    // タブ、iPhone のホーム画面、Android のホーム画面のアイコンを、どれも画像として返す
    for (const [selector, type] of [
      ['link[rel="icon"][href$=".ico"]', "image/"],
      ['link[rel="icon"][type="image/svg+xml"]', "image/svg+xml"],
      ['link[rel="apple-touch-icon"]', "image/png"],
      ['link[rel="manifest"]', ""],
    ] as const) {
      const href = await page.locator(selector).getAttribute("href");
      expect(href, selector).not.toBeNull();
      const res = await request.get(href ?? "");
      expect(res.status(), selector).toBe(200);
      expect(res.headers()["content-type"] ?? "", selector).toContain(type);
    }
    // 名前の SVG は色を style に書かず、どの CSP でも黒くならない
    const svg = await (await request.get("/favicon.svg")).text();
    expect(svg).not.toContain("<style");
    const manifest = z.object({ icons: z.array(z.object({ src: z.string() })) }).parse(await (await request.get("/manifest.webmanifest")).json());
    for (const icon of manifest.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  });

  test("スマートフォンで 1 行に収める", async ({ page }) => {
    test.skip(!narrow(page), "スマートフォンの幅だけ");
    await page.goto("/");
    // ホームの 3 つの数の札は同じ行に並ぶ
    const tops = await Promise.all(
      ["承認を待つ物", "今日のタスク", "今月の費用"].map(async (name) => (await page.getByRole("group", { name, exact: true }).boundingBox())?.y),
    );
    expect(new Set(tops).size).toBe(1);
    // 下の切り替えの名は折れずに 1 行で出る
    const bottom = page.getByRole("navigation", { name: "画面の切り替え" }).last();
    await expect(bottom.getByRole("link", { name: "サービス" })).toBeVisible();
    const lineHeights = await bottom.getByRole("link").evaluateAll((links) =>
      links.map((a) => {
        const label = [...a.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        if (!label) return 1;
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      }),
    );
    expect(lineHeights.every((n) => n === 1)).toBe(true);
  });
});

test("組織図の説明文は開いた時だけ出し、開くと直せる", async ({ page }) => {
  await page.goto("/staff?view=org");
  const org = page.getByRole("list", { name: "組織図" });
  const button = org.getByRole("button", { name: "社長の説明文を直す" });
  await expect(button).toBeHidden();
  await org.getByText(/^役目の説明文/).first().click();
  await expect(button).toBeVisible();
});

test.describe("画面の一覧", () => {
  test("一覧と 1 つの物の画面を分けて開く", async ({ page }) => {
    const main = page.getByRole("main");
    const crumbs = page.getByRole("navigation", { name: "現在地" });
    // 社員: 一覧と組織図はタブで分け、社員を押すとその社員だけの画面になる
    await page.goto("/staff");
    const people = main.getByRole("list", { name: "社員" });
    await expect(people.getByRole("link", { name: "開発担当" })).toBeVisible();
    await expect(main.getByRole("list", { name: "組織図" })).toBeHidden();
    await page.getByRole("tab", { name: "組織図" }).click();
    await expect(page).toHaveURL(/\/staff\?view=org$/);
    await expect(main.getByRole("list", { name: "組織図" })).toBeVisible();
    await page.getByRole("tab", { name: /一覧/ }).click();
    await people.getByRole("link", { name: "開発担当" }).click();
    await expect(page).toHaveURL(/\/staff\/builder$/);
    await expect(main.getByRole("heading", { level: 2, name: "開発担当" })).toBeVisible();
    await expect(people).toBeHidden();
    await crumbs.getByRole("link", { name: "社員の一覧" }).click();
    await expect(people).toBeVisible();
    // アイデアとサービス: カードを押すとそのサービスだけの画面になる
    await page.goto("/services");
    const services = main.getByRole("list", { name: "アイデアとサービス" });
    await services.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/services\/[0-9a-f-]{36}$/);
    await expect(services).toBeHidden();
    await crumbs.getByRole("link", { name: "アイデアとサービスの一覧" }).click();
    await expect(services).toBeVisible();
  });

  test("会話の入力を流れの下に置く", async ({ page }) => {
    await page.goto("/staff/builder");
    const log = page.getByRole("log", { name: "開発担当との会話" });
    const input = page.getByRole("textbox", { name: "開発担当への言葉" });
    const send = page.getByRole("button", { name: "送る" });
    const scope = page.getByRole("combobox", { name: "頼みを入れる所" });
    for (const el of [log, input, send, scope]) await expect(el).toBeVisible();
    const [logBox, inputBox, sendBox, scopeBox] = await Promise.all([log, input, send, scope].map(async (el) => el.boundingBox()));
    // 流れ、言葉の欄、頼みを入れる所と送るの順に上から並び、頼みを入れる所と送るは同じ行に並ぶ
    expect(inputBox?.y ?? 0).toBeGreaterThan((logBox?.y ?? 0) + (logBox?.height ?? 0) - 1);
    expect(sendBox?.y ?? 0).toBeGreaterThan((inputBox?.y ?? 0) + (inputBox?.height ?? 0) - 1);
    expect(Math.abs((sendBox?.y ?? 0) + (sendBox?.height ?? 0) / 2 - ((scopeBox?.y ?? 0) + (scopeBox?.height ?? 0) / 2))).toBeLessThan(4);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("サービスの進み具合と次にすることを出す", async ({ page }) => {
    await page.goto("/services/00000000-0000-7000-8000-000000000101");
    const main = page.getByRole("main");
    // 5 つの段階を並べ、今の段階に印を付け、その説明を添える
    const track = main.getByRole("list", { name: "進み具合" });
    await expect(track.getByRole("listitem")).toHaveCount(5);
    const now = track.locator('[aria-current="step"]');
    await expect(now).toHaveCount(1);
    const stage = (await now.locator(".ko-stage__name").innerText()).trim();
    await expect(main.getByText(`今は「${stage}」`)).toBeVisible();
    // 次の段階を選ぶと、進めると何が起きるかを送る前に出す
    await expect(main.getByRole("heading", { level: 3, name: "次にすること" })).toBeVisible();
    await expect(main.getByRole("combobox", { name: "次の段階" })).toBeVisible();
    await expect(main.locator(".ko-stage__result")).not.toBeEmpty();
  });

  test("済んだ仕事を畳んで下に置く", async ({ page }) => {
    await page.goto("/staff/builder?tab=tasks");
    const main = page.getByRole("main");
    await expect(main.getByRole("list", { name: "開発担当の仕事" })).toBeVisible();
    await expect(main.getByRole("list", { name: "開発担当の仕事" }).getByText("勤怠の表の画面を作る")).toHaveCount(0);
    await main.getByText(/^済んだ仕事と取りやめた仕事/).click();
    await expect(main.getByRole("list", { name: "開発担当の済んだ仕事" }).getByRole("link", { name: /勤怠の表の画面を作る/ })).toBeVisible();
  });
});
