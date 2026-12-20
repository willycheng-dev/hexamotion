// Offline review UI. No remote URLs, external scripts or browser storage.
(() => {
  const el = (id) => document.getElementById(id),
    create = (tag, text) => {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      return node;
    };
  const pad = (n) => String(n).padStart(2, "0");
  const paint = (parent, key) =>
    Array.from(parent.children).forEach((button, i) =>
      button.setAttribute("aria-pressed", String(i === key)),
    );
  const pressed = (button, on) => button.setAttribute("aria-pressed", String(on));
  const button = (title, onclick) => {
    const node = create("button", title);
    node.type = "button";
    node.onclick = onclick;
    return node;
  };
  const { groups, media, summary } = book;
  const modes = el("groups"),
    strip = el("strip"),
    actions = el("actions"),
    plane = el("plane"),
    stage = el("media"),
    detail = el("detail");
  const divider = el("divider"),
    reel = el("reel"),
    a = el("a"),
    b = el("b");
  const compare = el("comparison"),
    viewer = el("viewer"),
    bench = el("bench");
  const detailFrame = el("detail-frame"),
    detailBar = el("detail-bar"),
    device = el("detail-device");
  const state = groups.map(() => ({ slide: 0, shot: 0, option: 0, equipment: false }));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let group = 0,
    active = state[group],
    item = groups[0].items[0],
    moved = false;
  function moveStrip() {
    const tile = strip.children[active.slide];
    if (!tile) return;
    const x = tile.offsetLeft - strip.offsetLeft + (tile.offsetWidth - strip.clientWidth) * 0.5;
    strip.scrollTo({ left: Math.max(0, x), behavior: reduced.matches ? "auto" : "smooth" });
  }
  function setMode(i) {
    group = i;
    active = state[group];
    viewer.dataset.tab = String(i);
    paint(modes, i);
    const section = groups[i];
    el("group").textContent = section.code;
    el("outOf").textContent = pad(section.items.length);
    strip.replaceChildren(
      ...section.items.map(({ frames, title }, index) => {
        const tile = button(undefined, () => setItem(index));
        tile.setAttribute("aria-label", title);
        const img = create("img");
        img.alt = "";
        img.draggable = false;
        img.src = frames[i === 0 ? 1 : 0];
        tile.title = title;
        tile.append(img, create("span", title));
        return tile;
      }),
    );
    setItem(active.slide, true);
  }
  function selectRow(label, values, onpick) {
    const row = create("div");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", label);
    for (let [i, v] of values.entries()) row.append(button(v, () => onpick(i)));
    actions.append(row);
  }
  function setItem(index, byMode = false) {
    const section = groups[group],
      length = section.items.length;
    active.slide = (index + length) % length;
    item = section.items[active.slide];
    if (!byMode && group === 2) {
      active.shot = 0;
      active.option = 0;
    }
    el("number").textContent = pad(active.slide + 1);
    el("caption").textContent = item.title;
    el("note").textContent = item.note;
    paint(strip, active.slide);
    moveStrip();
    actions.replaceChildren();
    bench.replaceChildren();
    compare.hidden = group !== 0;
    a.hidden = group !== 0;
    if (group === 0) {
      selectRow("版本", ["看 V7", "對照", "看 V8"], (i) => {
        divider.value = String(100 - 50 * i);
        split();
      });
      for (let [name, k] of [
        ["模型統計", -1],
        ["三角形", 0],
        ["繪製批次", 1],
      ]) {
        const row = create("div");
        row.append(
          create("span", name),
          ...item.stats.map((s, j) =>
            create("span", k < 0 ? "V" + (7 + j) : s[k].toLocaleString("en-US")),
          ),
        );
        bench.append(row);
      }
      split();
      a.src = item.frames[0];
      a.alt = "V7 · " + item.title;
    } else if (group === 2) {
      selectRow("鏡位", item.views, (i) => {
        active.equipment = false;
        active.shot = i;
        frame();
      });
      selectRow("環境與效果", item.variants, (i) => {
        active.equipment = false;
        active.option = i;
        frame();
      });
      const watch = button("▷　播放場景短片", () => openView(true));
      watch.dataset.preview = "true";
      if (item.equipment) {
        const toggles = create("div");
        toggles.className = "scene-extras";
        toggles.setAttribute("role", "group");
        toggles.setAttribute("aria-label", "雙視窗與影片");
        const rig = button("實景與平台", () => {
          active.equipment = !active.equipment;
          frame();
        });
        rig.dataset.pair = "true";
        rig.setAttribute("aria-controls", "plane");
        watch.textContent = "▷　場景短片";
        toggles.append(rig, watch);
        actions.append(toggles);
      } else actions.append(watch);
    } else if (group === 3) {
      selectRow("裝置", ["桌機", "直向手機"], (i) => {
        active.shot = i;
        frame();
      });
    }
    actions.hidden = !actions.children.length;
    el("cue").textContent = [
      "左右拉動分界線。兩側使用相同鏡位、燈光與初始姿態。",
      "點右上角放大，左右滑動可換照片。",
      "選鏡位和效果可更換截圖。按播放可看這個場景的靜音預覽。",
      "切換同一步驟的桌機與手機畫面，點右上角可放大。",
    ][group];
    frame();
    // A thumbnail near the far end of the strip can receive focus with
    // most of the image above the viewport. Keep the chosen image in view.
    if (!byMode && !detail.open && stage.getBoundingClientRect().top < -1) {
      const cap = modes.closest(".cap");
      const fits =
        strip.getBoundingClientRect().bottom - cap.getBoundingClientRect().top <= innerHeight;
      (fits ? cap : stage).scrollIntoView({ block: "start" });
    }
  }
  function split() {
    const value = +divider.value;
    plane.style.setProperty("--fraction", value + "%");
    divider.setAttribute("aria-valuetext", "V7 佔 " + value + "%，V8 佔 " + (100 - value) + "%");
    el("v7").hidden = value < 22;
    el("v8").hidden = value > 78;
    paint(actions.children[0], value === 100 ? 0 : value === 0 ? 2 : 1);
  }
  function frame() {
    let src,
      alt = item.title;
    if (group === 2) {
      const joint = !!(active.equipment && item.equipment);
      paint(actions.children[0], joint ? -1 : active.shot);
      paint(actions.children[1], joint ? -1 : active.option);
      if (item.equipment) {
        const toggle = actions.querySelector("[data-pair]");
        pressed(toggle, joint);
        el("note").textContent = joint
          ? "左邊是操作中的實景。右邊把鏡頭移到台面，近看" + item.equipment.label + "。"
          : item.note;
        el("cue").textContent = joint
          ? "左右滑動看下一組設備。選鏡位或效果回到實景。"
          : "選鏡位和效果看實景，或切到「實景與平台」看設備特寫。";
      }
      if (joint) {
        src = item.equipment.src;
        alt += " · 實景與" + item.equipment.label + "近拍";
      } else {
        src = item.frames[active.shot * item.variants.length + active.option];
        alt += " · " + item.views[active.shot] + " · " + item.variants[active.option];
      }
    } else if (group === 3) {
      paint(actions.children[0], active.shot);
      src = item.frames[active.shot];
      alt += " · " + (active.shot ? "手機" : "桌機");
    } else {
      src = item.frames[group === 0 ? 1 : 0];
      if (group === 0) alt = "V8 · " + alt;
    }
    viewer.dataset.narrow = String(group === 3 && active.shot === 1);
    b.alt = alt;
    if (moved) describeDetail();
    if (b.getAttribute("src") === src) return;
    const fit = () => {
      if (!b.naturalWidth || b.getAttribute("src") !== src) return;
      plane.style.setProperty("--aspect", String(b.naturalWidth / b.naturalHeight));
    };
    b.onload = fit;
    b.src = src;
    if (b.complete) fit();
    if (!reduced.matches) {
      for (const animation of plane.getAnimations()) animation.cancel();
      plane.animate([{ opacity: 0.82 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
    }
  }
  function describeDetail() {
    const title = group === 0 ? item.title : b.alt;
    const action = group === 3 ? " · " + (active.shot ? "手機" : "桌機") : "";
    detail.setAttribute("aria-label", title + " · 放大檢視");
    el("detail-caption").textContent = item.title + action;
    el("detail-count").textContent =
      pad(active.slide + 1) + " / " + pad(groups[group].items.length);
    device.hidden = group !== 3;
    device.textContent = active.shot ? "看桌機" : "看手機";
  }
  function openView(film) {
    moved = !film;
    el("clip").pause();
    detail.dataset.still = String(!film);
    detailFrame.hidden = detailBar.hidden = film;
    reel.hidden = !film;
    if (film) {
      detail.setAttribute("aria-label", item.title + " · 靜音短片");
      reel.muted = true;
      reel.loop = !reduced.matches;
      reel.src = item.video;
      reel.setAttribute("aria-label", item.title + "場景預覽");
    } else {
      describeDetail();
      detailFrame.append(plane);
    }
    detail.showModal();
    el("close").focus({ preventScroll: true });
    if (film) reel.play().catch(() => {});
  }
  detail.addEventListener("close", () => {
    if (moved) stage.prepend(plane);
    if (!reel.hidden) {
      reel.pause();
      reel.removeAttribute("src");
      reel.load();
      reel.hidden = true;
    }
    moved = false;
  });
  const shift = (n) => setItem(active.slide + n);
  el("prev").onclick = el("detail-prev").onclick = () => shift(-1);
  el("next").onclick = el("detail-next").onclick = () => shift(1);
  device.onclick = () => {
    active.shot = 1 - active.shot;
    frame();
  };
  el("expand").onclick = () => openView(false);
  el("close").onclick = () => detail.close();
  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest("button, #plane")) e.preventDefault();
  });
  divider.oninput = split;
  for (let [i, g] of groups.entries()) modes.append(button(g.name, () => setMode(i)));
  document.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.target === divider ||
      e.target.closest("video")
    )
      return;
    if (detail.open && !moved) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" ? -1 : 1;
    if (el("film-list").contains(e.target)) {
      const choices = Array.from(el("film-list").children);
      const next = choices[(choices.indexOf(e.target) + choices.length + step) % choices.length];
      next.focus();
      next.click();
      return;
    }
    if (modes.contains(e.target)) {
      const i = (group + step + groups.length) % groups.length;
      setMode(i);
      modes.children[i].focus();
    } else if (actions.contains(e.target) && e.target.parentElement !== actions) {
      const row = e.target.parentElement;
      const count = row.children.length;
      const index = Array.from(row.children).indexOf(e.target);
      const target = row.children[(index + step + count) % count];
      target.focus();
      target.click();
    } else {
      shift(step);
      if (strip.contains(e.target)) strip.children[active.slide].focus({ preventScroll: true });
    }
  });
  let start;
  plane.addEventListener("pointerdown", (e) => {
    if (group === 0 || !e.isPrimary || e.button !== 0) {
      start = null;
      return;
    }
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    plane.setPointerCapture(e.pointerId);
  });
  plane.addEventListener("pointerup", (e) => {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    if (
      Math.abs(dx) > Math.max(32, plane.clientWidth * 0.08) &&
      Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.45
    )
      shift(dx < 0 ? 1 : -1);
    start = null;
  });
  plane.addEventListener("lostpointercapture", () => {
    start = null;
  });
  plane.addEventListener("pointercancel", () => {
    start = null;
  });
  window.addEventListener("resize", moveStrip);
  const proof = summary || {
    stats: [
      ["9", "組固定鏡位對照"],
      ["13", "個互動場景"],
      ["116", "張鏡位與效果圖"],
      [
        String(
          groups[3].items.length * 2 + groups[2].items.filter((item) => item.equipment).length,
        ),
        "張操作與設備圖",
      ],
    ],
    entries: [
      ["機構", "逐張比對相機位置、投影矩陣和三盞對照燈。原圖的 SHA-256 與拍攝紀錄一致後才能收錄。"],
      [
        "介面",
        "各操作依序在桌機和手機視窗中重做，再分別取景。兩邊顯示的是相同操作步驟，時間與讀值可能不同。",
      ],
    ],
  };
  for (let [v, name] of proof.stats) {
    const p = create("p");
    p.append(create("b", v), name);
    el("totals").append(p);
  }
  for (let [name, text] of proof.entries) {
    const row = create("div");
    row.append(create("h3", name), create("p", text));
    el("ledger").append(row);
  }
  if (proof.rows?.length) {
    const table = create("table");
    table.setAttribute("aria-label", "13 個場景與平台持續更新率");
    for (const [i, values] of proof.rows.entries()) {
      const tr = create("tr");
      for (const [column, text] of values.entries()) {
        const cell = create(i && column ? "td" : "th", text);
        if (!i || !column) cell.scope = i ? "row" : "col";
        tr.append(cell);
      }
      table.append(tr);
    }
    el("measures").hidden = false;
    el("table").append(table);
    if (proof.legend) el("table").append(create("p", proof.legend));
  }
  const films = [
    [media.clip, "賽車", "9:16", "driving", "聽引擎隨車速變化，留意平台入彎時往哪邊傾斜。"],
    [media.ocean, "海浪", "16:9", "marine", "對照船身的起伏與台面的傾角，聽船側浪花的遠近變化。"],
    [media.flight, "飛行", "1:1", "flight", "看飛機壓低一側機翼時，台面如何跟著傾斜。"],
  ].filter((row) => row[0]);
  if (films.length) {
    const clip = el("clip"),
      picker = el("film-list");
    const show = (index, user = false) => {
      const [src, name, ratio, id, copy] = films[index];
      clip.pause();
      clip.setAttribute("aria-label", name + " · " + ratio + " 導播台實錄");
      clip.poster = groups[2].items.find((x) => x.key === id).frames[0];
      clip.src = src;
      el("film-copy").textContent = copy;
      paint(picker, index);
      if (user) clip.play().catch(() => {});
    };
    for (let [i, [, label, ratio]] of films.entries()) {
      const choice = button(label, () => show(i, true));
      choice.setAttribute("aria-controls", "clip");
      choice.append(create("span", ratio));
      picker.append(choice);
    }
    el("director").hidden = false;
    picker.hidden = films.length < 2;
    show(0);
  }
  setMode(0);
})();
