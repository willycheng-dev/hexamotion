import fs from "node:fs";
import ts from "typescript";

const han = /\p{Script=Han}/u;
const english = JSON.parse(fs.readFileSync(new URL("../app/ui.en.json", import.meta.url), "utf8"));
const htmlText = (value) =>
  value
    .replace(/&(?!(?:lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);)/gi, "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("{", "&#123;")
    .replaceAll("}", "&#125;");

export function localizeUi(language) {
  return {
    name: "hexamotion-ui-language",
    enforce: "pre",
    transform(source, id) {
      const file = id.split("?")[0].replaceAll("\\", "/");
      if (
        language !== "en" ||
        !/\/(app|lib)\/.*\.tsx?$/.test(file) ||
        file.endsWith("/lib/locale.ts") ||
        !han.test(source)
      )
        return;
      const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
      const changes = [];
      function visit(node) {
        if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateLiteralToken(node)) {
          const raw = node.text;
          const key = raw.trim();
          if (han.test(key)) {
            // JSX text preserves checkout line endings. Keep raw offsets for replacement.
            const lookup = key.replaceAll("\r\n", "\n");
            // A formatter may wrap JSX between a number and its unit.
            // React joins those lines with one space. Only fall back for
            // text nodes, preserving literal newlines in program strings.
            const entry =
              english[lookup] ??
              (ts.isJsxText(node) ? english[lookup.replace(/[ \t]*\n[ \t]*/g, " ")] : undefined);
            if (typeof entry !== "string")
              throw new Error("Missing English UI translation in " + file + ": " + key);
            const value = raw.replace(key, () => entry.trim());
            const start = ts.isJsxText(node) ? node.getFullStart() : node.getStart(parsed);
            const jsx = ts.isJsxText(node) || ts.isJsxAttribute(node.parent);
            let replacement;
            if (jsx) {
              const safe = htmlText(value);
              replacement = ts.isJsxText(node) ? safe : '"' + safe.replaceAll('"', "&quot;") + '"';
            } else if (ts.isTemplateLiteralToken(node)) {
              const token = raw === "" ? "" : source.slice(start, node.end);
              const prefix = token[0];
              const suffix = ts.isTemplateHead(node) || ts.isTemplateMiddle(node) ? "${" : "`";
              const content = value
                .replaceAll("\\", "\\\\")
                .replaceAll("`", "\\`")
                .replaceAll("${", "\\${");
              replacement = prefix + content + suffix;
            } else {
              replacement = JSON.stringify(value);
            }
            changes.push([start, node.end, replacement]);
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(parsed);
      let result = source;
      for (const [start, end, value] of changes.reverse())
        result = result.slice(0, start) + value + result.slice(end);
      return changes.length ? { code: result, map: null } : null;
    },
    transformIndexHtml(html) {
      if (language !== "en") return html;
      return html
        .replace('lang="zh-Hant"', 'lang="en"')
        .replace(
          "用手勢操縱六軸並聯平台，在即時剛體模擬中探索運動、力與平衡。",
          "Explore motion, force, and balance with an interactive six-axis Stewart platform simulator.",
        )
        .replace("六軸運動實驗室", "Six-axis motion lab");
    },
  };
}
