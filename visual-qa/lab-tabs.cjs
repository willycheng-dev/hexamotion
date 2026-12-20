const { run } = require("./kit.cjs");
const { windowQA } = require("./lab-windows.cjs");
const { pause } = require("./workspace.cjs");
const active = (k) => !process.env.GROUPS || process.env.GROUPS.split(",").includes(k);
run((b, url) =>
  windowQA(b, url, "experiments", async ({ tap, tour, p }) => {
    const tab = (k) => tap('[data-tab="' + k + '"]');
    const pick = (k) => tap('[data-pick="' + k + '"]');
    if (active("trials")) {
      await tour("basic");
      await tap("[data-trial-name=dance]");
      await tour("dance");
      await pick("response");
      await tap("[data-trial-name=recovery]");
      await tour("rescue");
      await tap("[data-trial-name=sea]");
      await tour("sea");
      await pick("interlock");
      await tour("fault");
      await tap(".lab-crown .hx-brake");
      await tour("brake");
      await tap(".lab-crown .hx-brake");
    }
    if (active("cuts")) {
      await tab("trajectory");
      await tour("empty");
      await tap("[data-cut-action=save]");
      await tour("single");
      await tap(".cut-add");
      await tap("[data-cut-op=example]");
      await tour("cuts");
      await pick("rotate");
      await tour("rpy");
      await pick("time");
      await tour("timing");
      const val = p.locator(".cut-clock input[type=number]");
      await val.fill("0.2");
      await val.press("Enter");
      await tour("fast");
      await pick("loop");
      await tap("[data-cut-action=back]");
      await tour("first");
    }
    if (active("program")) {
      await tab("script");
      await tour("script");
      await p.locator(".program-pad textarea").fill("pose z 20deg");
      await tour("syntax");
    }
    if (active("files")) {
      await tab("records");
      await tour("record");
      await tap("[data-tape=toggle]");
      await p.waitForTimeout(500);
      await tour("capture");
      await tap("[data-tape=toggle]");
      await tap("[data-tape=play]");
      await tour("replay");
      await tap(".archive-film .hx-return");
      await pick("files");
      await tour("files");
      await tap("[data-tape=save]");
      await tour("saved");
      await pick("events");
      await tour("log");
    }
    if (active("sweep")) {
      await tab("frequency");
      await tour("sweep");
      await tap("[data-study=start]");
      await p.locator(".lab-sweep[data-job=ready]").waitFor({ timeout: 120000 });
      await tour("sweepdb");
      await pick("phase");
      await tour("sweepphase");
      await p.setViewportSize({ width: 390, height: 844 });
      await pause(p);
      await pick("values");
      await tour("sweepdata");
    }
  }),
);
