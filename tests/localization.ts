import assert from "node:assert/strict";
import test from "node:test";
import { localizeUi } from "../scripts/localize-ui.mjs";

const info =
  "動力學模式使用 Rapier。每一腿都有缸體、活塞桿、上下球接頭與中央滑動接頭。六腿共 18 組關節，台面會受到負載和物體碰撞影響。";
const id = "/repo/app/help.tsx?dev";
const plugin = localizeUi("en");
test("The bilingual build follows React text across LF and CRLF line wraps", () => {
  const source = '<p title="開啟系統手冊">' + info + "</p>";
  const standard = plugin.transform(source, id)?.code;
  assert.match(standard!, /18 joints/);
  assert.doesNotMatch(standard!, /\p{Script=Han}/u);
  for (const line of ["\n", "\r\n"]) {
    const wrapped = source.replace("18 組", "18" + line + "\t  組");
    assert.equal(plugin.transform(wrapped, id)?.code, standard);
    assert.equal(localizeUi("zh-Hant").transform(wrapped, id), undefined);
  }
});
test("Templates keep literal line breaks and unmatched interface labels still fail the build", () => {
  const input = "const info=\x60" + info.replace("18 組", "18\n  組") + "\x60;";
  assert.throws(() => plugin.transform(input, id), /Missing English UI translation/);
  assert.throws(
    () => plugin.transform("<p>未登錄測試名稱</p>", id),
    /Missing English UI translation/,
  );
});
