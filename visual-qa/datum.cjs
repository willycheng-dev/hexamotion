const { run } = require("./kit.cjs");
const { windowQA } = require("./lab-windows.cjs");

run((b, url) =>
  windowQA(b, url, "geometry", async ({ p, tap, tour }) => {
    const field = async (key, x) => {
      const n = p.locator('[data-param="' + key + '"] input[type=number]');
      await n.fill(String(x));
      await n.press("Enter");
    };
    await tour("anchors");
    await field("baseRadius", 550);
    await field("topRadius", 200);
    await tour("large");
    await tap("[data-geo-action=reset]");
    await tap("[data-tab=stroke]");
    await tour("limits");
    await field("minLength", 255);
    await field("maxLength", 850);
    await tour("bad");
    await tap("[data-geo-action=reset]");
    await tap("[data-tab=mass]");
    await field("payload", 210);
    await field("offset", -146);
    await tour("offset");
    await tap("[data-tab=drive]");
    await tour("servo");
    await tap("[data-pick=acceleration]");
    await tap(".scope-freeze");
    await tour("cursor");
  }),
);
