import { describe, expect, it } from "vitest";
import { bottomCurrentOf, bottomItems, headingOf, moreScreens, screenOf, screens, sideItems, titleOf, withCount } from "../src/screen/routes.ts";

describe("画面の一覧", () => {
  it("8 つの画面を持ち、最初はダッシュボード", () => {
    expect(screens.map((s) => s.label)).toEqual([
      "ホーム",
      "社員",
      "目標",
      "オフィス",
      "アイデアとサービス",
      "ハーネス",
      "記録",
      "設定",
    ]);
    expect(screens[0]?.path).toBe("/");
  });

  it("左の切り替えには 8 つすべて、下には 5 つまで", () => {
    expect(sideItems).toHaveLength(8);
    expect(bottomItems.length).toBeLessThanOrEqual(5);
    expect(bottomItems.at(-1)?.label).toBe("その他");
  });

  it("下の切り替えはスマートフォンで折れない短い名を使い、左の切り替えは元の名のまま", () => {
    expect(bottomItems.map((i) => i.label)).toContain("サービス");
    expect(bottomItems.map((i) => i.label)).not.toContain("アイデアとサービス");
    expect(sideItems.map((i) => i.label)).toContain("アイデアとサービス");
  });

  it("ホームに承認を待つ件数の印を付け、0 になったら外す", () => {
    const counted = withCount(bottomItems, "dashboard", 3);
    expect(counted.find((i) => i.id === "dashboard")?.count).toBe(3);
    expect(counted.filter((i) => i.count !== undefined)).toHaveLength(1);
    expect(withCount(counted, "dashboard", 0).find((i) => i.id === "dashboard")).not.toHaveProperty("count");
  });

  it("どの画面も、下の切り替えかその他のどちらかから行ける", () => {
    const bottom = new Set(bottomItems.map((i) => i.href));
    const more = new Set(moreScreens.map((s) => s.path));
    for (const s of screens) expect(bottom.has(s.path) || more.has(s.path)).toBe(true);
  });

  it("道から画面を決め、知らない道はダッシュボードにする", () => {
    expect(screenOf("/records").label).toBe("記録");
    expect(screenOf("/staff/builder").label).toBe("社員");
    expect(screenOf("/nowhere").label).toBe("ホーム");
  });

  it("下の切り替えの印は、下に無い画面とその他で「その他」に付く", () => {
    expect(bottomCurrentOf("/guard")).toBe("guard");
    expect(bottomCurrentOf("/staff/builder")).toBe("staff");
    expect(bottomCurrentOf("/records")).toBe("more");
    expect(bottomCurrentOf("/more")).toBe("more");
  });

  it("ブラウザの題は画面の名前にする", () => {
    expect(titleOf("/records")).toBe("記録 - know-office");
    expect(titleOf("/more")).toBe("その他 - know-office");
  });

  it("承認を決める画面は、一覧も 1 件も題を「承認」にし、切り替えの印はダッシュボードのまま", () => {
    const id = "0190f4a8-0000-7000-8000-000000000001";
    for (const path of ["/approvals", `/approvals/${id}`]) {
      expect(headingOf(path)).toBe("承認");
      expect(titleOf(path)).toBe("承認 - know-office");
      expect(screenOf(path).id).toBe("dashboard");
    }
    expect(headingOf("/")).toBe("ホーム");
    expect(headingOf("/more")).toBe("その他");
    expect(headingOf("/approvalsx")).toBe("ホーム");
  });
});
