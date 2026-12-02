// 画面の区切りの共通の形。画面の幅の中に縦に並べる区画、見出しの付いた部分、長い画面の目次
import { Container, Stack } from "knowidea-ui";
import type { ReactNode } from "react";

export interface SectionProps {
  /** 中身 */
  children: ReactNode;
}

/** 画面の幅の中に、中身を縦に並べる */
export function Section({ children }: SectionProps) {
  return (
    <Container size="lg">
      <Stack gap={5} style={{ paddingBlock: "var(--space-5)" }}>
        {children}
      </Stack>
    </Container>
  );
}

export interface PartProps {
  /** 見出し */
  title: string;
  /** 画面の中の目次から飛ぶ先の id。無ければ付けない */
  id?: string;
  /** 中身 */
  children: ReactNode;
}

/** 見出しの付いた部分 */
export function Part({ title, id, children }: PartProps) {
  return (
    <Stack as="section" gap={3} {...(id ? { id } : {})}>
      <h2 className="ko-part__title">{title}</h2>
      {children}
    </Stack>
  );
}

/** 画面の中の目次の 1 項目 */
export interface TocItem {
  /** 飛ぶ先の id */
  id: string;
  /** 出す名 */
  label: string;
}

export interface TocProps {
  /** 目次の名。読み上げに使う */
  label: string;
  /** 項目 */
  items: readonly TocItem[];
}

/** 長い画面の上に置く目次。押すとその見出しまで送る。同じ道のハッシュなので、ブラウザが送る (link.ts の routeOfClick) */
export function Toc({ label, items }: TocProps) {
  return (
    <nav aria-label={label}>
      <ul className="ko-toc">
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`}>{i.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
