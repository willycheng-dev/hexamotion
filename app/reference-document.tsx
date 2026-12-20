import { createElement, type ReactNode } from "react";
import { locale } from "../lib/locale";
import { isWorld } from "../lib/worlds/types";
import { worldDisplay } from "../lib/worlds/display";
import type { ReferenceKind } from "../lib/workspace-route";

export type Chapter = { id: string; title: string };
export type Article = {
  kind: ReferenceKind;
  heading: string;
  contents: ReactNode;
  chapters: Chapter[];
};
export type Credit = Extract<ReferenceKind, `credits:${string}`>;
export const manualPath = locale === "en" ? "/docs/english.html" : "/docs/index.html";
export const license = (id: string): Credit => (isWorld(id) ? `credits:${id}` : "credits:stage");
export function documentPath(kind: ReferenceKind) {
  if (kind === "manual") return manualPath;
  if (kind === "verification")
    return locale === "en" ? "/verification.en.html" : "/verification.html";
  const asset = kind.slice(8);
  return isWorld(asset)
    ? "/worlds/" + asset + "/credits.txt"
    : import.meta.env.BASE_URL + "stage/credits.txt";
}
export function creditLabel(kind: Credit) {
  const asset = kind.slice(8);
  return isWorld(asset) ? worldDisplay[asset].name : "平台攝影棚";
}
export function coverFor(kind: ReferenceKind) {
  const base = import.meta.env.BASE_URL;
  if (kind === "manual") return base + "stage/bearing.webp";
  if (kind === "verification") return base + "stage/deck.webp";
  if (kind === "credits:stage") return base + "stage/baylow.jpg";
  return base + "worlds/views/" + kind.slice(8) + "-0.webp";
}
const safeTags = new Set(
  "a article b blockquote br caption code dd div dl dt em figcaption figure h1 h2 h3 h4 hr i img li ol p pre section small span strong sub sup table tbody td tfoot th thead time tr ul".split(
    " ",
  ),
);
const classes = new Set(["cases", "scene-link", "audio", "table-wrap", "ref-data", "results"]);
function safeURL(raw: string | null, base: URL) {
  if (!raw) return;
  try {
    const url = new URL(raw, base);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password)
      return url;
  } catch {
    return;
  }
}
// The source is also a stand-alone HTML page. Copy only reader elements,
// including sections, structural headings and release dates. Styles, scripts,
// event handlers, arbitrary classes and inline frames never enter the station.
export function readArticle(text: string, kind: ReferenceKind, source: URL): Article {
  const chapters: Chapter[] = [];
  if (kind !== "manual" && kind !== "verification") {
    const blocks = text.trim().split(/\r?\n\s*\n/);
    const contents = blocks.map((part, i) => (
      <p key={i} className="ref-credit" dir="auto">
        {part.split(/(https?:\/\/[^\s<>]+)/).map((s, j) => {
          const url = /^https?:\/\//.test(s) && safeURL(s, source);
          return url ? (
            <a href={url.href} key={j} rel="noopener noreferrer" target="_blank">
              {s}
            </a>
          ) : (
            s
          );
        })}
      </p>
    ));
    return { kind, contents, heading: creditLabel(kind), chapters };
  }
  const main = new DOMParser().parseFromString(text, "text/html").querySelector("main");
  const heading = main?.querySelector("h1")?.textContent?.trim();
  if (!main || !heading) throw new Error("文件格式錯誤");
  const render = (n: Node, key: number): ReactNode => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent;
    if (!(n instanceof HTMLElement)) return null;
    const tag = n.localName;
    if (!safeTags.has(tag) || tag === "h1") return null;
    const attrs: Record<string, string | number | boolean> = { key };
    if (n.id) attrs.id = "ref-" + n.id;
    if (tag === "h2") {
      const id = n.id || "chapter-" + (chapters.length + 1);
      attrs.id = "ref-" + id;
      attrs["data-chapter"] = id;
      chapters.push({ id, title: n.textContent?.trim().replace(/^\d+\.?\s+/, "") || id });
    }
    const names = [...n.classList].filter((k) => classes.has(k));
    if (names.length) attrs.className = names.map((k) => "ref-" + k).join(" ");
    if (tag === "img") {
      const file = safeURL(n.getAttribute("src"), source);
      if (!file || file.origin !== source.origin) return null;
      const image = n as HTMLImageElement;
      return (
        <img
          src={file.href}
          key={key}
          alt={image.alt}
          decoding="async"
          loading="lazy"
          width={image.width || undefined}
          height={image.height || undefined}
          draggable={false}
        />
      );
    }
    if (tag === "a") {
      const link = safeURL(n.getAttribute("href"), source);
      if (!link) return n.textContent;
      attrs.href = link.href;
      if (link.origin !== source.origin) {
        attrs.target = "_blank";
        attrs.rel = "noopener noreferrer";
      } else if (n.hasAttribute("download")) attrs.download = n.getAttribute("download") || true;
      else if (/\.(webp|png|jpe?g)$/i.test(link.pathname)) {
        const phone = safeURL(n.getAttribute("data-phone"), source);
        if (
          kind === "manual" &&
          phone?.origin === source.origin &&
          phone.pathname === link.pathname.replace(/\/figures\/([^/]+)$/, "/figures/phone-$1")
        ) {
          attrs["data-ref-phone"] = phone.href;
        }
        attrs["data-ref-image"] = "";
        attrs["aria-label"] =
          "放大圖片" + " · " + (n.querySelector("img")?.alt || link.pathname.split("/").pop());
      }
    }
    if (tag === "time" && n.getAttribute("datetime")) attrs.dateTime = n.getAttribute("datetime")!;
    if (tag === "th" && n.getAttribute("scope")) attrs.scope = n.getAttribute("scope")!;
    if (tag === "br" || tag === "hr") return createElement(tag, attrs);
    if (names.includes("table-wrap")) {
      attrs.tabIndex = 0;
      attrs.role = "region";
      attrs["aria-label"] = "資料表";
    }
    return createElement(tag, attrs, Array.from(n.childNodes, render));
  };
  return { kind, heading, contents: Array.from(main.childNodes, render), chapters };
}
