const { run } = require("./kit.cjs");
const { windowQA } = require("./lab-windows.cjs");
run((b, url) =>
  windowQA(b, url, "help", async ({ tap, tour }) => {
    await tour("demo");
    for (const k of ["actuators", "free", "controller"]) {
      await tap('[data-lesson="' + k + '"]');
      await tour("demo-" + k);
    }
    await tap("[data-tab=keys]");
    await tour("keys");
    await tap("[data-tab=model]");
    await tour("guide");
  }),
);
