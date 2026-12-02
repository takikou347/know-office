import type { Extension, Health } from "@know-office/core";
import { AppBar, AppShell } from "knowidea-ui";
import { pageCspNonce } from "./csp.ts";
import { withScreens } from "./extensions.ts";
import { type Navigate, Page, type ToggleExtension } from "./pages.tsx";
import { useRevealFocus } from "./parts/focus.ts";
import { LiveProvider } from "./parts/live.tsx";
import { OfficeNewsFeed } from "./pages/office/news.ts";
import { LiveNoticeBar, NoticeProvider } from "./parts/notices.tsx";
import { ThemeToggle } from "./parts/theme.tsx";
import { useSideCollapsed } from "./parts/side.ts";
import markUrl from "./brand/mark.svg";
import { useWaitingCount, WaitingProvider } from "./parts/waiting.tsx";
import { bottomCurrentOf, bottomItems, headingOf, morePath, screenOf, sideItemsWith, withCount } from "./routes.ts";

export interface AppProps {
  health?: Health;
  /** 今の道と問い。例 /staff/builder?tab=tasks */
  url?: string;
  /** 道を変える。無ければ何もしない (サーバーで描く時) */
  navigate?: Navigate;
  /** 入口が返した拡張。入れた拡張の画面を 8 の画面の後ろに並べる */
  extensions?: readonly Extension[];
  /** 拡張を入れるか切る。無ければ何もしない (サーバーで描く時) */
  toggleExtension?: ToggleExtension;
}

export function App({ health, url = "/", navigate = () => {}, extensions = [], toggleExtension = () => Promise.resolve() }: AppProps) {
  const { pathname, searchParams } = new URL(url, "http://localhost");
  useRevealFocus();
  return (
    <LiveProvider>
      <OfficeNewsFeed />
      <NoticeProvider>
        <WaitingProvider pathname={pathname}>
          <Shell pathname={pathname} searchParams={searchParams} health={health} navigate={navigate} extensions={extensions} toggleExtension={toggleExtension} />
        </WaitingProvider>
      </NoticeProvider>
    </LiveProvider>
  );
}

interface ShellProps {
  /** 今の道 */
  pathname: string;
  /** 今の問い */
  searchParams: URLSearchParams;
  /** 入口の様子 */
  health: Health | undefined;
  /** 道を変える */
  navigate: Navigate;
  /** 入口が返した拡張 */
  extensions: readonly Extension[];
  /** 拡張を入れるか切る */
  toggleExtension: ToggleExtension;
}

/**
 * 切り替えと題と中身の枠。承認を待つ件数を WaitingProvider から受けるので、その内側に置く
 * @param props 道と問い、入口の様子、移り方、拡張
 * @returns 枠
 */
function Shell({ pathname, searchParams, health, navigate, extensions, toggleExtension }: ShellProps) {
  const more = pathname === morePath;
  const shown = withScreens(extensions);
  const screen = screenOf(pathname, shown);
  const [sideCollapsed, setSideCollapsed] = useSideCollapsed();
  const waiting = useWaitingCount();
  return (
    <AppShell
      items={withCount(sideItemsWith(shown), "dashboard", waiting)}
      current={more ? undefined : screen.id}
      bottomItems={withCount(bottomItems, "dashboard", waiting)}
      bottomCurrent={bottomCurrentOf(pathname, shown)}
      brand={{ name: "know-office", href: "/", logo: <img src={markUrl} alt="" width={24} height={24} /> }}
      collapsible
      collapsed={sideCollapsed}
      onCollapsedChange={setSideCollapsed}
      cspNonce={pageCspNonce()}
      header={<AppBar title={headingOf(pathname, shown)} position="sticky" actions={<ThemeToggle />} />}
      // 通知は開いた後にも届くので、中身の下に出す。出ても中身の上の端と見出しは動かない
      footer={<LiveNoticeBar />}
    >
      <Page
        screen={more ? "more" : screen.id}
        pathname={pathname}
        query={searchParams}
        health={health}
        navigate={navigate}
        extensions={extensions}
        toggleExtension={toggleExtension}
      />
    </AppShell>
  );
}
