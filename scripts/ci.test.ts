// CI の Check が、依存とイメージの弱点のチェックを依存を変えた PR と週に 1 度の main で、動く入口への自動の攻撃のチェックを PR ごとに回す事を確かめる (セキュリティの「弱点のチェック」)
// node:test の describe と it は Promise を返すが、node:test が待つので void で示す
import { strict as assert } from "node:assert";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const check = readFileSync(join(root, ".github", "workflows", "check.yml"), "utf8");
const playwright = readFileSync(join(root, "apps", "office", "playwright.config.ts"), "utf8");

/**
 * check.yml の jobs の下を、ジョブの名前ごとの文に分ける
 * @param text check.yml の中身
 * @returns ジョブの名前から、そのジョブの文への対応
 */
function jobs(text: string): Map<string, string> {
  const body = text.slice(text.indexOf("\njobs:\n"));
  const out = new Map<string, string>();
  for (const part of body.split(/\n(?= {2}[\w-]+:\n)/).slice(1)) {
    const name = /^ {2}([\w-]+):/.exec(part)?.[1];
    if (name) out.set(name, part);
  }
  return out;
}

void describe("弱点のチェック", () => {
  void it("弱点のあるコンポーネント", () => {
    // 依存を変えた PR と、週に 1 度の main で回り、high 以上の弱点のある依存があれば落ちる
    assert.match(check, /^on:\n {2}pull_request:/m);
    assert.match(check, /^ {2}schedule:\n {4}- cron: "0 0 \* \* 1"$/m);
    const all = jobs(check);
    const steps = [...all.values()];
    const audit = steps.find((job) => /^ {6}- run: pnpm audit --audit-level high$/m.test(job));
    assert.ok(audit, "pnpm audit --audit-level high を走らせるジョブが無い");
    assert.match(audit, /^ {4}needs: changes\n {4}if: needs\.changes\.outputs\.deps == 'true'$/m);
    // 依存を変えたかは changes のジョブが決め、週に 1 度の時は必ず確かめる
    const changes = all.get("changes") ?? "";
    assert.match(changes, /^ {6}deps: \$\{\{ steps\.diff\.outputs\.deps \}\}$/m);
    assert.match(changes, /if \[ "\$EVENT" = "schedule" \]; then printf 'code=false\\ndeps=true\\n'/);
    const pattern = /deps=\$\(printf '%s\\n' "\$files" \| \{ grep -E '([^']+)'/.exec(changes)?.[1];
    assert.ok(pattern, "依存のファイルを選ぶ grep が無い");
    const deps = new RegExp(pattern);
    assert.deepEqual(
      ["pnpm-lock.yaml", "package.json", "apps/office/package.json", "packages/core/package.json", "apps/office/src/gate/app.ts", "README.md", "package.json.bak"].filter((f) => deps.test(f)),
      ["pnpm-lock.yaml", "package.json", "apps/office/package.json", "packages/core/package.json"],
    );
    // ワークスペースのイメージは、作った後に版を digest で固定した Trivy で見る。依存を変えた PR と週に 1 度の main でも回し、後から見つかった弱点に気づく
    const image = all.get("image") ?? "";
    assert.match(image, /^ {4}if: needs\.changes\.outputs\.code == 'true' \|\| needs\.changes\.outputs\.deps == 'true'$/m);
    assert.match(image, /docker build -f apps\/workspace\/Dockerfile -t know-office-workspace:test \.\n[\s\S]*-v "\$PWD\/apps\/workspace\/trivyignore\.yaml:\/trivyignore\.yaml:ro"\n\s+aquasec\/trivy:[\d.]+@sha256:[0-9a-f]{64}\n\s+image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --ignorefile \/trivyignore\.yaml\n\s+--exit-code 1 --no-progress know-office-workspace:test$/m);
    // 見ない弱点は 1 件ずつ、ファイルの道と期限を付ける。道の無い除外はイメージの全体で効いてしまう
    const ignore = readFileSync(join(root, "apps", "workspace", "trivyignore.yaml"), "utf8");
    const entries = ignore.split(/\n(?= {2}- id: )/).slice(1);
    assert.ok(entries.length > 0, "除外の一覧に項目が無い");
    for (const entry of entries) {
      assert.match(entry, /^ {2}- id: CVE-\d+-\d+\n {4}paths:\n( {6}- "[^"*]+"\n)+ {4}expired_at: \d{4}-\d{2}-\d{2}\n?$/, entry);
    }
    // 依存は packageManager と同じ pnpm で別の段に入れる。違うと pnpm が別の版を落として使い、lockfile と合わない
    const manager = /"packageManager": "(pnpm@[\d.]+)"/.exec(readFileSync(join(root, "package.json"), "utf8"))?.[1];
    assert.ok(manager, "package.json に packageManager が無い");
    const dockerfile = readFileSync(join(root, "apps", "workspace", "Dockerfile"), "utf8");
    const [depsStage = "", finalStage = ""] = dockerfile.split(/^FROM /m).slice(1);
    assert.match(depsStage, / AS deps\n/, "依存を入れる段が無い");
    assert.match(depsStage, new RegExp(`^RUN npm install -g ${manager.replaceAll(".", "\\.")}$`, "m"), `依存を入れる段の pnpm が ${manager} でない`);
    // 最後のイメージには、社員が使う pnpm を版を固定して入れ、npm と corepack は消す。中に古い tar と cross-spawn を持ち、弱点のチェックで落ちる
    assert.match(finalStage, /npm install -g pnpm@\d+\.\d+\.\d+ \\\n\s+&& rm -rf \/usr\/local\/lib\/node_modules\/npm \/usr\/local\/lib\/node_modules\/corepack /, "最後の段で npm と corepack を消していない");
    // 社員の通信は registry に届かないので、リポジトリの packageManager の版を落としに行かず、入れた pnpm のまま動かす。社員の子のプロセスは環境変数を置き換えるので、包みのスクリプトで渡す
    assert.match(finalStage, /&& rm \/usr\/local\/bin\/pnpm \\\n\s+&& printf '#!\/bin\/sh\\nexport npm_config_manage_package_manager_versions=false\\nexec \/usr\/local\/lib\/node_modules\/pnpm\/pnpm "\$@"\\n' > \/usr\/local\/bin\/pnpm \\\n\s+&& chmod 0755 \/usr\/local\/bin\/pnpm /, "pnpm が packageManager の版を落としに行く");
    assert.match(finalStage, /^COPY --from=deps \/opt\/workspace \.\/$/m, "依存を入れる段の node_modules を写していない");
    // pnpm audit で見ない弱点は、1 件ずつ訳と期限の行を前に置き、期限を過ぎたら落とす。期限が来たら直した版に上げるか、訳を見直す
    const workspace = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8");
    const ignored = [...workspace.matchAll(/^ {4}# (.+?) ?(\d{4}-\d{2}-\d{2}) まで\n {4}- (GHSA-[\w-]+)$/gm)];
    const listed = /^ {2}ignoreGhsas:\n((?: {4}.*\n?)*)/m.exec(workspace)?.[1] ?? "";
    assert.equal(ignored.length, [...listed.matchAll(/^ {4}- GHSA-/gm)].length, "訳と期限の行の無い ignoreGhsas がある");
    for (const [, , until, id] of ignored) assert.ok(new Date(`${until ?? ""}T23:59:59+09:00`).getTime() >= Date.now(), `${id ?? ""} の期限 ${until ?? ""} を過ぎた`);
    // 週に 1 度の確かめで、ほかのジョブは回さない
    assert.match(all.get("check") ?? "", /^ {4}if: github\.event_name != 'schedule'$/m);
    // 動く入口への自動の攻撃は、画面の通しのジョブで 1 度だけ流す
    assert.ok(steps.some((job) => /^ {6}- run: pnpm e2e$/m.test(job)), "pnpm e2e を走らせるジョブが無い");
    // 攻撃はセッションを作るので、D1 のマイグレーション (records) の後に流す
    assert.match(playwright, /\{ name: "attack", testMatch: \/attack\\\.spec\\\.ts\/, dependencies: \["records", \.\.\.screenProjects\.map\(\(p\) => p\.name\)\] \}/);
    assert.ok(existsSync(join(root, "apps", "office", "e2e", "attack.spec.ts")));
  });

  void it("画面の通しは代わりの物のポートを決め打ちせず、.dev.vars から読む", () => {
    // 作業ツリーごとにポートを変えて同時に流すので、決まった番号を書くとほかの作業ツリーの代わりの物に届く
    const dir = join(root, "apps", "office", "e2e");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".ts"));
    const fixed = files.filter((name) => /:(5174|5199)\b/.test(readFileSync(join(dir, name), "utf8")));
    assert.deepEqual(fixed, []);
  });
});
