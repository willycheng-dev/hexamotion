import type { RefObject } from "react";
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Search,
  X,
} from "lucide-react";
import { worldIds } from "../lib/worlds/types";
import type { ReferenceKind } from "../lib/workspace-route";
import { locale } from "../lib/locale";
import type { Match } from "./reference-find";
import { creditLabel, license, type Article, type Credit } from "./reference-document";

const collection = [license("stage"), ...worldIds.map(license)];
type DirectoryProps = {
  article: Article;
  chapter: string;
  choose: (id: string) => void;
  marks: string[];
  markFilter: boolean;
  toggleFilter: () => void;
  field: RefObject<HTMLInputElement | null>;
  input: string;
  setInput: (q: string) => void;
  hits: Match[];
  chosen: number;
  visit: (n: number) => void;
  switchDoc: (kind: ReferenceKind) => void;
};
const num = (k: number) => String(k).padStart(2, "0");

export function HitNav({
  chosen,
  total,
  visit,
}: {
  chosen: number;
  total: number;
  visit: (n: number) => void;
}) {
  return (
    <div className="ref-find-nav">
      <button
        data-found="prev"
        title="上一筆"
        aria-label="上一筆"
        onClick={() => visit(chosen < 0 ? total - 1 : chosen - 1)}
      >
        <ChevronUp />
      </button>
      <output aria-live="polite">
        {chosen >= 0 ? chosen + 1 : "–"} / {total}
      </output>
      <button
        data-found="next"
        title="下一筆"
        aria-label="下一筆"
        onClick={() => visit(chosen + 1)}
      >
        <ChevronDown />
      </button>
    </div>
  );
}
function Downloads() {
  const path = "/docs/stewart-playground-manual" + (locale === "en" ? ".en" : "");
  return (
    <div className="ref-downloads">
      <a href={path + ".pdf"} download aria-label="下載 PDF 手冊" title="下載 PDF 手冊">
        <Download />
        <span>PDF</span>
      </a>
      <a href={path + ".md"} download aria-label="下載 Markdown 手冊" title="下載 Markdown 手冊">
        <FileText />
        <span>Markdown</span>
      </a>
    </div>
  );
}
function Collection({
  current,
  switchDoc,
}: {
  current: Credit;
  switchDoc: (kind: ReferenceKind) => void;
}) {
  return (
    <div className="ref-list ref-assets">
      {collection.map((kind) => {
        const file =
          kind === "credits:stage"
            ? "stage/baylow.jpg"
            : "worlds/views/" + kind.slice(8) + "-0.webp";
        return (
          <button
            key={kind}
            data-source-doc={kind.slice(8)}
            aria-current={kind === current ? "page" : undefined}
            onClick={() => switchDoc(kind)}
          >
            <img
              width={66}
              height={40}
              loading="lazy"
              draggable={false}
              alt=""
              src={import.meta.env.BASE_URL + file}
            />
            <span>{creditLabel(kind)}</span>
          </button>
        );
      })}
    </div>
  );
}
export function Directory({
  article,
  chapter,
  choose,
  marks,
  markFilter,
  toggleFilter,
  field,
  input,
  setInput,
  hits,
  chosen,
  visit,
  switchDoc,
}: DirectoryProps) {
  const { chapters, kind } = article;
  const credit = kind !== "manual" && kind !== "verification";
  const searching = !!input.trim();
  const clear = () => {
    setInput("");
    field.current?.focus();
  };
  const front = "總覽";
  return (
    <>
      <div className="ref-search">
        <Search aria-hidden size={16} />
        <input
          type="search"
          aria-label="搜尋這份文件"
          ref={field}
          placeholder="搜尋這份文件"
          value={input}
          maxLength={96}
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="search"
          spellCheck={false}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && input) {
              e.preventDefault();
              e.stopPropagation();
              clear();
            }
            if (e.key === "Enter" && hits.length) {
              e.preventDefault();
              visit(e.shiftKey ? (chosen < 0 ? hits.length - 1 : chosen - 1) : chosen + 1);
            }
          }}
        />
        {input ? (
          <button
            onClick={clear}
            data-ref-clear=""
            type="button"
            title="清除搜尋"
            aria-label="清除搜尋"
          >
            <X size={16} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </div>
      <div className="ref-index-title">
        <b>{searching ? "搜尋結果" : credit ? "素材來源" : "章節目錄"}</b>
        {searching ? (
          hits.length ? (
            <HitNav chosen={chosen} total={hits.length} visit={visit} />
          ) : (
            <span>0</span>
          )
        ) : credit ? (
          <span>{num(collection.length)}</span>
        ) : (
          <button
            data-ref-pins=""
            title="只看書籤"
            aria-label="只看書籤"
            aria-pressed={markFilter}
            onClick={toggleFilter}
          >
            <Bookmark size={15} />
            {marks.length}
          </button>
        )}
      </div>
      {searching ? (
        <div className="ref-list ref-matches">
          {hits.length === 0 ? (
            <p className="ref-empty" role="status">
              找不到符合的段落，試試較短的關鍵字。
            </p>
          ) : (
            hits.map((hit, i) => (
              <button
                data-result={i}
                key={i}
                onClick={() => visit(i)}
                aria-current={i === chosen ? "location" : undefined}
              >
                <b>{chapters.find((c) => c.id === hit.id)?.title ?? front}</b>
                <span>
                  {hit.before}
                  <mark>{hit.word}</mark>
                  {hit.after}
                </span>
              </button>
            ))
          )}
        </div>
      ) : credit ? (
        <Collection current={kind} switchDoc={switchDoc} />
      ) : (
        <div className="ref-list ref-chapters">
          {markFilter && marks.length === 0 ? (
            <p className="ref-empty">讀到想保留的章節，點一下書籤就會出現在這裡。</p>
          ) : (
            [{ id: "", title: front }, ...chapters].map(({ id, title }, i) => {
              const pinned = marks.includes(id);
              if (markFilter && !pinned) return null;
              return (
                <button
                  key={id}
                  data-jump={id}
                  aria-current={chapter === id ? "location" : undefined}
                  onClick={() => choose(id)}
                >
                  {i ? <b>{num(i)}</b> : <BookOpen size={15} />}
                  <span>{title}</span>
                  {pinned && <Bookmark size={14} className="ref-flag" fill="currentColor" />}
                </button>
              );
            })
          )}
        </div>
      )}
      {kind === "manual" && !searching && <Downloads />}
    </>
  );
}
