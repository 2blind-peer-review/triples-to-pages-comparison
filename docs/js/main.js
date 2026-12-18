(function () {
  "use strict";

  const PALETTE = {
    bg: "#fbfeff",
    bgAlt: "#e3f3ff",
    accentLight: "#b9dbf3",
    accent: "#4aa3c7",
    accentDark: "#1b4a5f",
  };

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach((c) => c && node.appendChild(c));
    return node;
  }

  function fmtNum(n) {
    return n.toLocaleString("en-US");
  }

  function fmtScore(v) {
    if (v === null || v === undefined) return "TBD";
    if (typeof v === "object") {
      return Object.entries(v).map(([k, n]) => k + " " + n).join(" / ") + " (of 5)";
    }
    return String(v) + " / 5";
  }

  // Some criteria (views) are scored per test graph rather than once per tool.
  // For charts and the heatmap we reduce a per-graph score object to a single
  // number by averaging; the score table still shows the per-graph breakdown.
  function scoreNumeric(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "object") {
      const vals = Object.values(v).filter((n) => typeof n === "number");
      if (!vals.length) return null;
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    return v;
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexToRgb(hexA), b = hexToRgb(hexB);
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bch = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r}, ${g}, ${bch})`;
  }

  // ---------- Nav ----------
  function initNav() {
    const toggle = document.getElementById("nav-toggle");
    const links = document.getElementById("nav-links");
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      })
    );
  }

  // ---------- Lightbox ----------
  function initLightbox() {
    const box = document.getElementById("lightbox");
    const img = document.getElementById("lightbox-img");
    const cap = document.getElementById("lightbox-caption");
    const closeBtn = document.getElementById("lightbox-close");

    function open(src, caption) {
      img.src = src;
      img.alt = caption || "";
      cap.textContent = caption || "";
      box.classList.remove("hidden");
    }
    function close() {
      box.classList.add("hidden");
      img.src = "";
    }
    closeBtn.addEventListener("click", close);
    box.addEventListener("click", (e) => { if (e.target === box) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

    document.addEventListener("click", (e) => {
      const shot = e.target.closest(".shot");
      if (shot) open(shot.dataset.full, shot.dataset.caption);
    });
  }

  // ---------- Section builders ----------
  function renderPurposeIntro(datasets) {
    document.getElementById("purpose-intro").textContent = datasets.intro;
  }

  function renderGraphCards(data, datasets) {
    const wrap = document.getElementById("graph-cards");
    const byId = Object.fromEntries(datasets.datasets.map((d) => [d.id, d]));

    data.graphs.forEach((g) => {
      const ds = byId[g.id];
      wrap.appendChild(
        el("div", { class: "graph-card" }, [
          el("h3", { text: g.name }),
          el("p", { class: "graph-tagline", html: ds ? ds.tagline : "" }),
          el("div", { class: "stats" }, [
            el("div", { class: "stat" }, [
              el("span", { class: "num", text: fmtNum(g.triples) }),
              el("span", { class: "label", text: "triples" }),
            ]),
            el("div", { class: "stat" }, [
              el("span", { class: "num", text: fmtNum(g.entities) }),
              el("span", { class: "label", text: "entities" }),
            ]),
            el("div", { class: "stat" }, [
              el("span", { class: "num", text: fmtNum(g.classes) }),
              el("span", { class: "label", text: "classes" }),
            ]),
          ]),
          ds
            ? el("button", {
                class: "details-toggle",
                type: "button",
                "data-dataset-id": g.id,
                "aria-expanded": "false",
                "aria-controls": "detail-panel",
                text: "How it was built",
              })
            : null,
        ])
      );
    });
  }

  function renderDatasetPanelContent(ds) {
    const panel = ds.panel;
    const content = el("div", {}, [el("h3", { text: panel.heading })]);

    if (panel.paragraphs) {
      panel.paragraphs.forEach((p) => content.appendChild(el("p", { text: p })));
    }

    if (panel.steps) {
      const ol = el("ol", { class: "panel-steps" });
      panel.steps.forEach((s) => {
        ol.appendChild(
          el("li", {}, [el("b", { text: s.title + ". " }), document.createTextNode(s.text)])
        );
      });
      content.appendChild(ol);
    }

    if (panel.note) {
      content.appendChild(el("div", { class: "panel-note", text: panel.note }));
    }

    if (panel.references && panel.references.length) {
      content.appendChild(el("h4", { text: "References" }));
      const ul = el("ul", { class: "panel-refs" });
      panel.references.forEach((r) => {
        ul.appendChild(
          el("li", {}, [el("a", { href: r.url, target: "_blank", rel: "noopener", text: r.label })])
        );
      });
      content.appendChild(ul);
    }

    if (panel.reproduce) {
      content.appendChild(
        el("a", {
          class: "panel-reproduce",
          href: panel.reproduce.url,
          target: "_blank",
          rel: "noopener",
          text: panel.reproduce.label + " ↗",
        })
      );
    }

    return content;
  }

  function initDetailPanels(datasets) {
    const byId = Object.fromEntries(datasets.datasets.map((d) => [d.id, d]));
    const panel = document.getElementById("detail-panel");
    const backdrop = document.getElementById("detail-backdrop");
    const contentWrap = document.getElementById("detail-panel-content");
    const closeBtn = document.getElementById("detail-close");
    let activeBtn = null;

    function allToggles() {
      return Array.from(document.querySelectorAll(".details-toggle"));
    }

    function openFor(btn) {
      const ds = byId[btn.dataset.datasetId];
      if (!ds) return;
      contentWrap.innerHTML = "";
      contentWrap.appendChild(renderDatasetPanelContent(ds));
      panel.classList.add("open");
      backdrop.classList.add("open");
      document.body.classList.add("modal-open");
      panel.setAttribute("aria-hidden", "false");
      allToggles().forEach((b) => b.setAttribute("aria-expanded", String(b === btn)));
      activeBtn = btn;
      closeBtn.focus();
      if (panel.classList.contains("modal-panel") && window.matchMedia("(max-width: 700px)").matches) {
        panel.scrollIntoView({ block: "nearest" });
      } else {
        panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }

    function close() {
      panel.classList.remove("open");
      backdrop.classList.remove("open");
      document.body.classList.remove("modal-open");
      panel.setAttribute("aria-hidden", "true");
      allToggles().forEach((b) => b.setAttribute("aria-expanded", "false"));
      if (activeBtn) activeBtn.focus();
      activeBtn = null;
    }

    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".details-toggle");
      if (!btn) return;
      if (btn === activeBtn) close();
      else openFor(btn);
    });

    backdrop.addEventListener("click", close);
    closeBtn.addEventListener("click", close);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && panel.classList.contains("open")) close();
    });
  }

  function renderComparisonTable(data) {
    const table = document.getElementById("comparison-table");
    const columns = [
      { key: "triples", label: "Triples" },
      { key: "entities", label: "Entities" },
      { key: "classes", label: "Classes" },
      { key: "properties", label: "Properties" },
      { key: "vocabularies", label: "Vocabularies" },
    ];
    table.appendChild(
      el("thead", {}, [
        el("tr", {}, [el("th", { text: "Graph" }), ...columns.map((c) => el("th", { text: c.label }))]),
      ])
    );
    const tbody = el("tbody");
    data.graphs.forEach((g) => {
      tbody.appendChild(
        el("tr", {}, [
          el("td", { class: "row-head", text: g.name }),
          ...columns.map((c) => el("td", { text: fmtNum(g[c.key]) })),
        ])
      );
    });
    table.appendChild(tbody);
  }

  function renderCriteria(data) {
    const grid = document.getElementById("criteria-grid");
    data.criteria.forEach((c, i) => {
      grid.appendChild(
        el("button", {
          class: "criterion-card",
          type: "button",
          "data-key": c.id,
          "aria-expanded": "false",
          "aria-controls": "criteria-panel",
        }, [
          el("span", { class: "num", text: String(i + 1) }),
          el("h3", { text: c.name }),
          el("p", { text: c.description }),
        ])
      );
    });
    document.getElementById("scale-note").textContent = data.scoreScale.note;
  }

  function buildScaleMeterMini(criterion, level) {
    const entry = criterion.scale[level];
    const wrap = el("span", {
      class: "mini-meter",
      title: "Level " + level + " — " + entry.label + ": " + entry.description,
    });
    for (let i = 0; i <= 5; i++) {
      wrap.appendChild(
        el("span", {
          class: "tick" + (i <= level ? " filled" : ""),
          style: "background:" + lerpColor(PALETTE.accentLight, PALETTE.accentDark, i / 5),
        })
      );
    }
    return wrap;
  }

  function buildScaleMeterSplit(criterion, scoreObj) {
    const wrap = el("div", { class: "score-split" });
    Object.entries(scoreObj).forEach(([label, level]) => {
      const row = el("div", { class: "score-split-row" }, [
        el("span", { class: "g-label", text: label }),
        document.createTextNode(String(level)),
      ]);
      if (typeof level === "number") {
        row.appendChild(buildScaleMeterMini(criterion, level));
      }
      wrap.appendChild(row);
    });
    return wrap;
  }

  function buildCriterionPanelContent(criterion) {
    const wrap = el("div", {}, [
      el("h3", { text: criterion.name }),
      el("p", { class: "panel-subtitle", text: criterion.description }),
    ]);

    const bg = el("div", { class: "thermo-bg", "aria-hidden": "true" });
    const fill = el("div", { class: "thermo-fill", "aria-hidden": "true" });
    const notches = el("div", { class: "thermo-notches", "aria-hidden": "true" });
    for (let i = 0; i <= 5; i++) {
      notches.appendChild(el("span", { class: "notch", style: "left:" + (i / 5) * 100 + "%" }));
    }
    const handle = el("button", {
      class: "thermo-handle",
      type: "button",
      role: "slider",
      "aria-valuemin": "0",
      "aria-valuemax": "5",
      "aria-label": criterion.name,
    });
    const track = el("div", { class: "thermo-track" }, [bg, fill, notches, handle]);
    const thermo = el("div", { class: "thermo" }, [track]);
    wrap.appendChild(thermo);

    const tickLabels = el("div", { class: "scale-ticklabels" });
    criterion.scale.forEach((s) => tickLabels.appendChild(el("span", { text: String(s.level) })));
    wrap.appendChild(tickLabels);

    const readout = el("div", { class: "scale-readout" }, [
      el("span", { class: "scale-num" }),
      el("span", { class: "scale-label" }),
      el("p", { class: "scale-desc" }),
    ]);
    wrap.appendChild(readout);

    if (criterion.note) {
      wrap.appendChild(el("div", { class: "panel-note", text: criterion.note }));
    }

    function setLevel(level, animated) {
      level = Math.max(0, Math.min(5, Math.round(level)));
      const entry = criterion.scale[level];
      const pct = (level / 5) * 100;
      track.classList.toggle("dragging", !animated);
      handle.style.left = pct + "%";
      fill.style.clipPath = "inset(0 " + (100 - pct) + "% 0 0)";
      handle.setAttribute("aria-valuenow", String(level));
      handle.setAttribute("aria-valuetext", entry.label);
      readout.querySelector(".scale-num").textContent = String(level);
      readout.querySelector(".scale-label").textContent = entry.label;
      readout.querySelector(".scale-desc").textContent = entry.description;
      readout.style.opacity = "0";
      requestAnimationFrame(() => { readout.style.opacity = "1"; });
    }

    function levelFromClientX(clientX) {
      const rect = track.getBoundingClientRect();
      const ratio = (clientX - rect.left) / rect.width;
      return Math.max(0, Math.min(5, ratio * 5));
    }

    let dragging = false;

    function onPointerDown(e) {
      dragging = true;
      track.classList.add("dragging");
      try { track.setPointerCapture(e.pointerId); } catch (err) {}
      setLevel(levelFromClientX(e.clientX), false);
      handle.focus();
      e.preventDefault();
    }
    function onPointerMove(e) {
      if (!dragging) return;
      setLevel(levelFromClientX(e.clientX), false);
    }
    function onPointerUp(e) {
      if (!dragging) return;
      dragging = false;
      track.classList.remove("dragging");
      try { track.releasePointerCapture(e.pointerId); } catch (err) {}
    }

    track.addEventListener("pointerdown", onPointerDown);
    track.addEventListener("pointermove", onPointerMove);
    track.addEventListener("pointerup", onPointerUp);
    track.addEventListener("pointercancel", onPointerUp);

    handle.addEventListener("keydown", (e) => {
      const current = Number(handle.getAttribute("aria-valuenow"));
      if (e.key === "ArrowRight" || e.key === "ArrowUp") { setLevel(current + 1, true); e.preventDefault(); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setLevel(current - 1, true); e.preventDefault(); }
      else if (e.key === "Home") { setLevel(0, true); e.preventDefault(); }
      else if (e.key === "End") { setLevel(5, true); e.preventDefault(); }
    });

    setLevel(5, true);
    return wrap;
  }

  function initCriteriaPanel(data) {
    const byId = Object.fromEntries(data.criteria.map((c) => [c.id, c]));
    const panel = document.getElementById("criteria-panel");
    const backdrop = document.getElementById("criteria-backdrop");
    const contentWrap = document.getElementById("criteria-panel-content");
    const closeBtn = document.getElementById("criteria-panel-close");
    let activeBtn = null;

    function allToggles() {
      return Array.from(document.querySelectorAll(".criterion-card"));
    }

    function openFor(btn) {
      const c = byId[btn.dataset.key];
      if (!c) return;
      contentWrap.innerHTML = "";
      contentWrap.appendChild(buildCriterionPanelContent(c));
      panel.classList.add("open");
      backdrop.classList.add("open");
      document.body.classList.add("modal-open");
      panel.setAttribute("aria-hidden", "false");
      allToggles().forEach((b) => b.setAttribute("aria-expanded", String(b === btn)));
      activeBtn = btn;
      closeBtn.focus();
    }

    function close() {
      panel.classList.remove("open");
      backdrop.classList.remove("open");
      document.body.classList.remove("modal-open");
      panel.setAttribute("aria-hidden", "true");
      allToggles().forEach((b) => b.setAttribute("aria-expanded", "false"));
      if (activeBtn) activeBtn.focus();
      activeBtn = null;
    }

    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".criterion-card");
      if (!btn) return;
      if (btn === activeBtn) close();
      else openFor(btn);
    });

    backdrop.addEventListener("click", close);
    closeBtn.addEventListener("click", close);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && panel.classList.contains("open")) close();
    });
  }

  function buildToolDiveContent(tool) {
    const wrap = el("div", {}, [
      el("h3", { text: tool.name }),
      el("p", { class: "panel-subtitle", text: tool.description }),
    ]);
    if (tool.deepDive) {
      if (typeof tool.deepDive === "string") {
        wrap.appendChild(el("p", { text: tool.deepDive }));
      } else if (Array.isArray(tool.deepDive)) {
        tool.deepDive.forEach((p) => wrap.appendChild(el("p", { text: p })));
      }
    } else {
      wrap.appendChild(
        el("div", {
          class: "panel-note",
          text: "A fuller write-up for " + tool.name + " will go here once the final evaluation is in.",
        })
      );
    }
    return wrap;
  }

  function initToolDivePanel(data) {
    const byId = Object.fromEntries(data.tools.map((t) => [t.id, t]));
    const panel = document.getElementById("tooldive-panel");
    const backdrop = document.getElementById("tooldive-backdrop");
    const contentWrap = document.getElementById("tooldive-panel-content");
    const closeBtn = document.getElementById("tooldive-close");
    let activeBtn = null;

    function allToggles() {
      return Array.from(document.querySelectorAll(".tool-learnmore"));
    }

    function openFor(btn) {
      const tool = byId[btn.dataset.toolId];
      if (!tool) return;
      contentWrap.innerHTML = "";
      contentWrap.appendChild(buildToolDiveContent(tool));
      panel.classList.add("open");
      backdrop.classList.add("open");
      document.body.classList.add("popup-open");
      panel.setAttribute("aria-hidden", "false");
      allToggles().forEach((b) => b.setAttribute("aria-expanded", String(b === btn)));
      activeBtn = btn;
      closeBtn.focus();
    }

    function close() {
      panel.classList.remove("open");
      backdrop.classList.remove("open");
      document.body.classList.remove("popup-open");
      panel.setAttribute("aria-hidden", "true");
      allToggles().forEach((b) => b.setAttribute("aria-expanded", "false"));
      if (activeBtn) activeBtn.focus();
      activeBtn = null;
    }

    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".tool-learnmore");
      if (!btn) return;
      if (btn === activeBtn) close();
      else openFor(btn);
    });

    backdrop.addEventListener("click", close);
    closeBtn.addEventListener("click", close);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && panel.classList.contains("open")) close();
    });
  }

  function renderToolPills(data) {
    const wrap = document.getElementById("tool-pills");
    data.tools.forEach((t) => {
      wrap.appendChild(
        el("a", { class: "tool-pill", href: "#tool-" + t.id }, [
          el("span", { class: "dot", style: `background:${t.color}` }),
          document.createTextNode(t.name),
        ])
      );
    });
  }

  function scoresArray(tool, criteria) {
    return criteria.map((c) => scoreNumeric(tool.scores[c.id]));
  }

  function hasPlaceholderScores(scores) {
    return scores.some((s) => s === null || s === undefined);
  }

  function buildRadarChart(ctx, labels, scores, color) {
    return new Chart(ctx, {
      type: "radar",
      data: {
        labels,
        datasets: [{
          data: scores.map((s) => s ?? 0),
          borderColor: color,
          backgroundColor: rgba(color, 0.18),
          pointBackgroundColor: color,
          pointRadius: 3,
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          r: {
            min: 0, max: 5, ticks: { stepSize: 1, backdropColor: "transparent", color: PALETTE.accentDark },
            angleLines: { color: PALETTE.accentLight },
            grid: { color: PALETTE.accentLight },
            pointLabels: { color: PALETTE.accentDark, font: { size: 11 } },
          },
        },
      },
    });
  }

  function buildBarChart(ctx, labels, scores, color) {
    return new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          data: scores.map((s) => s ?? 0),
          backgroundColor: color,
          borderRadius: 5,
          maxBarThickness: 22,
        }],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { min: 0, max: 5, ticks: { stepSize: 1, color: PALETTE.accentDark }, grid: { color: PALETTE.accentLight } },
          y: { ticks: { color: PALETTE.accentDark }, grid: { display: false } },
        },
      },
    });
  }

  function renderObservations(tool, criterion) {
    const obs = tool.observations[criterion.id];
    const wrap = el("div", {});
    if (obs && typeof obs === "object") {
      Object.keys(obs).forEach((label) => {
        wrap.appendChild(
          el("span", { class: "obs-graph" }, [
            el("b", { text: label + ": " }),
            document.createTextNode(obs[label]),
          ])
        );
      });
    } else {
      wrap.appendChild(document.createTextNode(obs ?? "TBD"));
    }
    return wrap;
  }

  function buildCarousel(tool) {
    const shots = tool.screenshots;
    let index = 0;

    const img = el("img", { class: "carousel-img shot", alt: shots[0].caption, loading: "lazy" });
    const caption = el("p", { class: "carousel-caption" });
    const dotsWrap = el("div", { class: "carousel-dots" });
    const dots = shots.map((_, i) => {
      const dot = el("button", { class: "carousel-dot", type: "button", "aria-label": "Screenshot " + (i + 1) });
      dotsWrap.appendChild(dot);
      return dot;
    });

    function show(i) {
      index = (i + shots.length) % shots.length;
      const shot = shots[index];
      img.src = shot.src;
      img.alt = shot.caption;
      img.dataset.full = shot.src;
      img.dataset.caption = shot.caption;
      caption.textContent = shot.caption;
      dots.forEach((d, di) => d.classList.toggle("active", di === index));
    }

    const prevBtn = el("button", { class: "carousel-nav prev", type: "button", "aria-label": "Previous screenshot", text: "‹" });
    const nextBtn = el("button", { class: "carousel-nav next", type: "button", "aria-label": "Next screenshot", text: "›" });
    prevBtn.addEventListener("click", () => show(index - 1));
    nextBtn.addEventListener("click", () => show(index + 1));
    dots.forEach((dot, i) => dot.addEventListener("click", () => show(i)));

    const frame = el("div", { class: "carousel-frame" }, [prevBtn, img, nextBtn]);
    const wrap = el("div", { class: "carousel" }, [
      frame,
      caption,
      shots.length > 1 ? dotsWrap : null,
    ]);

    if (shots.length <= 1) {
      prevBtn.style.display = "none";
      nextBtn.style.display = "none";
    }

    show(0);
    return wrap;
  }

  function renderToolBlocks(data) {
    const container = document.getElementById("tool-blocks");
    const shortLabels = data.criteria.map((c) => c.short);

    data.tools.forEach((tool) => {
      const scores = scoresArray(tool, data.criteria);
      const placeholder = hasPlaceholderScores(scores);

      const block = el("div", { class: "tool-block", id: "tool-" + tool.id, style: `--tool-color:${tool.color}` });

      block.appendChild(
        el("div", { class: "tool-header" }, [
          el("div", { class: "tool-name-row" }, [
            el("h3", { text: tool.name }),
            el("span", { class: "badge", text: tool.outputType }),
          ]),
          el("p", { class: "tool-desc", text: tool.description }),
          el("a", { class: "tool-repo-link", href: tool.repo, target: "_blank", rel: "noopener", text: "Repository ↗" }),
        ])
      );

      if (placeholder) {
        block.appendChild(el("span", { class: "placeholder-note", text: "Scores shown are placeholders (TBD)" }));
      }

      const chartsWrap = el("div", { class: "tool-charts" });
      const radarCard = el("div", { class: "chart-card" }, [el("h4", { text: "Radar — seven criteria" }), el("canvas")]);
      const barCard = el("div", { class: "chart-card" }, [el("h4", { text: "Scores at a glance" }), el("canvas")]);
      chartsWrap.appendChild(radarCard);
      chartsWrap.appendChild(barCard);
      block.appendChild(chartsWrap);

      const table = el("table", { class: "score-table" });
      table.appendChild(
        el("thead", {}, [
          el("tr", {}, [
            el("th", { text: "Criterion" }),
            el("th", { text: "Score" }),
            el("th", { text: "Observations" }),
          ]),
        ])
      );
      const tbody = el("tbody");
      data.criteria.forEach((c) => {
        const score = tool.scores[c.id];
        const scoreCell = el("td", { class: "score-cell" });
        if (score !== null && typeof score === "object") {
          scoreCell.appendChild(buildScaleMeterSplit(c, score));
        } else {
          scoreCell.appendChild(document.createTextNode(fmtScore(score)));
          if (score !== null && score !== undefined && c.scale) {
            scoreCell.appendChild(buildScaleMeterMini(c, score));
          }
        }
        tbody.appendChild(
          el("tr", {}, [
            el("td", { class: "crit-cell", text: c.name }),
            scoreCell,
            el("td", { class: "obs-cell" }, [renderObservations(tool, c)]),
          ])
        );
      });
      table.appendChild(tbody);
      block.appendChild(el("div", { class: "score-table-wrap" }, [table]));

      if (tool.screenshots && tool.screenshots.length) {
        block.appendChild(buildCarousel(tool));
      }

      const summaryWrap = el("div", { class: "tool-summary" }, [
        el("h4", { text: "Summary" }),
        el("div", { class: "summary-grid" }, [
          el("div", { class: "summary-item summary-strengths" }, [
            el("span", { class: "summary-label", text: "Strongest points" }),
            el("p", { text: tool.summary ? tool.summary.strengths : "TBD" }),
          ]),
          el("div", { class: "summary-item summary-weaknesses" }, [
            el("span", { class: "summary-label", text: "Weakest points" }),
            el("p", { text: tool.summary ? tool.summary.weaknesses : "TBD" }),
          ]),
          el("div", { class: "summary-item summary-recommended" }, [
            el("span", { class: "summary-label", text: "Recommended for" }),
            el("p", { text: tool.summary ? tool.summary.recommendedFor : "TBD" }),
          ]),
        ]),
        el("button", {
          class: "tool-learnmore",
          type: "button",
          "data-tool-id": tool.id,
          "aria-expanded": "false",
          "aria-controls": "tooldive-panel",
          text: "Learn more",
        }),
      ]);
      block.appendChild(summaryWrap);

      container.appendChild(block);

      const radarCtx = radarCard.querySelector("canvas").getContext("2d");
      const barCtx = barCard.querySelector("canvas").getContext("2d");
      buildRadarChart(radarCtx, shortLabels, scores, tool.color);
      buildBarChart(barCtx, shortLabels, scores, tool.color);
    });
  }

  function renderOverallRadar(data) {
    const ctx = document.getElementById("chart-overall-radar").getContext("2d");
    const labels = data.criteria.map((c) => c.short);
    new Chart(ctx, {
      type: "radar",
      data: {
        labels,
        datasets: data.tools.map((tool) => ({
          label: tool.name,
          data: scoresArray(tool, data.criteria).map((s) => s ?? 0),
          borderColor: tool.color,
          backgroundColor: rgba(tool.color, 0.08),
          pointBackgroundColor: tool.color,
          borderWidth: 2,
          pointRadius: 2,
        })),
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: PALETTE.accentDark, usePointStyle: true, font: { size: 15 }, padding: 16 },
          },
        },
        scales: {
          r: {
            min: 0, max: 5, ticks: { stepSize: 1, backdropColor: "transparent", color: PALETTE.accentDark },
            angleLines: { color: PALETTE.accentLight },
            grid: { color: PALETTE.accentLight },
            pointLabels: { color: PALETTE.accentDark, font: { size: 16 } },
          },
        },
      },
    });
  }

  function renderHeatmap(data) {
    const table = document.getElementById("heatmap-table");
    const thead = el("thead", {}, [
      el("tr", {}, [
        el("th", { class: "row-head", text: "Tool" }),
        ...data.criteria.map((c) => el("th", { text: c.short })),
      ]),
    ]);
    table.appendChild(thead);

    const tbody = el("tbody");
    data.tools.forEach((tool) => {
      const row = el("tr", {}, [el("td", { class: "row-head", text: tool.name })]);
      data.criteria.forEach((c) => {
        const score = tool.scores[c.id];
        const numeric = scoreNumeric(score);
        let cell;
        if (numeric === null) {
          cell = el("td", { text: "–", style: `background:${PALETTE.bg}; color:${PALETTE.accentDark}; opacity:0.5` });
        } else {
          const t = numeric / 5;
          const bg = lerpColor(PALETTE.bgAlt, PALETTE.accentDark, t);
          const color = t > 0.55 ? "#fbfeff" : PALETTE.accentDark;
          const label = typeof score === "object" ? Object.values(score).join(" / ") : String(score);
          cell = el("td", { text: label, style: `background:${bg}; color:${color}` });
          if (typeof score === "object") cell.title = Object.entries(score).map(([k, v]) => k + ": " + v).join(", ");
        }
        row.appendChild(cell);
      });
      tbody.appendChild(row);
    });
    table.appendChild(tbody);

    document.getElementById("heatmap-note").textContent =
      "Each cell is a score from 0 to 5 — darker means higher. Views is the one criterion scored per test graph rather than once per tool: the two numbers shown are the score on CHAD-KG and on the OpenCitations Index subset, in that order (hover a cell for the full breakdown). A dash means the criterion was not scored for that tool.";
  }

  function renderKeyPoints(data) {
    const ul = document.getElementById("key-points");
    data.keyPoints.forEach((p) => ul.appendChild(el("li", { text: p })));
  }

  // A browsable deck: active card on top, the next two peek out behind it,
  // older ones wait invisibly further back. Click a peeking card, drag the
  // top one, use the arrow buttons/dots, or the left/right keys to browse.
  function renderRecommendations(data) {
    const root = document.getElementById("recommendations");
    const toolsById = Object.fromEntries(data.tools.map((t) => [t.id, t]));
    const n = data.recommendations.length;
    if (!n) return;
    let active = 0;

    const stack = el("div", { class: "rec-deck-stack", role: "group", "aria-label": "Recommendations, one tool per project profile" });

    const cards = data.recommendations.map((r) => {
      const tool = toolsById[r.toolId];
      let text = r.recommendation;
      if (tool && text.startsWith(tool.name + ":")) {
        text = text.slice(tool.name.length + 1).trim();
      }
      const card = el("div", { class: "rec-card" }, [
        tool ? el("span", { class: "tool-name", text: tool.name }) : null,
        el("span", { class: "profile", text: r.profile }),
        el("p", { class: "rec", text }),
      ]);
      if (tool) card.style.setProperty("--rec-color", tool.color);
      stack.appendChild(card);
      return card;
    });

    const prevBtn = el("button", { class: "deck-nav", type: "button", "aria-label": "Previous recommendation", text: "‹" });
    const nextBtn = el("button", { class: "deck-nav", type: "button", "aria-label": "Next recommendation", text: "›" });
    const dotsWrap = el("div", { class: "deck-dots" });
    const dots = data.recommendations.map((r, i) => {
      const tool = toolsById[r.toolId];
      const dot = el("button", { class: "deck-dot", type: "button", "aria-label": "Recommendation " + (i + 1) });
      if (tool) dot.style.setProperty("--rec-active-color", tool.color);
      dot.addEventListener("click", () => show(i));
      dotsWrap.appendChild(dot);
      return dot;
    });

    function show(i) {
      active = ((i % n) + n) % n;
      cards.forEach((card, idx) => {
        const rel = (idx - active + n) % n;
        card.classList.remove("pos-0", "pos-1", "pos-2", "pos-back");
        card.classList.add(rel === 0 ? "pos-0" : rel === 1 ? "pos-1" : rel === 2 ? "pos-2" : "pos-back");
        card.setAttribute("aria-hidden", rel === 0 ? "false" : "true");
      });
      dots.forEach((d, di) => d.classList.toggle("active", di === active));
    }

    cards.forEach((card, i) => {
      card.addEventListener("click", () => {
        if (card.classList.contains("pos-1") || card.classList.contains("pos-2")) show(i);
      });
    });

    prevBtn.addEventListener("click", () => show(active - 1));
    nextBtn.addEventListener("click", () => show(active + 1));

    let dragging = false, startX = 0, dragCard = null;
    stack.addEventListener("pointerdown", (e) => {
      const top = cards[active];
      if (e.target !== top && !top.contains(e.target)) return;
      dragging = true;
      startX = e.clientX;
      dragCard = top;
      dragCard.classList.add("dragging");
      try { stack.setPointerCapture(e.pointerId); } catch (err) {}
    });
    stack.addEventListener("pointermove", (e) => {
      if (!dragging || !dragCard) return;
      const dx = e.clientX - startX;
      dragCard.style.transform = `translate(${dx}px, 0) rotate(${dx / 20}deg)`;
    });
    function endDrag(e) {
      if (!dragging || !dragCard) return;
      dragging = false;
      const dx = e.clientX - startX;
      dragCard.classList.remove("dragging");
      dragCard.style.transform = "";
      dragCard = null;
      if (dx > 50) show(active - 1);
      else if (dx < -50) show(active + 1);
    }
    stack.addEventListener("pointerup", endDrag);
    stack.addEventListener("pointercancel", endDrag);

    root.setAttribute("tabindex", "0");
    root.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { show(active - 1); e.preventDefault(); }
      else if (e.key === "ArrowRight") { show(active + 1); e.preventDefault(); }
    });

    root.appendChild(el("div", { class: "rec-deck-row" }, [prevBtn, stack, nextBtn]));
    root.appendChild(dotsWrap);
    root.appendChild(el("p", { class: "deck-hint", text: "Drag the top card, click a peeking one, or use ‹ › to browse." }));

    show(0);
  }

  // ---------- Boot ----------
  document.addEventListener("DOMContentLoaded", () => {
    initNav();
    initLightbox();

    Promise.all([
      fetch("data/tools.json").then((r) => {
        if (!r.ok) throw new Error("tools.json: HTTP " + r.status);
        return r.json();
      }),
      fetch("data/datasets.json").then((r) => {
        if (!r.ok) throw new Error("datasets.json: HTTP " + r.status);
        return r.json();
      }),
      fetch("data/criteria.json").then((r) => {
        if (!r.ok) throw new Error("criteria.json: HTTP " + r.status);
        return r.json();
      }),
    ])
      .then(([data, datasets, criteriaData]) => {
        data.criteria = criteriaData.criteria;
        renderPurposeIntro(datasets);
        renderGraphCards(data, datasets);
        initDetailPanels(datasets);
        renderComparisonTable(data);
        renderCriteria(data);
        initCriteriaPanel(data);
        renderToolPills(data);
        renderToolBlocks(data);
        initToolDivePanel(data);
        renderOverallRadar(data);
        renderHeatmap(data);
        renderKeyPoints(data);
        renderRecommendations(data);
      })
      .catch((err) => {
        console.error(err);
        document.getElementById("tool-blocks").textContent =
          "Could not load data/tools.json. If you opened this file directly (file://), serve the docs/ folder with a local web server instead.";
      });
  });
})();
