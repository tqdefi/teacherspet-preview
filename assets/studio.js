(() => {
  "use strict";

  const root = document.querySelector("[data-studio-root]");
  if (!root || root.dataset.studioMounted === "true") return;
  root.dataset.studioMounted = "true";

  const kitBase = root.dataset.kitBase || "../assets/img/studio/kit/";
  const CULTURAL_HEADWEAR = new Set(["hijab", "turban", "kufi"]);

  const el = (tag, attrs, ...children) => {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "className") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, v === true ? "" : String(v));
        }
      }
    }
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue;
      node.append(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return node;
  };

  fetch(kitBase + "manifest.json")
    .then((r) => {
      if (!r.ok) throw new Error("Studio manifest HTTP " + r.status);
      return r.json();
    })
    .then((manifest) => mountStudio(manifest))
    .catch(() => {
      root.innerHTML =
        '<p class="muted" style="text-align:center;margin:16px 0;">Interactive studio preview could not load. Please refresh to try again.</p>';
    });

  function mountStudio(manifest) {
    const layerMap = manifest.layers;
    const steps = manifest.steps;
    const styles = manifest.body_styles;
    const drawOrder = manifest.draw_order;

    const makeDefaultState = () => {
      const selections = {};
      for (const [key, layer] of Object.entries(layerMap)) {
        selections[key] = layer.default || layer.options[0].id;
      }
      return {
        step: 1,
        style: styles[0].id,
        selections,
        notice: "",
      };
    };

    const state = makeDefaultState();
    const instances = [];

    const getOpt = (layerKey, optId) => {
      const layer = layerMap[layerKey];
      if (!layer) return null;
      const id = optId !== undefined ? optId : state.selections[layerKey];
      return layer.options.find((o) => o.id === id) || layer.options[0];
    };

    const isHairHidden = () => {
      const hw = getOpt("headwear");
      return Boolean(hw && hw.hides_hair);
    };

    const resolveLayerUrl = (slot) => {
      if (slot === "outfit_back") {
        const outfitOpt = getOpt("outfit");
        const back = outfitOpt && outfitOpt.back_variants && outfitOpt.back_variants[state.style];
        return back && back.webp ? kitBase + back.webp : null;
      }
      if (slot === "hair" && isHairHidden()) {
        return null;
      }
      const opt = getOpt(slot);
      if (!opt) return null;
      if (opt.variants) {
        const v = opt.variants[state.style];
        return v && v.webp ? kitBase + v.webp : null;
      }
      if (!opt.file || !opt.file.webp) return null;
      return kitBase + opt.file.webp;
    };

    const resolveThumbUrl = (layerKey, opt) => {
      if (!opt) return null;
      if (opt.variants) {
        const v = opt.variants[state.style];
        if (v && v.thumb) return kitBase + v.thumb;
      }
      return opt.thumb ? kitBase + opt.thumb : null;
    };


    // Image loading: a layer's background is swapped only after the new image has
    // loaded and decoded, so a slow or failed request never blanks a layer.
    // The preview server sends Cache-Control: no-store, so a CSS background-image
    // that points at the file URL would fetch the file again and could paint
    // nothing while that second request is slow or fails. Each file is fetched
    // once, decoded, and kept as a blob URL; layers and thumbnails paint from
    // that blob, so showing an image never starts another network request.
    const loadedUrls = new Map(); // file url -> blob url
    const pendingLoads = new Map();
    const paintUrl = (url) => loadedUrls.get(url) || url;
    const fetchDecoded = async (url) => {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      const blob = await res.blob();
      const obj = URL.createObjectURL(blob);
      const ok = await new Promise((resolve) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (img.decode) img.decode().then(() => resolve(true), () => resolve(img.naturalWidth > 0));
          else resolve(img.naturalWidth > 0);
        };
        img.onerror = () => resolve(false);
        img.src = obj;
      });
      if (!ok) {
        URL.revokeObjectURL(obj);
        return null;
      }
      return obj;
    };
    const loadImage = (url) => {
      if (loadedUrls.has(url)) return Promise.resolve(true);
      if (pendingLoads.has(url)) return pendingLoads.get(url);
      const attempt = () => fetchDecoded(url).catch(() => null);
      const p = attempt()
        .then((obj) => (obj ? obj : new Promise((r) => setTimeout(r, 400)).then(attempt))) // retry once
        .then((obj) => {
          pendingLoads.delete(url);
          if (obj) loadedUrls.set(url, obj);
          return !!obj;
        });
      pendingLoads.set(url, p);
      return p;
    };

    const resolveLayerUrlFor = (slot, styleId, sel) => {
      if (slot === "outfit_back") {
        const outfitOpt = getOpt("outfit", sel.outfit);
        const back = outfitOpt && outfitOpt.back_variants && outfitOpt.back_variants[styleId];
        return back && back.webp ? kitBase + back.webp : null;
      }
      if (slot === "hair") {
        const hw = getOpt("headwear", sel.headwear);
        if (hw && hw.hides_hair) return null;
      }
      const layer = layerMap[slot];
      if (!layer) return null;
      const opt = getOpt(slot, sel[slot]);
      if (!opt) return null;
      if (opt.variants) {
        const v = opt.variants[styleId];
        return v && v.webp ? kitBase + v.webp : null;
      }
      if (!opt.file || !opt.file.webp) return null;
      return kitBase + opt.file.webp;
    };

    // Light preload of the current step's layer images, for the current style only.
    const preloadStep = () => {
      const cur = steps[state.step - 1];
      if (!cur) return;
      const slots = cur.layers.slice();
      if (slots.includes("outfit")) slots.push("outfit_back");
      for (const slot of slots) {
        const layer = layerMap[slot];
        if (!layer) continue;
        for (const opt of layer.options) {
          const url = resolveLayerUrlFor(slot, state.style, Object.assign({}, state.selections, { [slot]: opt.id }));
          if (url && !loadedUrls.has(url)) loadImage(url);
        }
      }
    };

    const describeMailmoji = () => {
      const styleObj = styles.find((s) => s.id === state.style) || styles[0];
      const parts = [
        styleObj.label + " Mailmoji",
        getOpt("body").label + " envelope",
        getOpt("dome").label + " face",
        getOpt("eyes").label + " eyes",
        getOpt("brows").label + " eyebrows",
        getOpt("mouth").label,
      ];
      const glasses = getOpt("glasses");
      if (glasses && glasses.id !== "none") parts.push(glasses.label);
      const hearing = getOpt("hearing");
      if (hearing && hearing.id !== "none") parts.push(hearing.label);
      const hw = getOpt("headwear");
      const hair = getOpt("hair");
      if (hw && hw.id !== "none") {
        parts.push(hw.label);
      } else if (hair && hair.id !== "none") {
        parts.push(hair.label + " hair");
      }
      const outfit = getOpt("outfit");
      if (outfit && outfit.id !== "none") parts.push(outfit.label);
      const prop = getOpt("prop");
      if (prop && prop.id !== "none") parts.push(prop.label + " prop");
      const badge = getOpt("badge");
      if (badge && badge.id !== "none") parts.push(badge.label + " goal badge");
      const curStep = steps[state.step - 1];
      return "Step " + state.step + " of " + steps.length + " (" + curStep.title + "). " + parts.join(", ") + ".";
    };

    const liveRegion = el("p", {
      className: "sr-only",
      "data-studio-live": "",
      "aria-live": "polite",
      "aria-atomic": "true",
    });

    const openWaitlist = (ev) => {
      const trigger = document.querySelector(".site-header [data-open-waitlist], [data-open-waitlist]");
      if (trigger) {
        ev.preventDefault();
        trigger.click();
      }
    };

    const setStep = (nextStep) => {
      const clamped = Math.max(1, Math.min(steps.length, nextStep));
      if (state.step === clamped) return;
      state.step = clamped;
      state.notice = "";
      renderAll(true);
    };

    const setStyle = (styleId) => {
      if (state.style === styleId) return;
      state.style = styleId;
      state.notice = "";
      renderAll(true);
    };

    const selectOption = (layerKey, optId) => {
      const prev = state.selections[layerKey];
      state.notice = "";
      if (layerKey === "headwear" && CULTURAL_HEADWEAR.has(prev) && !CULTURAL_HEADWEAR.has(optId) && optId !== "none") {
        state.notice = "Switched headwear — you can switch back to " + getOpt("headwear", prev).label + " anytime.";
      }
      state.selections[layerKey] = optId;
      renderAll(layerKey === "headwear" && state.step === 3);
    };

    const randomize = () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      state.style = pick(styles).id;
      for (const [key, layer] of Object.entries(layerMap)) {
        state.selections[key] = pick(layer.options).id;
      }
      state.notice = "";
      renderAll(true);
    };

    const reset = () => {
      const fresh = makeDefaultState();
      state.step = fresh.step;
      state.style = fresh.style;
      state.selections = fresh.selections;
      state.notice = "";
      renderAll(true);
    };

    const applyQuickCrest = () => {
      state.style = "crest";
      if (state.selections.badge === "none") {
        state.selections.badge = "kindness";
      }
      state.notice = "Quick Crest applied: switched to Crest (9–12) with a pinned goal.";
      renderAll(true);
    };

    function createFrame(mode) {
      const isPhone = mode === "phone";
      const frame = el("div", {
        className: "studio-frame studio-frame--" + mode,
        "data-studio-frame": mode,
      });

      // Top chrome
      const topbar = el("div", { className: "studio-topbar" });
      const titleBadge = el("span", {
        className: "studio-topbar__title",
        text: isPhone ? "Phone Studio" : "Tablet Split-Screen Studio",
      });
      const actions = el("div", { className: "studio-topbar__actions" });
      const randBtn = el("button", {
        type: "button",
        className: "studio-mini-btn",
        "data-studio-randomize": "",
        "aria-label": "Randomize Mailmoji",
        onClick: randomize,
        text: "🎲 Randomize",
      });
      const resetBtn = el("button", {
        type: "button",
        className: "studio-mini-btn",
        "data-studio-reset": "",
        "aria-label": "Reset Mailmoji to defaults",
        onClick: reset,
        text: "↺ Reset",
      });
      actions.append(randBtn, resetBtn);
      topbar.append(titleBadge, actions);

      // Stage (pinned preview)
      const stageWrap = el("div", { className: "studio-stage-wrap" });
      const stage = el("div", {
        className: "studio-stage",
        "data-studio-stage": mode,
        role: "img",
        "aria-label": "Live Mailmoji preview",
        onContextmenu: (ev) => ev.preventDefault(),
      });
      const canvas = el("div", { className: "studio-stage__canvas" });
      const layerEls = {};
      for (const slot of drawOrder) {
        const layerEl = el("div", {
          className: "studio-layer",
          "data-layer": slot,
          "aria-hidden": "true",
        });
        layerEls[slot] = layerEl;
        canvas.append(layerEl);
      }
      stage.append(canvas);

      const summaryLine = el("p", {
        className: "studio-stage__summary",
        "data-studio-summary": "",
      });
      stageWrap.append(stage, summaryLine);

      // Workbench
      const workbench = el("div", { className: "studio-workbench" });

      // Step progress bar
      const progressHeader = el("div", { className: "studio-progress-head" });
      const stepLabel = el("span", { className: "studio-progress-label", "data-step-label": "" });
      const progressTrack = el("div", { className: "studio-progress-track", "aria-hidden": "true" });
      const progressFill = el("div", { className: "studio-progress-fill" });
      progressTrack.append(progressFill);
      progressHeader.append(stepLabel, progressTrack);

      // Step tabs
      const tabsWrap = el("div", {
        className: "studio-step-tabs",
        role: "group",
        "aria-label": "Creator steps",
      });
      const tabBtns = steps.map((st, idx) => {
        const btn = el("button", {
          type: "button",
          className: "studio-step-tab",
          "data-step-tab": String(st.step),
          "aria-pressed": "false",
          "aria-label": "Step " + st.step + ": " + st.title,
          onClick: () => setStep(st.step),
          onKeydown: (ev) => {
            const dir = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
            if (!dir) return;
            ev.preventDefault();
            const nextIdx = (idx + dir + steps.length) % steps.length;
            setStep(steps[nextIdx].step);
            tabBtns[nextIdx].focus();
          },
        }, el("span", { className: "studio-step-tab__num", text: String(st.step) }), el("span", { className: "studio-step-tab__name", text: ["Style","Face","Hair","Outfits","Goal"][idx] || st.title.split(/[\s,]+/)[0] }));
        tabsWrap.append(btn);
        return btn;
      });

      const bodyScroll = el("div", { className: "studio-panel", "data-studio-panel": "" });

      // Footer nav
      const footer = el("div", { className: "studio-nav" });
      const backBtn = el("button", {
        type: "button",
        className: "btn btn--secondary btn--sm studio-nav__btn",
        "data-studio-back": "",
        onClick: () => setStep(state.step - 1),
        text: "← Back",
      });
      const nextBtn = el("button", {
        type: "button",
        className: "btn btn--primary btn--sm studio-nav__btn",
        "data-studio-next": "",
        onClick: () => setStep(state.step + 1),
        text: "Next →",
      });
      footer.append(backBtn, nextBtn);

      workbench.append(progressHeader, tabsWrap, bodyScroll, footer);

      const layout = el("div", { className: "studio-layout studio-layout--" + mode }, stageWrap, workbench);
      frame.append(topbar, layout);

      let renderedStep = null;
      let renderedStyle = null;
      const gens = {};
      const pendingKey = {};
      const target = {};
      const shown = {};

      const buildStepBody = () => {
        bodyScroll.replaceChildren();
        const curStep = steps[state.step - 1];

        if (state.step === 1) {
          const styleGroup = el("div", { className: "studio-group", "data-layer-group": "style" });
          styleGroup.append(el("h4", { className: "studio-group__title", text: "Age-Band Style" }));
          const styleGrid = el("div", { className: "studio-style-grid" });
          for (const st of styles) {
            const b = el(
              "button",
              {
                type: "button",
                className: "studio-style-btn",
                "data-style-opt": st.id,
                "aria-pressed": state.style === st.id ? "true" : "false",
                onClick: () => setStyle(st.id),
              },
              el("span", { className: "studio-style-btn__label", text: st.label })
            );
            styleGrid.append(b);
          }
          styleGroup.append(styleGrid);
          bodyScroll.append(styleGroup);
        }

        for (const layerKey of curStep.layers) {
          const layer = layerMap[layerKey];
          if (!layer) continue;
          const group = el("div", { className: "studio-group", "data-layer-group": layerKey });
          const head = el("div", { className: "studio-group__head" }, el("h4", { className: "studio-group__title", text: layer.label }));
          if (layerKey === "hair" && isHairHidden()) {
            head.append(
              el("span", {
                className: "studio-group__hint",
                text: "Hidden under " + getOpt("headwear").label,
              })
            );
          }
          group.append(head);

          const grid = el("div", { className: "studio-opt-grid" });
          for (const opt of layer.options) {
            const isSelected = state.selections[layerKey] === opt.id;
            const thumbUrl = resolveThumbUrl(layerKey, opt);
            const btn = el("button", {
              type: "button",
              className: "studio-opt" + (opt.swatch ? " studio-opt--swatch" : ""),
              "data-layer": layerKey,
              "data-opt": opt.id,
              "aria-pressed": isSelected ? "true" : "false",
              onClick: () => selectOption(layerKey, opt.id),
            });

            if (thumbUrl) {
              const thumb = el("span", {
                className: "studio-opt__thumb",
                "aria-hidden": "true",
              });
              thumb.style.backgroundImage = 'url("' + paintUrl(thumbUrl) + '")';
              btn.append(thumb);
            } else {
              btn.append(el("span", { className: "studio-opt__none", "aria-hidden": "true", text: "∅" }));
            }

            if (opt.swatch) {
              const dot = el("span", { className: "studio-opt__swatch", "aria-hidden": "true" });
              dot.style.backgroundColor = opt.swatch;
              btn.append(dot);
            }

            const labelWrap = el("span", { className: "studio-opt__label", text: opt.label });
            btn.append(labelWrap);

            if (layerKey === "glasses" && opt.id === "smart") {
              btn.append(el("span", { className: "studio-opt__tag", text: "Free" }));
            }

            grid.append(btn);
          }
          group.append(grid);
          bodyScroll.append(group);
        }

        if (state.notice) {
          bodyScroll.append(el("p", { className: "studio-notice", text: state.notice }));
        }

        if (state.step === 5) {
          const quickRow = el("div", { className: "studio-quick-crest" });
          quickRow.append(
            el("button", {
              type: "button",
              className: "btn btn--secondary btn--sm",
              "data-quick-crest": "",
              onClick: applyQuickCrest,
              text: "✨ 9–12 Quick Crest Shortcut",
            })
          );
          bodyScroll.append(quickRow);

          const finish = el(
            "div",
            { className: "studio-finish", "data-studio-finish": "" },
            el("p", {
              className: "studio-finish__text",
              text: "Your Mailmoji is ready! Join Early Access to bring it to life in the app.",
            }),
            el("a", {
              href: "/teacherspet-preview/#early-access",
              className: "btn btn--primary btn--sm",
              "data-studio-waitlist": "",
              onClick: openWaitlist,
              text: "Join Early Access",
            })
          );
          bodyScroll.append(finish);
        }

        renderedStep = state.step;
        renderedStyle = state.style;
      };

      const update = (rebuildPanel) => {
        const curStep = steps[state.step - 1];
        stepLabel.textContent = "Step " + state.step + " of " + steps.length + " · " + curStep.title;
        progressFill.style.width = (state.step / steps.length) * 100 + "%";

        tabBtns.forEach((btn, idx) => {
          const active = steps[idx].step === state.step;
          btn.setAttribute("aria-pressed", active ? "true" : "false");
          if (active) btn.setAttribute("aria-current", "step");
          else btn.removeAttribute("aria-current");
        });

        backBtn.disabled = state.step === 1;
        if (state.step === steps.length) {
          nextBtn.disabled = true;
          nextBtn.textContent = "Ready ✓";
        } else {
          nextBtn.disabled = false;
          nextBtn.textContent = "Next →";
        }

        // Update layers in exact manifest draw order. Each slot keeps showing its
        // previous image until the new one is loaded; a per-slot generation token
        // makes sure a slow, stale load never replaces a newer choice.
        const outfitSlots = ["outfit", "outfit_back"];
        const commitSlot = (slot, url) => {
          const layerEl = layerEls[slot];
          if (url) {
            layerEl.style.backgroundImage = 'url("' + paintUrl(url) + '")';
            layerEl.dataset.active = "true";
            layerEl.dataset.src = url;
          } else {
            layerEl.style.backgroundImage = "none";
            layerEl.dataset.active = "false";
            delete layerEl.dataset.src;
          }
          shown[slot] = url;
        };
        const swapSlots = (slots) => {
          const want = {};
          let changed = false;
          let allReady = true;
          for (const slot of slots) {
            want[slot] = resolveLayerUrl(slot);
            if (want[slot] !== target[slot]) changed = true;
            if (want[slot] && !loadedUrls.has(want[slot])) allReady = false;
          }
          const key = slots[0];
          if (!changed) {
            // Same target as last time: if it is showing, or still loading, nothing to do.
            // If its earlier load failed, fall through and try again.
            const showing = slots.every((slot) => (shown[slot] || null) === want[slot]);
            if (showing || pendingKey[key]) return;
          }
          const gen = (gens[key] = (gens[key] || 0) + 1);
          for (const slot of slots) target[slot] = want[slot];
          const commit = () => {
            for (const slot of slots) commitSlot(slot, want[slot]);
          };
          if (allReady) {
            commit();
            return;
          }
          pendingKey[key] = gen;
          Promise.all(slots.map((slot) => (want[slot] ? loadImage(want[slot]) : Promise.resolve(true)))).then((oks) => {
            if (gens[key] !== gen) return; // a newer choice superseded this load
            pendingKey[key] = 0;
            if (oks.every(Boolean)) commit();
            // On failure keep the previous image(s) for these slots.
          });
        };
        for (const slot of drawOrder) {
          if (outfitSlots.includes(slot)) continue;
          swapSlots([slot]);
        }
        swapSlots(outfitSlots.filter((slot) => drawOrder.includes(slot)));

        const styleObj = styles.find((s) => s.id === state.style) || styles[0];
        const summaryShort =
          styleObj.label +
          " · " +
          getOpt("body").label +
          " · " +
          getOpt("dome").label +
          (getOpt("headwear").id !== "none" ? " · " + getOpt("headwear").label : "");
        summaryLine.textContent = summaryShort;
        stage.setAttribute("aria-label", describeMailmoji());

        if (rebuildPanel || renderedStep !== state.step || renderedStyle !== state.style) {
          buildStepBody();
        } else {
          bodyScroll.querySelectorAll("[data-style-opt]").forEach((b) => {
            b.setAttribute("aria-pressed", b.dataset.styleOpt === state.style ? "true" : "false");
          });
          bodyScroll.querySelectorAll("[data-layer][data-opt]").forEach((b) => {
            const lk = b.dataset.layer;
            const oid = b.dataset.opt;
            b.setAttribute("aria-pressed", state.selections[lk] === oid ? "true" : "false");
          });
        }
      };

      return { frame, update };
    }

    const phoneInst = createFrame("phone");
    const tabletInst = createFrame("tablet");
    instances.push(phoneInst, tabletInst);

    const grid = el("div", { className: "studio-showcase" }, phoneInst.frame, tabletInst.frame);
    const mobileHint = el("p", {
      className: "studio-mobile-hint muted",
      text: "Same live studio runs side-by-side on tablets and desktops.",
    });

    root.replaceChildren(liveRegion, grid, mobileHint);

    let preloadedStep = null;
    let preloadedStyle = null;
    function renderAll(rebuildPanel) {
      for (const inst of instances) inst.update(rebuildPanel);
      if (state.step !== preloadedStep || state.style !== preloadedStyle) {
        preloadedStep = state.step;
        preloadedStyle = state.style;
        preloadStep();
      }
      liveRegion.textContent = describeMailmoji();
    }

    renderAll(true);
  }
})();
