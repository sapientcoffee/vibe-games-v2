(function () {
  "use strict";

  var BASE_W = 1280;
  var BASE_H = 720;

  var stage = document.getElementById("stage");
  var slidesRoot = document.getElementById("slides-root");
  var brandLabel = (stage && stage.getAttribute("data-brand")) || "Vibe Games // Google Cloud";
  var authorLabel = (stage && stage.getAttribute("data-author")) || "Rob Edwards / SapientCoffee";

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  if (stage && !document.getElementById("progress-fill")) {
    stage.insertAdjacentHTML(
      "afterbegin",
      '<div class="progress-track" aria-hidden="true"><div class="progress-fill" id="progress-fill"></div></div>' +
      '<header class="global-header" aria-label="Presentation header">' +
        '<div class="header-brand-wrap">' +
          '<span class="header-dots" aria-hidden="true">' +
            '<span class="header-dot blue"></span>' +
            '<span class="header-dot red"></span>' +
            '<span class="header-dot yellow"></span>' +
            '<span class="header-dot green"></span>' +
          '</span>' +
          '<span class="header-logo">' + escapeHtml(brandLabel) + '</span>' +
        '</div>' +
      '</header>'
    );
  }

  if (stage && !document.getElementById("btn-prev")) {
    stage.insertAdjacentHTML(
      "beforeend",
      '<footer class="global-footer hud-bar" aria-label="Presentation controls">' +
        '<div class="hud-left">' +
          '<div class="hud-brand"><span class="hud-brand-dot" aria-hidden="true"></span><span id="hud-slide-title">Title &amp; Live Demo</span></div>' +
        '</div>' +
        '<div class="hud-controls">' +
          '<button type="button" class="hud-btn" id="btn-prev" aria-label="Previous slide">&larr; Prev</button>' +
          '<div class="slide-counter" id="slide-counter" aria-live="polite">01 / 09</div>' +
          '<button type="button" class="hud-btn" id="btn-next" aria-label="Next slide">Next &rarr;</button>' +
          '<button type="button" class="hud-btn" id="btn-notes" aria-label="Toggle speaker notes" aria-expanded="false">Notes [S]</button>' +
          '<button type="button" class="hud-btn" id="btn-grid" aria-label="Toggle slide grid overview" aria-expanded="false">Grid [G]</button>' +
          '<button type="button" class="hud-btn" id="btn-theme" aria-label="Toggle dark theme" aria-pressed="false">Dark [T]</button>' +
        '</div>' +
        '<div class="hud-right">' +
          '<span class="footer-author">' + escapeHtml(authorLabel) + '</span>' +
        '</div>' +
        '<div class="footer-accent-bar" aria-hidden="true">' +
          '<div class="segment blue"></div>' +
          '<div class="segment red"></div>' +
          '<div class="segment yellow"></div>' +
          '<div class="segment green"></div>' +
        '</div>' +
      '</footer>' +
      '<aside class="notes-drawer" id="notes-drawer" aria-label="Speaker notes" aria-hidden="true" inert>' +
        '<div class="drawer-head"><div class="drawer-title">Speaker Notes</div><button type="button" class="hud-btn" id="btn-close-notes" aria-label="Close speaker notes">Esc &times;</button></div>' +
        '<div class="drawer-meta" id="notes-meta">Slide 01 / 09</div>' +
        '<div class="drawer-body" id="notes-body"></div>' +
      '</aside>' +
      '<section class="grid-modal" id="grid-modal" role="dialog" aria-modal="true" aria-label="Slide grid overview" aria-hidden="true">' +
        '<div class="grid-head">' +
          '<div><div class="kicker" style="margin-bottom:2px;"><span class="kicker-dot"></span>Deck Navigator</div><h2 class="slide-title" style="font-size:24px;">All Slides</h2></div>' +
          '<button type="button" class="hud-btn" id="btn-close-grid" aria-label="Close slide grid">Close [Esc]</button>' +
        '</div>' +
        '<div class="grid-cards" id="grid-cards"></div>' +
      '</section>'
    );
  }

  var slides = Array.prototype.slice.call(document.querySelectorAll(".slide"));
  var totalSlides = slides.length;
  var progressFill = document.getElementById("progress-fill");
  var slideCounter = document.getElementById("slide-counter");
  var hudSlideTitle = document.getElementById("hud-slide-title");
  var headerSectionTag = document.getElementById("header-section-tag");

  var btnPrev = document.getElementById("btn-prev");
  var btnNext = document.getElementById("btn-next");
  var btnNotes = document.getElementById("btn-notes");
  var btnGrid = document.getElementById("btn-grid");
  var btnTheme = document.getElementById("btn-theme");
  var btnCloseNotes = document.getElementById("btn-close-notes");
  var btnCloseGrid = document.getElementById("btn-close-grid");

  var notesDrawer = document.getElementById("notes-drawer");
  var notesMeta = document.getElementById("notes-meta");
  var notesBody = document.getElementById("notes-body");
  var gridModal = document.getElementById("grid-modal");
  var gridCards = document.getElementById("grid-cards");

  var currentIndex = 1;

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function scaleStage() {
    var vw = window.innerWidth || BASE_W;
    var vh = window.innerHeight || BASE_H;
    var scale = Math.min(vw / BASE_W, vh / BASE_H);
    stage.style.transform = "scale(" + scale.toFixed(4) + ")";
  }

  function parseHash() {
    var raw = (window.location.hash || "").trim();
    var match = raw.match(/^#(?:slide-)?(\d+)$/i);
    if (!match) {
      return null;
    }
    var num = parseInt(match[1], 10);
    if (isNaN(num) || num < 1 || num > totalSlides) {
      return null;
    }
    return num;
  }

  function syncUrlHash(index) {
    var desired = "#slide-" + index;
    if (window.location.hash === desired) {
      return;
    }
    try {
      window.history.replaceState(null, "", desired);
    } catch (err) {
      window.location.hash = "slide-" + index;
    }
  }

  function applyTheme(theme) {
    var isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    if (stage) {
      stage.setAttribute("data-theme", isDark ? "dark" : "light");
    }
    if (btnTheme) {
      btnTheme.textContent = isDark ? "Light [T]" : "Dark [T]";
      btnTheme.setAttribute("aria-pressed", isDark ? "true" : "false");
      btnTheme.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
      btnTheme.classList.toggle("is-active", isDark);
    }
  }

  function toggleTheme() {
    var current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  function updateSpeakerNotes(slideEl, index) {
    var title = slideEl.getAttribute("data-title") || ("Slide " + index);
    var notesEl = slideEl.querySelector(".speaker-notes");
    notesMeta.textContent = "Slide " + pad2(index) + " / " + pad2(totalSlides) + " | " + title;
    notesBody.innerHTML = notesEl ? notesEl.innerHTML : "<p>No speaker notes for this slide.</p>";
  }

  function renderGridCards() {
    gridCards.innerHTML = "";
    slides.forEach(function (slideEl, idx) {
      var num = idx + 1;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "grid-card" + (num === currentIndex ? " is-current" : "");
      btn.setAttribute("data-target-slide", String(num));

      var top = document.createElement("div");
      top.className = "grid-card-top";

      var numSpan = document.createElement("span");
      numSpan.className = "grid-card-num";
      numSpan.textContent = slideEl.getAttribute("data-kicker") || (pad2(num) + " / SLIDE");

      var badge = document.createElement("span");
      badge.className = "pill " + (num === currentIndex ? "pill-blue" : "pill-neutral");
      badge.textContent = num === currentIndex ? "ACTIVE" : ("#" + num);

      top.appendChild(numSpan);
      top.appendChild(badge);

      var titleEl = document.createElement("div");
      titleEl.className = "grid-card-title";
      titleEl.textContent = slideEl.getAttribute("data-title") || ("Slide " + num);

      var summaryEl = document.createElement("div");
      summaryEl.className = "grid-card-summary";
      summaryEl.textContent = slideEl.getAttribute("data-summary") || "";

      btn.appendChild(top);
      btn.appendChild(titleEl);
      btn.appendChild(summaryEl);

      btn.addEventListener("click", function () {
        goTo(num, { syncHash: true });
        setGridOpen(false);
      });

      gridCards.appendChild(btn);
    });
  }

  function safeFocus(el) {
    if (!el || typeof el.focus !== "function") {
      return;
    }
    try {
      el.focus({ preventScroll: true });
    } catch (err) {
      el.focus();
    }
  }

  function setNotesOpen(open) {
    if (open) {
      setGridOpen(false);
    }
    notesDrawer.classList.toggle("is-open", open);
    notesDrawer.setAttribute("aria-hidden", open ? "false" : "true");
    if (open) {
      notesDrawer.removeAttribute("inert");
    } else {
      notesDrawer.setAttribute("inert", "");
    }
    btnNotes.classList.toggle("is-active", open);
    btnNotes.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && btnCloseNotes) {
      safeFocus(btnCloseNotes);
    }
  }

  function setGridOpen(open) {
    if (open) {
      setNotesOpen(false);
      renderGridCards();
    }
    gridModal.classList.toggle("is-open", open);
    gridModal.setAttribute("aria-hidden", open ? "false" : "true");
    btnGrid.classList.toggle("is-active", open);
    btnGrid.setAttribute("aria-expanded", open ? "true" : "false");
    if (slidesRoot) {
      if (open) {
        slidesRoot.setAttribute("inert", "");
      } else {
        slidesRoot.removeAttribute("inert");
      }
    }
    if (open && btnCloseGrid) {
      safeFocus(btnCloseGrid);
    }
  }

  function closeOverlays() {
    var wasNotes = notesDrawer.classList.contains("is-open");
    var wasGrid = gridModal.classList.contains("is-open");
    setNotesOpen(false);
    setGridOpen(false);
    if (stage) {
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    }
    if (wasGrid && btnGrid) {
      safeFocus(btnGrid);
    } else if (wasNotes && btnNotes) {
      safeFocus(btnNotes);
    }
  }

  function goTo(index, opts) {
    var options = opts || {};
    var clamped = Math.max(1, Math.min(totalSlides, index));
    var animate = options.animate === true;
    currentIndex = clamped;

    slides.forEach(function (slideEl, idx) {
      var active = (idx + 1) === clamped;
      slideEl.classList.remove("is-animated");
      slideEl.classList.toggle("is-active", active);
      slideEl.setAttribute("aria-hidden", active ? "false" : "true");
      if (active && animate) {
        void slideEl.offsetWidth;
        slideEl.classList.add("is-animated");
      }
    });

    var activeSlide = slides[clamped - 1];
    var title = activeSlide.getAttribute("data-title") || ("Slide " + clamped);
    var kicker = activeSlide.getAttribute("data-kicker") || (pad2(clamped) + " / SLIDE");

    slideCounter.textContent = pad2(clamped) + " / " + pad2(totalSlides);
    hudSlideTitle.textContent = title;
    if (headerSectionTag) {
      headerSectionTag.textContent = kicker;
    }
    progressFill.style.width = ((clamped / totalSlides) * 100).toFixed(2) + "%";
    updateSpeakerNotes(activeSlide, clamped);

    if (gridModal.classList.contains("is-open")) {
      renderGridCards();
    }

    if (options.syncHash !== false) {
      syncUrlHash(clamped);
    }
  }

  function nextSlide() {
    goTo(currentIndex + 1, { syncHash: true, animate: true });
  }

  function prevSlide() {
    goTo(currentIndex - 1, { syncHash: true, animate: true });
  }

  /* Graceful fallback if a replaced <img> asset fails to load */
  function bindMediaFallbacks() {
    var imgs = document.querySelectorAll("img");
    Array.prototype.forEach.call(imgs, function (img) {
      img.addEventListener("error", function () {
        if (img.getAttribute("data-fallback-applied") === "true") {
          return;
        }
        img.setAttribute("data-fallback-applied", "true");
        var box = document.createElement("div");
        box.className = "media-fallback";
        box.textContent = "Asset pending: " + (img.getAttribute("src") || "image");
        if (img.parentNode) {
          img.parentNode.replaceChild(box, img);
        }
      });
    });
  }

  btnPrev.addEventListener("click", prevSlide);
  btnNext.addEventListener("click", nextSlide);
  btnNotes.addEventListener("click", function () {
    setNotesOpen(!notesDrawer.classList.contains("is-open"));
  });
  btnGrid.addEventListener("click", function () {
    setGridOpen(!gridModal.classList.contains("is-open"));
  });
  if (btnTheme) {
    btnTheme.addEventListener("click", toggleTheme);
  }
  btnCloseNotes.addEventListener("click", function () {
    setNotesOpen(false);
    safeFocus(btnNotes);
  });
  btnCloseGrid.addEventListener("click", function () {
    setGridOpen(false);
    safeFocus(btnGrid);
  });

  window.addEventListener("hashchange", function () {
    var parsed = parseHash();
    if (parsed !== null && parsed !== currentIndex) {
      goTo(parsed, { syncHash: false });
    }
  });

  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select" || (e.target && e.target.isContentEditable)) {
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      closeOverlays();
      return;
    }

    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      setNotesOpen(!notesDrawer.classList.contains("is-open"));
      return;
    }

    if (e.key === "g" || e.key === "G") {
      e.preventDefault();
      setGridOpen(!gridModal.classList.contains("is-open"));
      return;
    }

    if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      toggleTheme();
      return;
    }

    if (gridModal.classList.contains("is-open")) {
      return;
    }

    if (e.key === "ArrowRight" || e.key === "PageDown" || e.code === "Space" || e.key === " ") {
      e.preventDefault();
      nextSlide();
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      prevSlide();
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo(1, { syncHash: true });
    } else if (e.key === "End") {
      e.preventDefault();
      goTo(totalSlides, { syncHash: true });
    }
  });

  /* Auto-render slide headers from data-kicker / data-heading / data-source when not hand-authored */
  function hydrateSlideHeaders() {
    slides.forEach(function (slideEl) {
      var heading = slideEl.getAttribute("data-heading");
      if (!heading || slideEl.querySelector(".slide-header")) {
        return;
      }
      var kicker = slideEl.getAttribute("data-kicker") || "";
      var sub = slideEl.getAttribute("data-subtitle") || "";
      var source = slideEl.getAttribute("data-source") || "";
      var header = document.createElement("header");
      header.className = "slide-header";
      header.innerHTML =
        '<div class="header-row">' +
          '<div>' +
            '<div class="kicker"><span class="kicker-dot"></span>' + escapeHtml(kicker) + '</div>' +
            '<h2 class="slide-title"></h2>' +
            (sub ? '<p class="slide-subtitle"></p>' : '') +
          '</div>' +
          (source ? '<div class="header-pill"></div>' : '') +
        '</div>';
      header.querySelector(".slide-title").textContent = heading;
      if (sub) {
        header.querySelector(".slide-subtitle").textContent = sub;
      }
      if (source) {
        header.querySelector(".header-pill").textContent = source;
      }
      slideEl.insertBefore(header, slideEl.firstChild);
    });
  }

  /* Populate crisp Google Cloud-styled default SVG previews for unreplaced template slots */
  function hydrateDefaultVisuals() {
    var svgs = {
      hero:
        '<svg viewBox="0 0 490 410" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Google Cloud Gemini ADK workspace and tool-call trace visualization">' +
          '<rect width="490" height="410" rx="12" fill="var(--bg-stage)"/>' +
          '<rect x="12" y="12" width="466" height="34" rx="8" fill="#202124"/>' +
          '<circle cx="30" cy="29" r="5" fill="#ea4335"/>' +
          '<circle cx="46" cy="29" r="5" fill="#fbbc04"/>' +
          '<circle cx="62" cy="29" r="5" fill="#34a853"/>' +
          '<text x="82" y="33" fill="#dadce0" font-family="ui-monospace, monospace" font-size="11">cloud.run / live-adk-agent</text>' +
          '<rect x="382" y="19" width="84" height="20" rx="10" fill="rgba(52,168,83,0.22)" stroke="#34a853"/>' +
          '<text x="424" y="33" text-anchor="middle" fill="#81c995" font-family="ui-monospace, monospace" font-size="10" font-weight="700">ADK LIVE</text>' +

          '<rect x="12" y="58" width="272" height="232" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="28" y="83" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13.5" font-weight="700">Primary User Workflow</text>' +
          '<rect x="28" y="96" width="240" height="48" rx="8" fill="var(--gc-blue-soft)" stroke="var(--gc-blue-border)"/>' +
          '<text x="40" y="116" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="10" font-weight="700">USER INTENT</text>' +
          '<text x="40" y="133" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5">Analyze request, verify policy, draft plan</text>' +
          '<rect x="28" y="156" width="240" height="120" rx="8" fill="var(--bg-stage)" stroke="var(--gc-green-border)"/>' +
          '<text x="40" y="176" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="10" font-weight="700">GROUNDED STRUCTURED OUTPUT</text>' +
          '<rect x="40" y="188" width="206" height="9" rx="4.5" fill="var(--border-subtle)"/>' +
          '<rect x="40" y="205" width="172" height="9" rx="4.5" fill="var(--border-subtle)"/>' +
          '<rect x="40" y="222" width="136" height="9" rx="4.5" fill="var(--border-subtle)"/>' +
          '<rect x="40" y="242" width="102" height="24" rx="6" fill="#1a73e8"/>' +
          '<text x="91" y="258" text-anchor="middle" fill="#ffffff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="700">Approve Plan</text>' +

          '<rect x="296" y="58" width="182" height="232" rx="10" fill="var(--bg-surface)" stroke="#4285f4" stroke-width="1.4"/>' +
          '<text x="310" y="83" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="11" font-weight="700">AGENT TRACE</text>' +
          '<rect x="310" y="96" width="154" height="52" rx="8" fill="var(--gc-blue-soft)" stroke="var(--gc-blue-border)"/>' +
          '<text x="320" y="117" fill="var(--text-primary)" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">fetch_context()</text>' +
          '<text x="320" y="135" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="10">142ms | 4 records</text>' +
          '<rect x="310" y="158" width="154" height="52" rx="8" fill="var(--gc-green-soft)" stroke="var(--gc-green-border)"/>' +
          '<text x="320" y="179" fill="var(--text-primary)" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">validate_rules()</text>' +
          '<text x="320" y="197" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="10">88ms | schema OK</text>' +
          '<rect x="310" y="220" width="154" height="56" rx="8" fill="var(--gc-yellow-soft)" stroke="var(--gc-yellow-border)"/>' +
          '<text x="320" y="241" fill="var(--gc-yellow-deep)" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">hitl_confirm()</text>' +
          '<text x="320" y="259" fill="var(--text-secondary)" font-family="ui-monospace, monospace" font-size="10">awaiting user OK</text>' +

          '<rect x="12" y="302" width="466" height="96" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="28" y="324" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="10" font-weight="700">RUNTIME TELEMETRY &amp; VERIFICATION SIGNALS</text>' +
          '<rect x="28" y="335" width="136" height="52" rx="8" fill="var(--gc-green-soft)" stroke="var(--gc-green-border)"/>' +
          '<text x="40" y="358" fill="var(--gc-green-deep)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="800">0 Errors</text>' +
          '<text x="40" y="376" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="10">Console &amp; HTTP 5xx</text>' +
          '<rect x="176" y="335" width="138" height="52" rx="8" fill="var(--gc-blue-soft)" stroke="var(--gc-blue-border)"/>' +
          '<text x="188" y="358" fill="var(--gc-blue-deep)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="800">Dual Mode</text>' +
          '<text x="188" y="376" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="10">Live + Fixtures</text>' +
          '<rect x="326" y="335" width="136" height="52" rx="8" fill="var(--gc-yellow-soft)" stroke="var(--gc-yellow-border)"/>' +
          '<text x="338" y="358" fill="var(--gc-yellow-deep)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="800">100% CUJs</text>' +
          '<text x="338" y="376" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="10">ADK Eval + E2E</text>' +
        '</svg>',

      arch:
        '<svg viewBox="0 0 1160 375" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Google Cloud and ADK system architecture diagram">' +
          '<defs>' +
            '<marker id="arrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#1a73e8"/></marker>' +
            '<marker id="arrowGreen" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#34a853"/></marker>' +
            '<marker id="arrowYellow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbc04"/></marker>' +
          '</defs>' +

          '<rect x="16" y="20" width="322" height="334" rx="14" fill="var(--bg-stage)" stroke="#4285f4" stroke-width="2"/>' +
          '<text x="36" y="50" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="12" font-weight="700">CLIENT LAYER // PORT 5173</text>' +
          '<text x="36" y="76" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="700">React + Vite + TS</text>' +
          '<rect x="36" y="96" width="282" height="72" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="50" y="122" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">Domain Workspace UI</text>' +
          '<text x="50" y="146" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="11.5">M3 Expressive + data-testid="*"</text>' +
          '<rect x="36" y="182" width="282" height="74" rx="10" fill="var(--gc-blue-soft)" stroke="var(--gc-blue-border)"/>' +
          '<text x="50" y="208" fill="var(--gc-blue-deep)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">Visible Agent Activity Trace</text>' +
          '<text x="50" y="232" fill="var(--text-secondary)" font-family="ui-monospace, monospace" font-size="11.5">Tool calls, citations, HITL gate</text>' +
          '<rect x="36" y="270" width="282" height="62" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="50" y="298" fill="var(--text-primary)" font-family="ui-monospace, monospace" font-size="12.5" font-weight="700">Live ADK vs Fixture Mode</text>' +
          '<text x="50" y="317" fill="var(--text-muted)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5">Zero-flake replay switch in header</text>' +

          '<line x1="338" y1="146" x2="408" y2="146" stroke="#1a73e8" stroke-width="2.4" marker-end="url(#arrowBlue)"/>' +
          '<line x1="408" y1="220" x2="338" y2="220" stroke="#34a853" stroke-width="2.4" stroke-dasharray="6 4" marker-end="url(#arrowGreen)"/>' +

          '<rect x="414" y="20" width="332" height="334" rx="14" fill="var(--bg-stage)" stroke="#34a853" stroke-width="2"/>' +
          '<text x="434" y="50" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="12" font-weight="700">ORCHESTRATION // PORT 8000</text>' +
          '<text x="434" y="76" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="700">FastAPI + Python ADK</text>' +
          '<rect x="434" y="96" width="292" height="72" rx="10" fill="var(--bg-surface)" stroke="var(--gc-blue-border)"/>' +
          '<text x="448" y="122" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">Root &amp; Specialist ADK Agents</text>' +
          '<text x="448" y="146" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="11.5">Typed Pydantic tools &amp; routing</text>' +
          '<rect x="434" y="182" width="292" height="74" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="448" y="208" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">API Gateway &amp; SSE Streamer</text>' +
          '<text x="448" y="232" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="11.5">GET /api/health | Strict CORS</text>' +
          '<rect x="434" y="270" width="292" height="62" rx="10" fill="var(--gc-green-soft)" stroke="var(--gc-green-border)"/>' +
          '<text x="448" y="298" fill="var(--gc-green-deep)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">HITL Policy &amp; Audit Guard</text>' +
          '<text x="448" y="317" fill="var(--text-secondary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5">State mutations require explicit OK</text>' +

          '<line x1="746" y1="74" x2="816" y2="74" stroke="#1a73e8" stroke-width="2.4" marker-end="url(#arrowBlue)"/>' +
          '<line x1="746" y1="186" x2="816" y2="186" stroke="#fbbc04" stroke-width="2.4" marker-end="url(#arrowYellow)"/>' +
          '<line x1="746" y1="298" x2="816" y2="298" stroke="#34a853" stroke-width="2.4" marker-end="url(#arrowGreen)"/>' +

          '<rect x="822" y="20" width="322" height="102" rx="12" fill="var(--bg-surface)" stroke="#4285f4" stroke-width="1.8"/>' +
          '<text x="842" y="48" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="11" font-weight="700">GOOGLE CLOUD // VERTEX AI</text>' +
          '<text x="842" y="75" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="700">Gemini 4 Neon (Vertex / API)</text>' +
          '<text x="842" y="100" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="11.5">MODEL_ID via .env | location=global</text>' +

          '<rect x="822" y="136" width="322" height="102" rx="12" fill="var(--bg-surface)" stroke="#fbbc04" stroke-width="1.8"/>' +
          '<text x="842" y="164" fill="var(--gc-yellow-deep)" font-family="ui-monospace, monospace" font-size="11" font-weight="700">GROUNDING &amp; TOOLS</text>' +
          '<text x="842" y="191" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="700">Domain APIs &amp; Search</text>' +
          '<text x="842" y="216" fill="var(--text-muted)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12.5">Typed tools with verifiable citations</text>' +

          '<rect x="822" y="252" width="322" height="102" rx="12" fill="var(--bg-surface)" stroke="#34a853" stroke-width="1.8"/>' +
          '<text x="842" y="280" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="11" font-weight="700">VERIFICATION LAYER</text>' +
          '<text x="842" y="307" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="700">Eval Sets &amp; Seeded Fixtures</text>' +
          '<text x="842" y="332" fill="var(--text-muted)" font-family="ui-monospace, monospace" font-size="11.5">APP_MODE=fixture | agents-cli eval</text>' +
        '</svg>',

      swarm:
        '<svg viewBox="0 0 520 275" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Swarm coordinator and parallel worker lanes diagram">' +
          '<rect width="520" height="275" fill="var(--bg-stage)"/>' +
          '<rect x="166" y="14" width="188" height="48" rx="10" fill="#1a73e8"/>' +
          '<text x="260" y="35" text-anchor="middle" fill="#ffffff" font-family="ui-monospace, monospace" font-size="12.5" font-weight="700">@coordinator</text>' +
          '<text x="260" y="52" text-anchor="middle" fill="#e8f0fe" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Board orchestration &amp; handoffs</text>' +

          '<line x1="210" y1="62" x2="90" y2="104" stroke="#4285f4" stroke-width="2"/>' +
          '<line x1="260" y1="62" x2="260" y2="104" stroke="#fbbc04" stroke-width="2"/>' +
          '<line x1="310" y1="62" x2="430" y2="104" stroke="#ea4335" stroke-width="2"/>' +

          '<rect x="16" y="106" width="148" height="84" rx="10" fill="var(--bg-surface)" stroke="#4285f4" stroke-width="2"/>' +
          '<text x="30" y="130" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@agent-backend</text>' +
          '<text x="30" y="152" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12">Owns: backend/</text>' +
          '<text x="30" y="172" fill="var(--text-muted)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5">ADK tools &amp; evals</text>' +

          '<rect x="186" y="106" width="148" height="84" rx="10" fill="var(--bg-surface)" stroke="#fbbc04" stroke-width="2"/>' +
          '<text x="200" y="130" fill="var(--gc-yellow-deep)" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@frontend-ui</text>' +
          '<text x="200" y="152" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12">Owns: frontend/</text>' +
          '<text x="200" y="172" fill="var(--text-muted)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5">React M3 &amp; Trace UI</text>' +

          '<rect x="356" y="106" width="148" height="84" rx="10" fill="var(--bg-surface)" stroke="#ea4335" stroke-width="2"/>' +
          '<text x="370" y="130" fill="var(--gc-red-deep)" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@verifier</text>' +
          '<text x="370" y="152" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12">Read-Only QA</text>' +
          '<text x="370" y="172" fill="var(--text-muted)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5">Evals &amp; E2E CUJs</text>' +

          '<line x1="90" y1="190" x2="180" y2="218" stroke="var(--text-muted)" stroke-width="1.6" stroke-dasharray="4 3"/>' +
          '<line x1="260" y1="190" x2="260" y2="218" stroke="var(--text-muted)" stroke-width="1.6" stroke-dasharray="4 3"/>' +
          '<line x1="430" y1="190" x2="340" y2="218" stroke="var(--text-muted)" stroke-width="1.6" stroke-dasharray="4 3"/>' +

          '<rect x="16" y="218" width="488" height="42" rx="9" fill="var(--gc-green-soft)" stroke="#34a853" stroke-width="1.8"/>' +
          '<text x="260" y="244" text-anchor="middle" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700">Shared Swarm Board: Disjoint Worktrees, Zero File Conflicts</text>' +
        '</svg>',

      trace:
        '<svg viewBox="0 0 420 185" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Agent tool-call trace evidence preview">' +
          '<rect width="420" height="185" fill="var(--bg-stage)"/>' +
          '<rect x="14" y="14" width="392" height="157" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="30" y="38" fill="var(--gc-blue-deep)" font-family="ui-monospace, monospace" font-size="11" font-weight="700">02_AGENT_TRACE.PNG // LIVE TOOL EVENTS</text>' +
          '<rect x="30" y="52" width="360" height="32" rx="7" fill="var(--gc-blue-soft)" stroke="var(--gc-blue-border)"/>' +
          '<text x="42" y="72" fill="var(--text-primary)" font-family="ui-monospace, monospace" font-size="11">tool: retrieve_policy(id="P-402") -&gt; 94ms</text>' +
          '<rect x="30" y="92" width="360" height="32" rx="7" fill="var(--gc-green-soft)" stroke="var(--gc-green-border)"/>' +
          '<text x="42" y="112" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="11">tool: score_compliance() -&gt; PASS (2 citations)</text>' +
          '<rect x="30" y="132" width="184" height="24" rx="6" fill="var(--gc-green-soft)" stroke="var(--gc-green-border)"/>' +
          '<text x="42" y="148" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">STREAM COMPLETE GATE OK</text>' +
        '</svg>',

      result:
        '<svg viewBox="0 0 420 185" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Grounded result evidence preview">' +
          '<rect width="420" height="185" fill="var(--bg-stage)"/>' +
          '<rect x="14" y="14" width="392" height="157" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)"/>' +
          '<text x="30" y="38" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="11" font-weight="700">04_RESULT.PNG // GROUNDED FINAL OUTPUT</text>' +
          '<rect x="30" y="52" width="224" height="104" rx="8" fill="var(--bg-stage)" stroke="var(--border-subtle)"/>' +
          '<text x="42" y="75" fill="var(--text-primary)" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12.5" font-weight="700">Structured Recommendation</text>' +
          '<rect x="42" y="88" width="186" height="8" rx="4" fill="var(--border-subtle)"/>' +
          '<rect x="42" y="103" width="152" height="8" rx="4" fill="var(--border-subtle)"/>' +
          '<rect x="42" y="122" width="96" height="23" rx="6" fill="#34a853"/>' +
          '<text x="90" y="138" text-anchor="middle" fill="#ffffff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="700">Approved</text>' +
          '<rect x="266" y="52" width="124" height="104" rx="8" fill="var(--gc-green-soft)" stroke="var(--gc-green-border)"/>' +
          '<text x="278" y="76" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">AUDIT TRAIL</text>' +
          '<text x="278" y="103" fill="var(--text-primary)" font-family="ui-monospace, monospace" font-size="10.5">Citations: 3</text>' +
          '<text x="278" y="127" fill="var(--gc-green-deep)" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">HTTP: 200 OK</text>' +
        '</svg>',

      link:
        '<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="External link icon">' +
          '<rect width="60" height="60" rx="12" fill="var(--gc-blue-soft)"/>' +
          '<path d="M25 35l10-10M27 21h12v12M35 33v4a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4h4" fill="none" stroke="var(--gc-blue-deep)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>',

      doc:
        '<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Document walkthrough icon">' +
          '<rect width="60" height="60" rx="12" fill="var(--gc-green-soft)"/>' +
          '<path d="M21 15h13l8 8v22a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3z" fill="none" stroke="var(--gc-green-deep)" stroke-width="2.8" stroke-linejoin="round"/>' +
          '<path d="M34 15v8h8M24 31h12M24 38h9" fill="none" stroke="var(--gc-blue-deep)" stroke-width="2.8" stroke-linecap="round"/>' +
        '</svg>'
    };
    var nodes = document.querySelectorAll("[data-default-svg]");
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.children.length > 0) {
        return;
      }
      var key = el.getAttribute("data-default-svg");
      if (key && svgs[key]) {
        el.innerHTML = svgs[key];
      }
    });
  }

  window.addEventListener("resize", scaleStage);

  applyTheme((stage && stage.getAttribute("data-theme")) || "light");
  hydrateSlideHeaders();
  hydrateDefaultVisuals();
  scaleStage();
  bindMediaFallbacks();
  var initialSlide = parseHash() || 1;
  goTo(initialSlide, { syncHash: true });
})();
