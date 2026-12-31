(() => {
  "use strict";
  const root = document.querySelector("#subject-explorer");
  const data = window.TEACHERS_PET_SUBJECTS;
  if (!root || !data) return;
  const q = (sel) => root.querySelector(sel);
  const moves = (root.dataset.moves || "").split(";");
  const chips = q("[data-subject-chips]");
  const search = q("[data-subject-search]");
  const count = q("[data-subject-count]");
  const grid = q("[data-subject-grid]");
  const empty = q("[data-subject-empty]");
  const banner = q("[data-move-banner]");
  const moveText = q("[data-move-text]");
  const more = q("[data-subject-more]");
  const toggle = q("[data-subject-more-toggle]");
  const directory = q("[data-subject-directory]");
  const extra = q("[data-subject-chips-more]");
  const limits = 12;
  const ordered = [...data.subjects.filter((s) => s.isStar), ...data.subjects.filter((s) => !s.isStar)];
  let filter = "all", term = "", expanded = false;

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  function reveal(s) {
    if (!banner || !moveText) return;
    const pair = s.isSupport || s.key === "all_around" ? "Spark Prism (Wildcard)|Prismatic Crest" : moves[s.clusterId - 1] || moves[0];
    const [move, tier] = s.move && s.tier2 ? [s.move, s.tier2] : pair.split("|");
    banner.hidden = false;
    banner.dataset.bounce = "false";
    void banner.offsetWidth;
    banner.dataset.bounce = "true";
    moveText.textContent = s.name + " → " + move + " (Tier 2: " + tier + ")";
    root.querySelectorAll("[data-subject-move]").forEach((n) => n.remove());
    return { move, tier };
  }

  function tile(s) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "subject-tile" + (s.isStar ? " subject-tile--star" : "");
    b.dataset.subjectKey = s.key;
    const name = esc(s.name);
    const art = s.art
      ? '<picture><source srcset="' + esc(s.art) + '" type="image/webp" /><img src="' + esc(s.art.replace(/\.webp(?=$|\?)/, ".png")) +
        '" alt="' + name + ' Mailmoji" width="512" height="512" loading="lazy" decoding="async" /></picture>'
      : '<span class="subject-tile__placeholder" role="img" aria-label="' + name + ' Mailmoji, artwork coming soon">✉️<span aria-hidden="true">Art coming soon</span></span>';
    b.innerHTML = '<span class="subject-tile__media">' + art + '</span><span class="subject-tile__title">' + name +
      '</span>';
    const img = b.querySelector("img");
    if (img) img.addEventListener("error", () => {
      const ph = document.createElement("span");
      ph.className = "subject-tile__placeholder";
      ph.textContent = "✉️ Art coming soon";
      img.closest("picture").replaceWith(ph);
    }, { once: true });
    b.addEventListener("click", () => {
      const result = reveal(s);
      if (result) {
        const label = document.createElement("span");
        label.className = "subject-tile__move";
        label.dataset.subjectMove = "";
        label.textContent = result.move + " (Tier 2: " + result.tier + ")";
        b.append(label);
      }
    });
    return b;
  }

  function renderChips(focus) {
    if (!chips) return;
    chips.replaceChildren();
    data.filterGroups.forEach((g) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "filter-chip";
      b.setAttribute("aria-pressed", String(g.id === filter));
      b.textContent = g.label + " (" + (g.id === "all" ? data.subjects.length : data.subjects.filter((s) => s.filterGroup === g.id).length) + ")";
      b.addEventListener("click", () => {
        filter = g.id;
        expanded = false;
        renderChips(g.id);
        render();
      });
      chips.append(b);
      if (focus === g.id) b.focus();
    });
  }

  function render() {
    const t = term.trim().toLowerCase();
    const filtered = filter !== "all" || !!t;
    const list = ordered.filter((s) => (filter === "all" || s.filterGroup === filter) &&
      (!t || (s.name + " " + s.clusterName + " " + s.skin + " " + s.gear).toLowerCase().includes(t)));
    const visible = filtered || expanded ? list : list.slice(0, limits);
    const showAllAround = (filter === "all" || filter === "core") && (!t || "all-around multi-subject".includes(t));

    // Keep existing tiles when expanding or collapsing the full list.
    const samePrefix = visible.length >= grid.children.length
      ? [...grid.children].every((el, i) => el.dataset.subjectKey === visible[i].key)
      : visible.every((s, i) => grid.children[i]?.dataset.subjectKey === s.key);
    if (!samePrefix) grid.replaceChildren();
    while (grid.children.length > visible.length) grid.lastElementChild.remove();
    for (let i = grid.children.length; i < visible.length; i++) grid.append(tile(visible[i]));

    if (extra) {
      extra.replaceChildren();
      if (showAllAround && (filtered || expanded)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "subject-chip";
        b.innerHTML = '<span class="subject-chip__dot" aria-hidden="true"></span><span class="subject-chip__name">' +
          esc(data.allAround.name) + '</span><span class="subject-chip__cat">All-Around</span>';
        b.addEventListener("click", () => reveal(data.allAround));
        extra.append(b);
      }
    }
    const showDirectory = !!(showAllAround && (filtered || expanded));
    if (directory) directory.hidden = !showDirectory;
    if (toggle) {
      toggle.hidden = filtered || list.length <= limits;
      toggle.setAttribute("aria-expanded", String(expanded && !filtered));
      toggle.textContent = expanded ? "Show fewer subjects" : "Browse all " + data.subjects.length + " subjects (" + (data.subjects.length - limits) + " more)";
    }
    if (more) more.hidden = !showDirectory && (!toggle || toggle.hidden);
    if (count) count.textContent = list.length + (list.length === 1 ? " class" : " classes") + (showAllAround ? " (+ All-Around)" : "");
    if (empty) empty.hidden = list.length > 0 || showAllAround;
  }

  search?.addEventListener("input", () => { term = search.value || ""; render(); });
  toggle?.addEventListener("click", () => {
    expanded = !expanded;
    render();
    if (!expanded) {
      const top = grid.getBoundingClientRect().top;
      if (top < 0) toggle.scrollIntoView({ block: "center" });
    }
  });
  q("[data-subject-clear]")?.addEventListener("click", () => {
    filter = "all"; term = ""; expanded = false;
    if (search) search.value = "";
    renderChips(); render();
  });
  renderChips();
  render();

  // Hide the compact mobile back-to-top control whenever it would cover a class tile.
  const backTop = document.querySelector("[data-back-top]");
  if (backTop) {
    const compact = window.matchMedia("(max-width: 480px)");
    const updateBackTop = () => {
      let overlap = false;
      if (compact.matches && backTop.offsetWidth) {
        const style = getComputedStyle(backTop);
        const pad = 6;
        const right = document.documentElement.clientWidth - (parseFloat(style.right) || 0) + pad;
        const bottom = window.innerHeight - (parseFloat(style.bottom) || 0) + pad;
        const left = right - backTop.offsetWidth - pad * 2;
        const top = bottom - backTop.offsetHeight - pad * 2;
        const g = root.getBoundingClientRect();
        if (g.bottom > top && g.top < bottom) {
          overlap = [...root.querySelectorAll(".subject-tile, .subject-chip")].some((t) => {
            const r = t.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top;
          });
        }
      }
      backTop.toggleAttribute("data-tile-overlap", overlap);
    };
    window.addEventListener("scroll", updateBackTop, { passive: true });
    window.addEventListener("resize", updateBackTop);
    compact.addEventListener("change", updateBackTop);
    new MutationObserver(updateBackTop).observe(root, { childList: true, subtree: true });
    if (window.ResizeObserver) new ResizeObserver(updateBackTop).observe(root);
    updateBackTop();
  }
})();
