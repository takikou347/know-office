// スマートフォンと iPad で読みやすくする形の確かめ。設定の目次、ホームの数の札と下の切り替えを 1 行に収める事、組織図の説明文を開いて読む事
import { expect, test } from "./helpers/test.ts";

/**
 * 狭い幅のプロジェクトかを返す
 * @param page 開くページ
 * @returns 幅が 600 より狭ければ true
 */
const narrow = (page: { viewportSize: () => { width: number } | null }) => (page.viewportSize()?.width ?? 0) < 600;

test.describe("画面の一覧", () => {
  test("設定を目次で送る", async ({ page }) => {
    await page.goto("/settings");
    const toc = page.getByRole("navigation", { name: "設定の目次" });
    const links = toc.getByRole("link");
    await expect(links).toHaveCount(6);
    // 目次のどのリンクも飛び先の見出しを持ち、押すとそこまで送られる
    for (const link of await links.all()) {
      const id = (await link.getAttribute("href"))?.slice(1) ?? "";
      const target = page.locator(`[id="${id}"]`);
      await expect(target).toHaveCount(1);
      await link.click();
      await expect(target).toBeInViewport();
    }
  });
});

test.describe("端末", () => {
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
  await page.goto("/staff");
  const org = page.getByRole("list", { name: "組織図" });
  const button = org.getByRole("button", { name: "社長の説明文を直す" });
  await expect(button).toBeHidden();
  await org.getByText(/^役目の説明文/).first().click();
  await expect(button).toBeVisible();
});
