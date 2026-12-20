import { useEffect, useMemo, type RefObject } from "react";
import type { Article } from "./reference-document";

type Part = { node: Text; offset: number };
type Block = { text: string; id: string; parts: Part[] };
export type Match = { id: string; range: Range; before: string; word: string; after: string };
function blocks(root: HTMLElement) {
  const iterator = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const all: Block[] = [];
  let prior: Element | null = null,
    chunk: Block | undefined,
    id = "";
  for (
    let node = iterator.nextNode() as Text | null;
    node;
    node = iterator.nextNode() as Text | null
  ) {
    const parent = node.parentElement;
    if (!parent || !node.data.length) continue;
    const el =
      parent.closest("h1,h2,h3,h4,p,li,td,th,pre,dt,dd,small,blockquote,strong,figcaption") ??
      parent;
    if (el !== prior || !chunk) {
      prior = el;
      if (el.matches("h2")) id = el.getAttribute("data-chapter") || "";
      chunk = { text: "", id, parts: [] };
      all.push(chunk);
    }
    chunk.parts.push({ node, offset: chunk.text.length });
    chunk.text += node.data;
  }
  return all;
}
function find(root: HTMLElement, q: string) {
  const results: Match[] = [];
  // Literal matches only. Indices come from the original UTF-16 text so a
  // range survives mixed scripts, composed characters and inline code.
  const expression = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  for (const { text, id, parts } of blocks(root)) {
    for (const row of text.matchAll(expression)) {
      const begin = row.index!,
        end = begin + row[0].length;
      const from = parts.findLast((p) => p.offset <= begin)!;
      const to = parts.findLast((p) => p.offset < end)!;
      const range = document.createRange();
      range.setStart(from.node, begin - from.offset);
      range.setEnd(to.node, end - to.offset);
      const before = (begin > 17 ? "…" : "") + text.slice(Math.max(0, begin - 17), begin);
      const after = text.slice(end, end + 40) + (text.length - end > 40 ? "…" : "");
      results.push({ range, id, before, word: row[0], after });
    }
  }
  return results;
}
export function useResults(
  panel: RefObject<HTMLDivElement | null>,
  article: Article | null,
  text: string,
  chosen: number,
) {
  const query = text.trim();
  const hits = useMemo(() => {
    const root = panel.current?.querySelector<HTMLElement>(".ref-article");
    return root && query && article ? find(root, query) : [];
  }, [panel, query, article]);
  const selected = hits[chosen];
  useEffect(() => {
    if (!("highlights" in CSS) || typeof Highlight === "undefined") return;
    if (hits.length)
      CSS.highlights.set("hx-results", new Highlight(...hits.map((hit) => hit.range)));
    return () => {
      CSS.highlights.delete("hx-results");
    };
  }, [hits]);
  useEffect(() => {
    if (!("highlights" in CSS) || typeof Highlight === "undefined") return;
    if (selected) CSS.highlights.set("hx-focus", new Highlight(selected.range));
    return () => {
      CSS.highlights.delete("hx-focus");
    };
  }, [selected]);
  return { hits, selected, query };
}
export function revealHit(panel: HTMLElement, hit: Match) {
  const el = hit.range.startContainer.parentElement;
  if (!el || !panel.contains(el)) return;
  const r = hit.range.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  const wrap = el.closest<HTMLElement>(".ref-table-wrap,pre");
  if (wrap) {
    const edge = wrap.getBoundingClientRect();
    if (r.left < edge.left + 12 || r.right > edge.right - 12)
      wrap.scrollLeft += r.left - edge.left - Math.max(18, (wrap.clientWidth - r.width) * 0.5);
  }
  panel.scrollTop += r.top - box.top - panel.clientHeight * 0.31;
  if (!("highlights" in CSS)) {
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(hit.range);
  }
}
