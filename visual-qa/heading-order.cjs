const { run, save, live, snap } = require("./kit.cjs");
const sizes = (
  process.env.ONLY ||
  "320x480,320x568,360x640,390x844,430x932,568x320,653x280,740x360,844x390,932x430,768x1024,820x1180,1024x768,1440x900"
).split(",");
run(async (b, url) => {
  const report = { version: b.version(), checks: [], errors: [] };
  for (const lang of ["zh-Hant", "en"]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await p.goto(url + "?scene=marine&lang=" + lang, { timeout: 90000 });
    await live(p);
    const client = await p.context().newCDPSession(p);
    await client.send("Accessibility.enable");
    await p.waitForTimeout(1050);
    for (const size of sizes) {
      const [width, height] = size.split("x").map(Number);
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(390);
      const { nodes } = await client.send("Accessibility.getFullAXTree");
      const titles = nodes
        .filter((n) => !n.ignored && n.role.value === "heading")
        .map((n) => [
          n.properties.find((t) => t.name === "level").value.value,
          n.name.value.slice(0, 65),
        ]);
      const geometry = await p.evaluate(() => {
        const fmt = (n) => {
          let r = n.getBoundingClientRect();
          return {
            name: n.textContent.trim().slice(0, 32),
            rect: [r.x, r.y, r.width, r.height].map(Math.round),
            font: getComputedStyle(n).fontSize,
          };
        };
        return {
          parts: [...document.querySelectorAll(".feedback-head,.feedback-head>*")].map(fmt),
          widthExtra: document.documentElement.scrollWidth - innerWidth,
        };
      });
      const skip = titles.filter(([level], i) => level - (titles[i - 1]?.[0] ?? 0) > 1).length;
      const key = lang + "-" + size;
      if (skip || geometry.widthExtra) report.errors.push([key, skip, geometry.widthExtra]);
      report.checks.push({ key, titles, geometry, skip });
      save("heads", report);
      if (
        process.env.STILLS === "1" &&
        ["320x480", "844x390", "390x844", "1440x900"].includes(size)
      )
        await snap(p, key);
      console.log(
        key,
        skip,
        titles
          .map((t) => t.join(" "))
          .join("|")
          .slice(0, 100),
      );
    }
    await p.close();
  }
  if (report.errors.length) process.exitCode = 1;
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
