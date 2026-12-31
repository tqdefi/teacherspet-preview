(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const BLUE = "#2260AB", DEEP = "#1B4E82", PURPLE = "#5B3FA6", RED = "#B93E33", DARKRED = "#9E2F25", INK = "#3B2A2E";

  // Anchors are copied from assets/img/mastery/decorations.json.
  const decoData = JSON.parse(document.getElementById("mastery-decoration-data").textContent);
  const decos = Object.fromEntries(decoData.map(d => [d.id, d]));
  const cache = {};

  function num(s) { return parseFloat(s); }
  function attrs(e, a) {
    for (const k in a) e.setAttribute(k, a[k]);
    return e;
  }

  function read(fig) {
    return [...fig.querySelectorAll(".chart-table tbody tr")].map(tr => ({
      name: tr.querySelector("th").textContent.trim(),
      cells: [...tr.querySelectorAll("td")].map(td => td.firstChild ? td.firstChild.textContent.trim() : td.textContent.trim())
    }));
  }

  function init(fig) {
    const svg = fig.querySelector("svg.mastery-svg");
    if (!svg) return;
    const id = svg.querySelector("title").id.replace(/-t$/, "");
    const rows = read(fig);
    const heads = [...fig.querySelectorAll(".chart-table thead th")].slice(1).map(th => th.textContent.trim());
    const stage = document.createElement("div");
    stage.className = "chart-stage";
    svg.before(stage);
    stage.append(svg);
    let last = "";

    function render() {
      const W = Math.round(stage.clientWidth);
      if (!W) return;
      const mobile = window.matchMedia("(max-width: 480px)").matches;
      const key = W + ":" + mobile;
      if (key === last) return;
      last = key;

      const title = svg.querySelector("title"), desc = svg.querySelector("desc");
      svg.replaceChildren(title, desc);
      stage.querySelectorAll(".chart-deco, .chart-foreground").forEach(n => n.remove());

      const wide = W >= 850;
      const F = W >= 1000 ? 21 : wide ? 17 : W >= 500 ? 15 : 13;
      let H = 400;
      const placed = [];

      function el(tag, a, parent) {
        const e = document.createElementNS(NS, tag);
        attrs(e, a);
        (parent || svg).append(e);
        return e;
      }
      function text(x, y, value, o = {}) {
        const e = el("text", {
          x: x, y: y,
          "text-anchor": o.anchor || "middle",
          "class": o.axis ? "svg-axis" : "svg-label",
          fill: o.fill || INK
        });
        e.textContent = String(value);
        e.style.fontSize = (o.size || F) + "px";
        e.style.fontWeight = o.weight || "700";
        return e;
      }
      const canvas = cache.canvas || (cache.canvas = document.createElement("canvas"));
      const ctx = canvas.getContext("2d");
      function tw(value, size = F) {
        ctx.font = "800 " + size + "px Nunito, Arial, sans-serif";
        return ctx.measureText(String(value)).width + 2;
      }
      function rect(x, y, w, h, fill, extra = {}) {
        return el("rect", Object.assign({ x, y, width: Math.max(0, w), height: Math.max(0, h), fill }, extra));
      }
      function line(x1, y1, x2, y2, extra = {}) {
        return el("line", Object.assign({ x1, y1, x2, y2, stroke: "#4A2A24", "stroke-opacity": .16, "stroke-dasharray": "3 3" }, extra));
      }
      function marker(x, y, color, shape) {
        const common = { fill: color, stroke: "#fff", "stroke-width": 1.5 };
        if (shape === "square") return el("rect", Object.assign({ x: x - 4.5, y: y - 4.5, width: 9, height: 9 }, common));
        if (shape === "diamond") return el("polygon", Object.assign({ points: [x, y - 6, x + 6, y, x, y + 6, x - 6, y].join(",") }, common));
        return el("circle", Object.assign({ cx: x, cy: y, r: 5 }, common));
      }
      function hatch(name) {
        const defs = el("defs");
        const p = el("pattern", { id: name, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
        el("rect", { width: 7, height: 7, fill: "#C44536" }, p);
        el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "#fff", "stroke-opacity": .28, "stroke-width": 2 }, p);
        return "url(#" + name + ")";
      }

      function size(did, scale = 1) {
        const d = decos[did];
        const height = (mobile ? 76 : W < 500 ? 120 : W < 850 ? 152 : 188) * scale;
        return { w: height * d.width / d.height, h: height };
      }

      // Position the decoration using the rendered element's actual SVG geometry.
      function decorate(did, target, at, scale = 1, extra = {}) {
        const d = decos[did];
        const s = size(did, scale);
        let elx, ely;
        if (typeof at === "function") return; 
        const p = targetPoint(target, at);
        elx = p.x; ely = p.y;
        const ax = d.anchorPx.x / d.width, ay = d.anchorPx.y / d.height;
        const x = elx - s.w * ax, y = ely - s.h * ay;

        const pic = document.createElement("picture");
        pic.className = "chart-deco chart-deco--anchored";
        pic.setAttribute("aria-hidden", "true");
        pic.setAttribute("data-art-slot", "");
        pic.dataset.decoration = did;
        pic.dataset.anchorX = elx.toFixed(2);
        pic.dataset.anchorY = ely.toFixed(2);
        const source = document.createElement("source");
        source.type = "image/webp";
        source.srcset = "../assets/img/mastery/" + d.webp + (d.version || "") +
          (d.webp2x ? " 1x, ../assets/img/mastery/" + d.webp2x + (d.version || "") + " 2x" : "");
        const img = document.createElement("img");
        if (d.png2x) {
          img.srcset = "../assets/img/mastery/" + d.png + (d.version || "") + " 1x, ../assets/img/mastery/" + d.png2x + (d.version || "") + " 2x";
        }
        img.src = "../assets/img/mastery/" + d.png + (d.version || "");
        img.alt = "";
        img.width = d.width;
        img.height = d.height;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("error", () => { pic.hidden = true; }, { once: true });
        pic.append(source, img);
        placed.push({ pic, x, y, w: s.w, h: s.h, id: did });
        return { x, y, w: s.w, h: s.h };
      }

      function targetPoint(target, at) {
        const b = target.getBBox();
        if (at === "top") return { x: b.x + b.width / 2, y: b.y };
        if (at === "bottom") return { x: b.x + b.width / 2, y: b.y + b.height };
        if (at === "center") return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        if (Array.isArray(at)) return { x: b.x + b.width * at[0], y: b.y + b.height * at[1] };
        if (at && at.segment !== undefined) {
          const p = target.getPointAtLength(at.length);
          return { x: p.x, y: p.y };
        }
        throw new Error("Unknown decoration position");
      }

      function finish() {
        svg.setAttribute("viewBox", "0 0 " + W + " " + H);
        for (const p of placed) {
          Object.assign(p.pic.style, {
            left: (p.x / W * 100) + "%",
            top: (p.y / H * 100) + "%",
            width: (p.w / W * 100) + "%",
            height: (p.h / H * 100) + "%"
          });
          stage.append(p.pic);
        }
      }

      function background(L, T, R, B) {
        const r = rect(L, T, R - L, B - T, "#FBF6EC", { rx: 8, stroke: "#4A2A24", "stroke-opacity": .14 });
        return r;
      }

      if (id === "chart-read-trend" || id === "chart-math-trend") {
        const reading = id === "chart-read-trend";
        const years = heads.map(Number);
        const styles = [
          { c: BLUE, dash: "", shape: "circle" },
          { c: PURPLE, dash: "7 4", shape: "square" },
          { c: RED, dash: "2 4", shape: "diamond" }
        ];
        const series = rows.map((r, i) => ({
          grade: r.name.replace("Grade ", ""),
          ...styles[i],
          pts: r.cells.map((v, j) => ({ year: years[j], v: num(v) })).filter(p => !Number.isNaN(p.v))
        }));

        const ds = size(reading ? "mailmoji-peak-flag" : "mailmoji-line-climb", reading ? 1 : .95);
        const endW = Math.max(...series.flatMap(s => {
          const p = s.pts[s.pts.length - 1];
          return [tw("G" + s.grade + ": " + p.v + "%")];
        }));
        const compactEnd = false;
        const L = tw("40%") + 12;
        let R = W - (compactEnd ? Math.max(tw("G12:"), tw("39%")) : endW) - 12;
        const labelStart = R + 9;
        const ph = mobile ? 245 : wide ? 340 : 290;
        // Reserve only the space the flag needs above its actual high point.
        const readingPeak = Math.max(...series[2].pts.slice(1).map(p => p.v));
        const T = reading ? Math.max(20, Math.ceil(6 + ds.h * decos["mailmoji-peak-flag"].anchorPx.y / decos["mailmoji-peak-flag"].height - ph * (1 - (readingPeak - 20) / 20))) : 20;
        const B = T + ph;
        const ymin = 20, ymax = reading ? 40 : 49;
        const x0 = reading ? L : L + 4;
        // Reading's highest point is the first value; inset the series so the flag fits.
        const start = L + 8;
        if (!reading) {
          // Keep the larger climber on the final rising segment without covering end labels.
          const span = years[years.length - 1] - years[0];
          const frac = ((years[years.length - 2] + years[years.length - 1]) / 2 - years[0]) / span;
          const rightPart = ds.w * (1 - decos["mailmoji-line-climb"].anchorPx.x / decos["mailmoji-line-climb"].width);
          const maxEnd = start + (labelStart - 7 - rightPart - start) / frac;
          if (maxEnd < R - 4) R = Math.floor(maxEnd + 4);
        }
        const end = R - 4;
        const X = y => start + (y - years[0]) / (years[years.length - 1] - years[0]) * (end - start);
        const Y = v => B - (v - ymin) / (ymax - ymin) * ph;

        background(L, T, R + 2, B);
        for (const t of [20, 30, 40]) {
          if (t > ymax) continue;
          const yy = Y(t);
          line(L, yy, R + 2, yy);
          text(L - 7, yy + F * .35, t + "%", { anchor: "end", axis: true });
        }
        const minGap = Math.min(...years.slice(1).map((y, i) => X(y) - X(years[i])));
        const stagger = minGap < tw("2024") + 5;
        years.forEach((y, i) => {
          line(X(y), B, X(y), B + 5, { "stroke-dasharray": "none", "stroke-opacity": .4 });
          let xx = X(y);
          const half = tw(y) / 2;
          xx = Math.max(half + 1, Math.min(W - half - 1, xx));
          text(xx, B + F + 10 + (stagger && i % 2 ? F + 6 : 0), y, { axis: true });
        });

        const paths = [], points = [];
        series.forEach((s, i) => {
          paths[i] = el("path", {
            d: s.pts.map((p, j) => (j ? "L" : "M") + X(p.year).toFixed(2) + "," + Y(p.v).toFixed(2)).join(" "),
            fill: "none", stroke: s.c, "stroke-width": 3,
            "stroke-linecap": "round", "stroke-linejoin": "round",
            "stroke-dasharray": s.dash || "none"
          });
          points[i] = s.pts.map(p => {
            const m = marker(X(p.year), Y(p.v), s.c, s.shape);
            m.setAttribute("data-value", p.v);
            return m;
          });
        });

        const ends = series.map(s => {
          const p = s.pts[s.pts.length - 1];
          return { s, p, y: Y(p.v) };
        }).sort((a, b) => a.y - b.y);
        const sep = F + 8;
        // Spread nearby end labels while keeping them close to their series.
        const original = ends.map(e => e.y);
        for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + sep);
        const shift = ends.reduce((sum, e, i) => sum + e.y - original[i], 0) / ends.length;
        ends.forEach(e => e.y -= shift);
        for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + sep);
        ends.forEach(e => {
          const color = e.s.c === BLUE ? DEEP : e.s.c === RED ? DARKRED : PURPLE;
          if (Math.abs(e.y - Y(e.p.v)) > 3) line(end + 5, Y(e.p.v), labelStart - 4, e.y, { stroke: color, "stroke-opacity": .45, "stroke-dasharray": "none" });
          if (compactEnd) {
            text(R + 8, e.y - 2, "G" + e.s.grade + ":", { anchor: "start", fill: color });
            text(R + 8, e.y + F - 1, e.p.v + "%", { anchor: "start", fill: color });
          } else {
            text(labelStart, e.y + F * .35, "G" + e.s.grade + ": " + e.p.v + "%", { anchor: "start", fill: color });
          }
        });

        if (reading) {
          let best = null;
          // Use the highest overall point away from the left edge: Grade 12 in 2015.
          // Grade 12 is the uppermost series, so the flag stays above the other lines.
          const grade12 = series[2];
          const targetIndex = grade12.pts.findIndex((p, j) => j > 0 && p.v === Math.max(...grade12.pts.slice(1).map(q => q.v)));
          best = { p: grade12.pts[targetIndex], m: points[2][targetIndex] };
          decorate("mailmoji-peak-flag", best.m, "center");
        } else {
          // Grade 4 math rose from 2022 to 2024, the clearest recent recovery.
          const i = 0, j = series[i].pts.length - 2;
          const a = series[i].pts[j], b = series[i].pts[j + 1];
          let length = 0;
          for (let k = 0; k < j; k++) {
            const p = series[i].pts[k], q = series[i].pts[k + 1];
            length += Math.hypot(X(q.year) - X(p.year), Y(q.v) - Y(p.v));
          }
          length += Math.hypot(X(b.year) - X(a.year), Y(b.v) - Y(a.v)) / 2;
          decorate("mailmoji-line-climb", paths[i], { segment: j, length }, .95);
        }
        H = B + F + 22 + (stagger ? F + 6 : 0);
      }

      else if (id === "chart-stacked") {
        const hp = hatch("hatch-bb");
        const ds = size("monster-bar-peek");
        // Reserve the space above the bar occupied by the current artwork.
        const peekAnchor = decos["monster-bar-peek"].anchorPx.y / decos["monster-bar-peek"].height;
        const peekBelow = Math.max(0, 1 - peekAnchor);
        const narrow = W < 680;
        const labelW = narrow ? 0 : Math.ceil(Math.max(...rows.map(r => tw(r.name + " (" + r.cells[0] + ")"))) + 18);
        const L = narrow ? 12 : labelW;
        const R = W - (narrow ? 18 : 24);
        const pw = R - L;
        const T = narrow ? 8 : Math.round(ds.h * peekAnchor + 12);
        let y = T;

        const ticks = pw < 300 ? [0, 50, 100] : [0, 25, 50, 75, 100];
        // Place the peeking monster over the first horizontal bar.
        // Its values remain inside that bar, below the monster's paws.
        const first = rows[0];
        const barH = Math.max(30, F + 14);
        const firstTarget = el("g");
        // Render rows top to bottom.
        rows.forEach((r, i) => {
          const bb = num(r.cells[1]), basic = num(r.cells[2]), ap = num(r.cells[3]);
          const name = r.name + (r.name.startsWith("Writing") ? "*" : "") + " (" + r.cells[0] + ")";
          if (narrow) {
            text(L, y + F, name, { anchor: "start", fill: INK, weight: "800" });
            y += F + 8;
            if (i === 0) y += Math.ceil(ds.h * peekAnchor + 4);
          } else {
            text(L - 12, y + barH / 2 + F * .35, name, { anchor: "end", fill: INK, weight: "800" });
          }
          const vals = [bb, basic, ap];
          const fills = [hp, "#E9DFC9", BLUE];
          let x = L;
          const bars = [];
          const thisH = i === 0 ? barH + Math.ceil(ds.h * peekBelow) : barH;
          vals.forEach((v, j) => {
            const w = pw * v / 100;
            bars.push(rect(x, y, w, thisH, fills[j], { rx: j === 1 ? 0 : 3, stroke: j === 1 ? "#4A2A24" : "none", "stroke-opacity": .16 }));
            const label = v + "%";
            if (tw(label) <= w - 4) {
              text(x + w / 2, y + (i === 0 ? thisH - F * .35 - 4 : barH / 2 + F * .35), label, { fill: j === 1 ? INK : "#FFFFFF", weight: "800" });
            } else {
              // Very narrow segments: show the value directly beneath the bar.
              text(Math.min(R - tw(label) / 2, Math.max(L + tw(label) / 2, x + w / 2)), y + barH + F + 3, label, { fill: INK });
            }
            x += w;
          });
          if (i === 0) {
            // Attach to the top-center of the first bar's middle segment.
            decorate("monster-bar-peek", bars[1], "top");
          }
          const overflowLabel = vals.some(v => tw(v + "%") > pw * v / 100 - 4);
          y += (i === 0 ? barH + Math.ceil(ds.h * peekBelow) : barH) + (overflowLabel ? F + 8 : 0) + (narrow ? 18 : 12);
        });

        // Percentage axis underneath the bars leaves the top free for the decoration.
        const axisY = y - 2;
        ticks.forEach(t => {
          text(L + pw * t / 100, axisY + F + 5, t + "%", { axis: true, anchor: t === 0 ? "start" : t === 100 ? "end" : "middle" });
        });
        firstTarget.remove();
        H = axisY + F + 16;
      }

      else if (id === "chart-gap") {
        const ds = size("mailmoji-monster-highfive");
        const L = tw("270") + 14;
        const showSide = W >= 800;
        const sideW = showSide ? tw("90th pct") + 14 : 18;
        const R = W - sideW;
        const ph = mobile ? 280 : wide ? 420 : 330;
        const ymin = 140, ymax = 285;
        const milestoneValue = num(rows[1].cells[1]);
        const hf = decos["mailmoji-monster-highfive"];
        const T = Math.max(30, Math.ceil(8 + ds.h * hf.anchorPx.y / hf.height - ph * (ymax - milestoneValue) / (ymax - ymin)));
        const B = T + ph;
        const years = rows.map(r => num(r.name));
        const p10 = rows.map(r => num(r.cells[0]));
        const p90 = rows.map(r => num(r.cells[1]));
        const start = L + Math.max(24, ds.w * .05);
        const end = R - 24;
        const X = y => start + (y - years[0]) / (years[years.length - 1] - years[0]) * (end - start);
        const Y = v => B - (v - ymin) / (ymax - ymin) * ph;
        background(L, Math.max(4, T - 8), R, B);
        // Keep horizontal grid labels; the upper line has room above it.
        for (const t of [150, 180, 210, 240, 270]) {
          line(L, Y(t), R, Y(t));
          text(L - 7, Y(t) + F * .35, t, { anchor: "end", axis: true });
        }
        const poly = years.map((y, i) => X(y) + "," + Y(p90[i]))
          .concat(years.map((y, i) => X(y) + "," + Y(p10[i])).reverse()).join(" ");
        el("polygon", { points: poly, fill: "#E86A5E", "fill-opacity": .14 });

        const highlight = 1;
        years.forEach((yr, i) => {
          const x = X(yr);
          line(x, Y(p90[i]), x, Y(p10[i]), { "stroke-opacity": .28, "stroke-dasharray": "2 3" });
          const label = rows[i].cells[2];
          const gw = tw(label) + 12, gh = F + 10;
          const levels = i === 3 ? 2.2 : i === 2 ? -1.1 : i === 1 ? .2 : 0;
          const mid = W < 800 && i > 0
            ? (Y(p90[i]) + Y(p10[i])) / 2 + levels * (F + 16)
            : (Y(p90[i]) + Y(p10[i])) / 2 + (i === highlight ? 12 : 0);
          const gx = Math.max(L + gw / 2 + 2, Math.min(R - gw / 2 - 2, x));
          rect(gx - gw / 2, mid - gh / 2, gw, gh, "#FFFFFF", { rx: 10, stroke: "#4A2A24", "stroke-opacity": .3 });
          text(gx, mid + F * .35, label);
          const crowdedYears = W < 560 && (i === 2 || i === 3);
          text(x, B + F + 10 + (W < 560 && i === 3 ? F + 6 : 0), yr, { axis: true });
        });

        const d90 = years.map((y, i) => (i ? "L" : "M") + X(y) + "," + Y(p90[i])).join(" ");
        const d10 = years.map((y, i) => (i ? "L" : "M") + X(y) + "," + Y(p10[i])).join(" ");
        el("path", { d: d90, fill: "none", stroke: BLUE, "stroke-width": 3.2 });
        el("path", { d: d10, fill: "none", stroke: RED, "stroke-width": 3.2, "stroke-dasharray": "7 4" });
        let milestone;
        years.forEach((yr, i) => {
          const x = X(yr);
          const m = marker(x, Y(p90[i]), BLUE, "circle");
          marker(x, Y(p10[i]), RED, "diamond");
          if (i === highlight) {
            milestone = m;
            text(x, Y(p90[i]) + F + 11 + Math.ceil(ds.h * (1 - hf.anchorPx.y / hf.height)), p90[i], { fill: DEEP });
          } else if (i === 0) {
            // The 2013 label sits just inside the plot, below the first point,
            // clear of the nearby 270 axis tick.
            text(x + 10, Y(p90[i]) + F + 11, p90[i], { anchor: "start", fill: DEEP });
          } else if (i === 2 && W < 325) {
            text(x + 8, Y(p90[i]) + F + 11, p90[i], { anchor: "start", fill: DEEP });
          } else {
            text(x, Y(p90[i]) - 11, p90[i], { fill: DEEP });
          }
          text(x, Y(p10[i]) + F + 11, p10[i], { fill: DARKRED });
        });
        if (showSide) {
          text(R + 8, Y(p90[3]) + 4, "90th pct", { anchor: "start", fill: DEEP });
          text(R + 8, Y(p10[3]) + 4, "10th pct", { anchor: "start", fill: DARKRED });
        }
        decorate("mailmoji-monster-highfive", milestone, "center");
        H = B + F + 22 + (W < 560 ? F + 6 : 0);
      }

      else if (id === "chart-sci") {
        const hp = hatch("hatch-sci");
        const push = size("mailmoji-bar-push");
        const L = tw("50%") + 12;
        const R = W - 8;
        const panels = W < 490 ? 2 : 1;
        const per = rows.length / panels;
        let top = 8;

        for (let panel = 0; panel < panels; panel++) {
          const subset = rows.map((r, i) => ({ r, i })).slice(panel * per, (panel + 1) * per);
          const T = top + 12;
          const ph = panels > 1 ? 190 : mobile ? 230 : 270;
          const B = T + ph;
          const Y = v => B - v / 50 * ph;
          background(L, T, R, B);
          const ticks = panels > 1 ? [0, 20, 40] : [0, 10, 20, 30, 40, 50];
          ticks.forEach(t => {
            line(L, Y(t), R, Y(t));
            text(L - 7, Y(t) + F * .35, t + "%", { anchor: "end", axis: true });
          });
          const chompSize = size("monster-bar-chomp", mobile ? .8 : .85);
          const innerL = panel === 0 ? L + chompSize.w + 10 : L;
          const gw = (R - innerL) / subset.length;
          let pushBar = null, chompBar = null;
          subset.forEach(({ r, i }, k) => {
            const cx = innerL + (k + .5) * gw;
            const bw = Math.min(42, Math.max(20, (gw - 24) / 2));
            const gap = Math.max(6, 32 - bw);
            const xs = [cx - bw - gap / 2, cx + gap / 2];
            [0, 1].forEach(j => {
              const v = num(r.cells[j]);
              const bar = rect(xs[j], Y(v), bw, B - Y(v), j ? hp : BLUE, { rx: 4 });
              text(xs[j] + bw / 2, Y(v) - 7, v + "%", { fill: j ? DARKRED : DEEP });
              if (i === 0 && j === 0) chompBar = bar;
            });
            if (i === 1) {
              // The 2024 Grade 8 Below Basic bar is supported from beneath its base.
              const barsHere = [...svg.querySelectorAll('rect[fill="url(#hatch-sci)"]')];
              pushBar = barsHere[barsHere.length - 1];
            }
            const m = r.name.match(/^(.*?)\s*\((.*)\)$/);
            const starred = i >= 2 ? "*" : "";
            const labelTop = B + 10;
            // The first panel keeps a clear band below the baseline for the pusher.
            const band = pushBottom(panel);
            text(cx, labelTop + band + F, panels > 1 || gw > tw("Grade 12") ? m[1] : m[1].replace("Grade ", "G"), { axis: true, weight: "800" });
            text(cx, labelTop + band + F * 2 + 5, m[2] + starred, { axis: true });
          });
          if (panel === 0) {
            decorate("mailmoji-bar-push", pushBar, "bottom");
            // Keep the crayon-box character beside the first bar, with a clear gap.
            const cd = decos["monster-bar-chomp"];
            const clearedLeft = 1 - cd.anchorPx.x / cd.width;
            const cb = chompBar.getBBox();
            const gapPx = 6;
            decorate("monster-bar-chomp", chompBar,
              [-(chompSize.w * clearedLeft + gapPx) / cb.width, 1], mobile ? .8 : .85);
          }
          top = B + 10 + pushBottom(panel) + F * 2 + 24;
        }
        function pushBottom(panel) {
          return panel === 0 ? Math.ceil(push.h * (1 - decos["mailmoji-bar-push"].anchorNorm.y) + 8) : 0;
        }
        H = top - 6;
      }

      else if (id === "chart-soc") {
        const hp = hatch("hatch-soc");
        const gs = size("monster-grid-tangle", .9);
        const groups = [];
        for (let i = 0; i < rows.length; i += 2) {
          const a = rows[i], b = rows[i + 1];
          groups.push({
            name: a.name.split(" (")[0],
            y0: a.name.match(/\((\d{4})/)[1],
            y1: b.name.match(/\((\d{4})/)[1],
            vals: [num(a.cells[0]), num(b.cells[0]), num(a.cells[1]), num(b.cells[1])]
          });
        }
        const fills = ["#8EB3DC", BLUE, "#E89A90", hp];
        const colors = [DEEP, DEEP, DARKRED, DARKRED];

        if (W >= 490) {
          const L = tw("50%") + 12, R = W - 8;
          const ph = W >= 850 ? 420 : 340;
          const T = Math.max(8, Math.ceil(gs.h * decos["monster-grid-tangle"].anchorPx.y / decos["monster-grid-tangle"].height + 8));
          const B = T + ph;
          const Y = v => B - v / 60 * ph;
          background(L, T, R, B);
          const grid = {};
          [0, 10, 20, 30, 40, 50, 60].forEach(t => {
            grid[t] = line(L, Y(t), R, Y(t));
            text(L - 7, Y(t) + F * .35, t + "%", { anchor: "end", axis: true });
          });
          const gw = (R - L) / groups.length;
          groups.forEach((g, i) => {
            const cx = L + (i + .5) * gw;
            const bw = Math.min(36, (gw - 24) / 4);
            const total = bw * 4 + 10;
            g.vals.forEach((v, j) => {
              const x = cx - total / 2 + j * (bw + 2) + (j >= 2 ? 4 : 0);
              rect(x, Y(v), bw, B - Y(v), fills[j], { rx: 4 });
              text(x + bw / 2, Y(v) - 7, v + "%", { fill: colors[j] });
            });
            text(cx, B + F + 10, g.name, { axis: true, weight: "800" });
            text(cx, B + F * 2 + 16, g.y0 + " → " + g.y1, { axis: true });
          });
          // Add a vertical gridline for the tangle at an open intersection above the bars.
          const gx = L + gw;
          const gy = Y(60);
          line(gx, T, gx, B, { "stroke-opacity": .14 });
          const intersection = el("circle", { cx: gx, cy: gy, r: .01, fill: "none" });
          decorate("monster-grid-tangle", intersection, [0, 1], .9);
          H = B + F * 2 + 28;
        } else {
          // On narrow screens, use horizontal bars so every value remains readable.
          let y = 8;
          const L = tw("2014") + 12;
          const R = W - tw("40%") - 14;
          const bh = Math.max(20, F + 7);
          const gridLayer = el("g");
          let historyEnd = 0, historyStart = 0;

          groups.forEach((g, i) => {
            text(4, y + F, g.name, { anchor: "start", weight: "800" });
            y += F + 12;
            if (i === 0) historyStart = y;
            g.vals.forEach((v, j) => {
              const yr = j % 2 ? g.y1 : g.y0;
              text(L - 8, y + bh / 2 + F * .35, yr, { anchor: "end", axis: true });
              const w = (R - L) * v / 50;
              rect(L, y, w, bh, fills[j], { rx: 3 });
              text(L + w + 6, y + bh / 2 + F * .35, v + "%", { anchor: "start", fill: colors[j] });
              y += bh + 6;
              if (i === 0 && j === 1) historyEnd = y - 3;
            });
            y += 14;
          });

          const axisBottom = y - 10;
          const ticks = W < 340 ? [0, 20, 40, 50] : [0, 10, 20, 30, 40, 50];
          ticks.forEach(t => {
            el("line", { x1: L + (R-L)*t/50, y1: historyStart, x2: L + (R-L)*t/50, y2: axisBottom, stroke: "#4A2A24", "stroke-opacity": .12, "stroke-dasharray": "3 3" }, gridLayer);
            text(L + (R - L) * t / 50, y + F, t + "%", { axis: true });
          });

          // Find an open grid intersection on the right side of the horizontal chart.
          const obstacles = [...svg.querySelectorAll("text, rect")].filter(n => n !== gridLayer).map(n => n.getBBox());
          const d = decos["monster-grid-tangle"];
          const ax = d.anchorPx.x / d.width, ay = d.anchorPx.y / d.height;
          const rowStep = bh + 6;
          const ys = [];
          svg.querySelectorAll("rect").forEach(n => {
            const bb = n.getBBox();
            ys.push(bb.y - 3, bb.y + bb.height + 3);
          });
          let fit = null;
          for (const sc of [.9, .8, .7, .6, .5]) {
            const ss = size("monster-grid-tangle", sc);
            const xs = ticks.map(t => L + (R - L) * t / 50)
              .concat([W - ss.w * (1 - ax) - 3])
              .filter(x => x > L && x + ss.w * (1 - ax) <= W - 1)
              .sort((m, n) => n - m);
            for (const yy of ys) {
              for (const xx of xs) {
                const box = { x: xx - ss.w * ax, y: yy - ss.h * ay, width: ss.w, height: ss.h };
                if (box.x < L || box.y < 2 || box.y + box.height > axisBottom) continue;
                const hit = obstacles.some(o =>
                  box.x < o.x + o.width + 4 && box.x + box.width + 4 > o.x &&
                  box.y < o.y + o.height + 4 && box.y + box.height + 4 > o.y);
                if (!hit) { fit = { xx, yy, sc }; break; }
              }
              if (fit) break;
            }
            if (fit) break;
          }
          if (fit) {
            const box = size("monster-grid-tangle", fit.sc);
            line(Math.max(L, fit.xx - box.w * .5), fit.yy, W - 2, fit.yy, { "stroke-opacity": .2 });
            const existing = ticks.some(t => Math.abs(L + (R - L) * t / 50 - fit.xx) < .1);
            if (!existing) {
              el("line", { x1: fit.xx, y1: historyStart, x2: fit.xx, y2: axisBottom, stroke: "#4A2A24", "stroke-opacity": .12, "stroke-dasharray": "3 3" }, gridLayer);
            }
            const intersection = el("circle", { cx: fit.xx, cy: fit.yy, r: .01, fill: "none" });
            decorate("monster-grid-tangle", intersection, [0, 1], fit.sc);
          }
          H = y + F + 10;
        }
      }

      finish();
    }

    render();
    let scheduled = false;
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; render(); });
    }
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(stage);
    window.addEventListener("resize", schedule);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { last = ""; schedule(); });
  }

  function startCharts() {
    document.querySelectorAll("figure.chart-card").forEach(init);
  }
  fetch("../assets/img/mastery/decorations.json", { cache: "no-cache" })
    .then(response => {
      if (!response.ok) throw new Error("Decoration metadata unavailable");
      return response.json();
    })
    .then(data => {
      (data.decorations || []).forEach(d => {
        if (decos[d.id]) decos[d.id] = Object.assign({}, decos[d.id], d, {
          version: d.version || decos[d.id].version || ""
        });
      });
    })
    .catch(() => {})
    .finally(startCharts);
})();
