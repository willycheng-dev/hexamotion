// Open the gallery from disk as a user would. Exercise the actual divider,
// all of the controls, and both orientations on either side of breakpoints.
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");
const file = path.resolve(process.argv[2] || ".", "index.html");
const out = path.resolve(process.env.QA_OUT || "work/atlas-check");
fs.mkdirSync(out, { recursive: true });
const report = { screens: [], expanded: [], assets: [], errors: [], issues: [] };
const write = () => fs.writeFileSync(path.join(out, "atlas.json"), JSON.stringify(report, null, 2));
const sizes = (
  process.env.ONLY ||
  "1440x900,1366x768,1920x1080,1280x720,1024x768,1001x806,1000x800,999x799,821x1024,820x1180,819x1025,818x1024,768x1024,390x844,320x480,280x600,348x613,349x613,350x613,363x744,364x744,365x744,430x932,479x320,480x320,481x320,564x670,565x670,566x670,568x320,599x326,600x327,601x329,653x280,844x390,932x430,865x564,865x565,865x566"
).split(",");
const samples = new Set([
  "1440x900",
  "390x844",
  "320x480",
  "280x600",
  "568x320",
  "768x1024",
  "844x390",
  "1366x768",
  "1024x768",
]);
const inspect = () => {
  const $ = (s) => document.querySelector(s),
    all = (s) => Array.from(document.querySelectorAll(s));
  const problems = [];
  const rect = (e) => e.getBoundingClientRect();
  const rounded = (e) => {
    const r = rect(e);
    return [r.x, r.y, r.width, r.height].map(Math.round);
  };
  const caption = (e) => e.textContent.trim().slice(0, 20) || e.getAttribute("aria-label") || e.id;
  if (document.documentElement.scrollWidth > innerWidth + 1)
    problems.push(["page overflow", document.documentElement.scrollWidth]);
  // The strip scrolls horizontally by design. Within it each label must
  // stay inside its own tile, including those currently outside the frame.
  for (const target of all(".strip button span")) {
    if (!target.offsetHeight) continue;
    const box = rect(target.parentElement);
    if (
      rect(target).left < box.left - 1 ||
      rect(target).right > box.right + 1 ||
      target.scrollWidth > target.clientWidth + 1
    )
      problems.push(["thumbnail label", caption(target), rounded(target), target.scrollWidth]);
  }
  const checked = [];
  for (const target of all(
    ".cap h1,.cap a,.cap button,#expand,.rail button,.rail h2,.rail p,.rail .cue,#bench>div>span,.proof h2,.proof a,.ledger h3,.ledger p,.movie h2,.movie p,.movie video,.movie button,.totals p,#table p,#table td,#table th,summary,footer a",
  )) {
    // Chromium still reports the intrinsic rect of cells under a closed
    // <details>. Those cells take no space until the summary is expanded.
    if (!target.offsetWidth || target.closest("details:not([open]) #table")) continue;
    const r = rect(target);
    if (r.x < -0.9 || r.right > innerWidth + 0.9 || target.scrollWidth > target.clientWidth + 1)
      problems.push(["cropped", caption(target), rounded(target), target.scrollWidth]);
    if (target.matches("button,a") && (r.width < 31 || r.height < 31))
      problems.push(["target", caption(target), rounded(target)]);
    for (const item of checked) {
      // Body rows intentionally slide under the opaque sticky title row.
      if (
        item.matches('th[scope="col"]') &&
        target.matches('td,th[scope="row"]') &&
        getComputedStyle(item).position === "sticky" &&
        rect(item).top <= 1
      )
        continue;
      const other = rect(item);
      if (
        Math.min(other.bottom, r.bottom) - Math.max(other.top, r.top) > 2 &&
        Math.min(other.right, r.right) - Math.max(other.left, r.left) > 2
      )
        problems.push(["overlap", caption(target), caption(item)]);
    }
    checked.push(target);
  }
  const image = $("#b"),
    photo = rect(image),
    area = rect($("#media")),
    alt = caption($("#caption"));
  if (
    photo.width < 60 ||
    photo.height < 112 ||
    photo.width > area.width + 1 ||
    photo.height > area.height + 1
  )
    problems.push(["image size", rounded(image), rounded($("#media"))]);
  if (Math.abs(photo.width / photo.height - image.naturalWidth / image.naturalHeight) > 0.015)
    problems.push(["aspect", rounded(image), image.naturalWidth, image.naturalHeight]);
  if (!$("#comparison").hidden && innerWidth > 300) {
    const m = rect($("#comparison svg")),
      z = rect($("#expand"));
    if (m.right > z.left && m.top < z.bottom) problems.push(["expand over divider"]);
  }
  return {
    issues: problems,
    alt,
    media: rounded(image),
    rail: rounded($(".rail")),
    controls: rounded($("#actions")),
  };
};
const inspectExpanded = () => {
  const q = (s) => document.querySelector(s);
  const nodes = [...document.querySelectorAll("#detail-bar > *, #close, #detail-frame #b")].filter(
    (node) => node.offsetWidth,
  );
  const issues = [];
  for (const [i, node] of nodes.entries()) {
    const r = node.getBoundingClientRect();
    if (
      r.left < -1 ||
      r.top < -1 ||
      r.right > innerWidth + 1 ||
      r.bottom > innerHeight + 1 ||
      node.scrollWidth > node.clientWidth + 1 ||
      node.scrollHeight > node.clientHeight + 1
    )
      issues.push(["fullscreen bounds", node.id]);
    if (
      node.matches("button") &&
      document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("button") !==
        node
    )
      issues.push(["unreachable", node.id]);
    for (const other of nodes.slice(0, i)) {
      const s = other.getBoundingClientRect();
      if (
        Math.min(s.bottom, r.bottom) - Math.max(s.top, r.top) > 1 &&
        Math.min(s.right, r.right) - Math.max(s.left, r.left) > 1
      )
        issues.push(["fullscreen overlap", node.id, other.id]);
    }
  }
  const img = q("#detail-frame #b");
  const label = q("#detail-caption").textContent;
  const box = img.getBoundingClientRect();
  if (
    !box.height ||
    Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) > 0.016
  )
    issues.push(["fullscreen image aspect", label]);
  if (label !== img.alt || !q("#detail").getAttribute("aria-label").startsWith(label))
    issues.push(["stale caption", label, img.alt]);
  return { label, image: [box.width, box.height].map(Math.round), issues };
};
async function check() {
  const b = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM || undefined });
  const errors = report.errors;
  try {
    for (let touch of [false, true]) {
      const targets = sizes.filter((s) => +s.split("x")[0] < 1025 === touch);
      if (!targets.length) continue;
      const p = await b.newPage({
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: 1,
        viewport: { width: 1024, height: 768 },
        reducedMotion: touch ? "reduce" : "no-preference",
      });
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("requestfailed", (r) => {
        if (!/\.mp4(?:$|\?)/.test(r.url())) errors.push([r.url(), r.failure()?.errorText]);
      });
      const click = async (s, i = 0) => {
        const n = p.locator(s).nth(i);
        await (touch ? n.tap() : n.click());
      };
      const ready = () =>
        p.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].filter((x) => x.src).map((i) => i.decode()));
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
        });
      const capture = (name) => p.screenshot({ path: path.join(out, name + ".jpg"), quality: 86 });
      await p.goto(pathToFileURL(file).href);
      await ready();
      for (const size of targets) {
        const [width, height] = size.split("x").map(Number);
        await p.setViewportSize({ width, height });
        await p.evaluate(() => scrollTo(0, 0));
        const entry = async (part) => {
          await ready();
          const proof = await p.evaluate(inspect);
          const tag = size + "-" + part;
          if (proof.issues.length) report.issues.push([tag, ...proof.issues]);
          if (proof.issues.length || (!process.env.DRY && samples.has(size))) await capture(tag);
          report.screens.push({ tag, ...proof });
        };
        for (let i = 0; i < 4; i++) {
          await click("#groups button", i);
          if (i === 0) {
            await click("#actions button", 1);
            await entry("bench");
          } else if (i === 1) {
            await click("#strip button", 1);
            await entry("lab");
          } else if (i === 2) {
            await click("#strip button", 1);
            await click("#actions div:nth-child(1) button", 1);
            await click("#actions div:nth-child(2) button", 3);
            await entry("rain");
            if (await p.locator("[data-pair]").count()) {
              await click("[data-pair]");
              assert.equal(await p.locator("[data-pair]").getAttribute("aria-pressed"), "true");
              await entry("payload");
              await click("[data-pair]");
              await ready();
            }
          } else {
            await click("#strip button", 8);
            await click("#actions button", 1);
            await entry("phone");
            await click("#strip button", 4);
            await click("#actions button", 0);
            await entry("desktop");
            const extra = await p.locator("#strip button").count();
            for (let k = 11; k < extra; k++) {
              await click("#strip button", k);
              await click("#actions button", 1);
              await entry("phone-" + k);
              await click("#actions button", 0);
              await entry("desktop-" + k);
            }
            const verifyZoom = async (mode) => {
              await ready();
              const tag = size + "-detail-" + mode;
              const proof = await p.evaluate(inspectExpanded);
              report.expanded.push({ tag, ...proof });
              if (proof.issues.length) report.issues.push([tag, ...proof.issues]);
              if (proof.issues.length || (!process.env.DRY && samples.has(size)))
                await capture(tag);
            };
            await click("#expand");
            await p.locator("dialog[open] #plane").waitFor();
            await verifyZoom("desktop");
            const original = await p.locator("#b").getAttribute("src");
            await click("#detail-device");
            await verifyZoom("phone");
            const mobile = await p.locator("#b").getAttribute("src");
            assert.notEqual(mobile, original);
            await click("#detail-next");
            await verifyZoom("next");
            assert.notEqual(await p.locator("#b").getAttribute("src"), mobile);
            await click("#detail-prev");
            assert.equal(await p.locator("#b").getAttribute("src"), mobile);
            await click("#close");
            await p.locator("#media #plane").waitFor();
            assert.equal(
              await p.locator("#actions button").nth(1).getAttribute("aria-pressed"),
              "true",
            );
          }
        }
        if (await p.locator("#measures").isVisible()) {
          await click("#measures summary");
          const rows = p.locator("#table tr");
          assert.equal(await rows.count(), 14, "13 scene rows plus header");
          assert((await rows.first().locator("th").count()) >= 3);
          await rows.last().scrollIntoViewIfNeeded();
          await entry("results");
          await click("#measures summary");
        }
        console.log(size, report.screens.length, report.issues.length, "issues");
        write();
      }
      if (!process.env.LAYOUT_ONLY) {
        await p.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1440, height: 900 });
        if (await p.locator("#director").isVisible()) {
          const clip = p.locator("#clip");
          const choices = p.locator("#film-list button");
          await clip.evaluate((v) => {
            v.muted = true;
          });
          for (let i = 0; i < Math.max(1, await choices.count()); i++) {
            if ((await choices.count()) > 1) {
              await click("#film-list button", i);
              await p.waitForFunction(() => document.getElementById("clip").readyState >= 1);
              assert.equal(await choices.nth(i).getAttribute("aria-pressed"), "true");
            }
            await clip.scrollIntoViewIfNeeded();
            await clip.evaluate(async (v) => {
              v.muted = true;
              await v.play();
            });
            await p.waitForFunction(() => document.getElementById("clip").currentTime > 0.08);
            const it = await clip.evaluate((v) => {
              v.pause();
              const t = v.currentTime;
              v.currentTime = v.duration * 0.8;
              return [v.videoWidth, v.videoHeight, v.duration, t];
            });
            assert(it[0] > 0 && it[1] > 0 && Number.isFinite(it[2]) && it[2] > 0, "Exported MP4");
            await p.waitForFunction(() => {
              const v = document.getElementById("clip");
              return !v.seeking && v.currentTime > v.duration * 0.7;
            });
            (report.director ||= []).push(it);
            if (!process.env.DRY) await capture((touch ? "portrait" : "desktop") + "-clip-" + i);
          }
        }
        await click("#groups button", 0);
        await click("#strip button", 0);
        const range = p.locator("#divider");
        const moved = async (locator, from, to) => {
          const box = await p.locator(locator).boundingBox();
          if (touch) {
            const c = await p.context().newCDPSession(p);
            for (let i = 0; i <= 10; i++) {
              const x = box.x + box.width * (from + ((to - from) * i) / 10),
                y = box.y + box.height * 0.55;
              await c.send("Input.dispatchTouchEvent", {
                type: i ? "touchMove" : "touchStart",
                touchPoints: [{ x, y, id: 1 }],
              });
            }
            await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            await c.detach();
          } else {
            await p.mouse.move(box.x + box.width * from, box.y + box.height * 0.55);
            await p.mouse.down();
            await p.mouse.move(box.x + box.width * to, box.y + box.height * 0.55, { steps: 12 });
            await p.mouse.up();
          }
        };
        await moved("#divider", 0.5, 0.23);
        assert(
          Math.abs(Number(await range.inputValue()) - 23) <= 2,
          "Failed divider " + touch + " " + (await range.inputValue()),
        );
        await click("#expand");
        await p.locator("dialog[open] #plane").waitFor();
        await moved("#divider", 0.23, 0.76);
        assert(Math.abs(Number(await range.inputValue()) - 76) <= 2, "Failed enlarged divider");
        await p.keyboard.press("Escape");
        await p.locator("#media #plane").waitFor();
        await click("#next");
        assert.equal(await p.locator("#number").textContent(), "02");
        await click("#prev");
        assert.equal(await p.locator("#number").textContent(), "01");
        await click("#groups button", 2);
        await click("#strip button", 0);
        await ready();
        await moved("#plane", 0.8, 0.2);
        assert.equal(await p.locator("#number").textContent(), "02", "Swipe");
        if (!touch || targets.length === sizes.length) {
          const info = await p.evaluate(async () => {
            const images = book.groups.flatMap((g) =>
              g.items.flatMap((i) => (i.equipment ? [...i.frames, i.equipment.src] : i.frames)),
            );
            for (const path of images) {
              const im = new Image();
              im.src = path;
              await im.decode();
              if (!im.naturalWidth) throw Error("empty image");
            }
            return [images.length, book.groups.map((g) => g.items.length)];
          });
          report.imageCount = info[0];
          for (let j = 0; j < 13; j++) {
            await click("#strip button", j);
            if (await p.locator("[data-pair]").count()) {
              await click("[data-pair]");
              await ready();
              assert(
                await p.evaluate(
                  (n) =>
                    document.getElementById("b").getAttribute("src") ===
                    book.groups[2].items[n].equipment.src,
                  j,
                ),
              );
              await click("#actions div:first-child button", 2);
              assert.equal(await p.locator("[data-pair]").getAttribute("aria-pressed"), "false");
            }
            await click("[data-preview]");
            const movie = p.locator("dialog[open] #reel");
            await movie.waitFor();
            await p.waitForFunction(() => document.querySelector("#reel").currentTime > 0.05);
            report.assets.push(
              await movie.evaluate((v) => [
                v.videoWidth,
                v.videoHeight,
                v.duration,
                v.getAttribute("aria-label"),
              ]),
            );
            await click("#close");
            await p.locator("dialog[open]").waitFor({ state: "hidden" });
          }
        }
      }
      await p.close();
    }
  } finally {
    write();
    await b.close();
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.issues, []);
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
