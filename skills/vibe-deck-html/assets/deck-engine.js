(function () {
  "use strict";

  var BASE_W = 1280;
  var BASE_H = 720;

  var stage = document.getElementById("stage");
  if (stage && !document.getElementById("progress-fill")) {
    stage.insertAdjacentHTML(
      "afterbegin",
      '<div class="progress-track" aria-hidden="true"><div class="progress-fill" id="progress-fill"></div></div>'
    );
  }
  if (stage && !document.getElementById("btn-prev")) {
    stage.insertAdjacentHTML(
      "beforeend",
      '<footer class="hud-bar" aria-label="Presentation controls">' +
        '<div class="hud-left">' +
          '<div class="hud-brand"><span class="hud-brand-dot" aria-hidden="true"></span><span id="hud-slide-title">Title &amp; Live Demo</span></div>' +
          '<div class="hud-hints" aria-hidden="true"><span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> Navigate</span><span><kbd>S</kbd> Notes</span><span><kbd>G</kbd> Grid</span></div>' +
        '</div>' +
        '<div class="hud-controls">' +
          '<button type="button" class="hud-btn" id="btn-prev" aria-label="Previous slide">&larr; Prev</button>' +
          '<div class="slide-counter" id="slide-counter" aria-live="polite">01 / 09</div>' +
          '<button type="button" class="hud-btn" id="btn-next" aria-label="Next slide">Next &rarr;</button>' +
          '<button type="button" class="hud-btn" id="btn-notes" aria-label="Toggle speaker notes" aria-expanded="false">Notes [S]</button>' +
          '<button type="button" class="hud-btn" id="btn-grid" aria-label="Toggle slide grid overview" aria-expanded="false">Grid [G]</button>' +
        '</div>' +
      '</footer>' +
      '<aside class="notes-drawer" id="notes-drawer" aria-label="Speaker notes" aria-hidden="true">' +
        '<div class="drawer-head"><div class="drawer-title">Speaker Notes</div><button type="button" class="hud-btn" id="btn-close-notes" aria-label="Close speaker notes">Esc &times;</button></div>' +
        '<div class="drawer-meta" id="notes-meta">Slide 01 / 09</div>' +
        '<div class="drawer-body" id="notes-body"></div>' +
      '</aside>' +
      '<section class="grid-modal" id="grid-modal" role="dialog" aria-modal="true" aria-label="Slide grid overview" aria-hidden="true">' +
        '<div class="grid-head">' +
          '<div><div class="kicker" style="margin-bottom:2px;"><span class="kicker-dot"></span>Deck Navigator</div><h2 class="slide-title" style="font-size:24px;">All 9 Competition Slides</h2></div>' +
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

  var btnPrev = document.getElementById("btn-prev");
  var btnNext = document.getElementById("btn-next");
  var btnNotes = document.getElementById("btn-notes");
  var btnGrid = document.getElementById("btn-grid");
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
      badge.className = "pill " + (num === currentIndex ? "pill-cyan" : "pill-neutral");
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

  function setNotesOpen(open) {
    if (open) {
      setGridOpen(false);
    }
    notesDrawer.classList.toggle("is-open", open);
    notesDrawer.setAttribute("aria-hidden", open ? "false" : "true");
    btnNotes.classList.toggle("is-active", open);
    btnNotes.setAttribute("aria-expanded", open ? "true" : "false");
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
  }

  function closeOverlays() {
    setNotesOpen(false);
    setGridOpen(false);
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

    slideCounter.textContent = pad2(clamped) + " / " + pad2(totalSlides);
    hudSlideTitle.textContent = title;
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
  btnCloseNotes.addEventListener("click", function () {
    setNotesOpen(false);
  });
  btnCloseGrid.addEventListener("click", function () {
    setGridOpen(false);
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
            '<div class="kicker"><span class="kicker-dot"></span>' + kicker + '</div>' +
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

  /* Populate lightweight default SVG previews for any unreplaced template slots */
  function hydrateDefaultVisuals() {
    var svgs = {
      hero: '<svg viewBox="0 0 490 430" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Agentic workspace and tool-call trace visualization"><defs><linearGradient id="heroGrad1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#22d3ee"/></linearGradient><linearGradient id="heroGrad2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="490" height="430" rx="14" fill="#091022"/><rect x="14" y="14" width="462" height="34" rx="9" fill="#121c36" stroke="#29385f"/><circle cx="32" cy="31" r="5" fill="#fb7185"/><circle cx="48" cy="31" r="5" fill="#fbbf24"/><circle cx="64" cy="31" r="5" fill="#34d399"/><text x="86" y="35" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="11">workspace.local / live-agent-trace</text><rect x="386" y="21" width="78" height="20" rx="10" fill="rgba(52,211,153,0.18)" stroke="#34d399"/><text x="401" y="35" fill="#a7f3d0" font-family="ui-monospace, monospace" font-size="10" font-weight="700">ADK LIVE</text><rect x="14" y="60" width="272" height="236" rx="12" fill="url(#heroGrad2)" stroke="#29385f"/><text x="30" y="86" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="700">Primary User Workflow</text><rect x="30" y="98" width="240" height="46" rx="8" fill="#0b1328" stroke="#334155"/><text x="42" y="118" fill="#38bdf8" font-family="ui-monospace, monospace" font-size="10">USER INTENT</text><text x="42" y="134" fill="#cbd5e1" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Analyze request, verify policy, draft plan</text><rect x="30" y="156" width="240" height="124" rx="8" fill="#0b1328" stroke="#34d399" stroke-opacity="0.45"/><text x="42" y="176" fill="#34d399" font-family="ui-monospace, monospace" font-size="10" font-weight="700">GROUNDED STRUCTURED OUTPUT</text><rect x="42" y="190" width="208" height="10" rx="5" fill="#334155"/><rect x="42" y="208" width="176" height="10" rx="5" fill="#334155"/><rect x="42" y="246" width="94" height="22" rx="6" fill="url(#heroGrad1)"/><text x="54" y="261" fill="#ffffff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="700">Approve Plan</text><rect x="298" y="60" width="178" height="236" rx="12" fill="#0f1933" stroke="#6366f1" stroke-opacity="0.55"/><text x="312" y="86" fill="#a5b4fc" font-family="ui-monospace, monospace" font-size="11" font-weight="700">AGENT TRACE</text><rect x="312" y="98" width="150" height="52" rx="8" fill="#132042" stroke="#38bdf8" stroke-opacity="0.45"/><text x="322" y="119" fill="#f8fafc" font-family="ui-monospace, monospace" font-size="10" font-weight="700">fetch_context()</text><text x="322" y="137" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10">142ms | 4 records</text><rect x="312" y="160" width="150" height="52" rx="8" fill="#132042" stroke="#6366f1" stroke-opacity="0.55"/><text x="322" y="181" fill="#f8fafc" font-family="ui-monospace, monospace" font-size="10" font-weight="700">validate_rules()</text><text x="322" y="199" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10">88ms | schema OK</text><rect x="312" y="222" width="150" height="58" rx="8" fill="#132042" stroke="#fbbf24" stroke-opacity="0.55"/><text x="322" y="243" fill="#fde68a" font-family="ui-monospace, monospace" font-size="10" font-weight="700">hitl_confirm()</text><text x="322" y="261" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="10">awaiting user OK</text><rect x="14" y="308" width="462" height="108" rx="12" fill="#0d1730" stroke="#29385f"/><text x="30" y="332" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10" font-weight="700">RUNTIME TELEMETRY &amp; VERIFICATION SIGNALS</text><rect x="30" y="346" width="132" height="54" rx="8" fill="#132042"/><text x="44" y="370" fill="#34d399" font-family="ui-sans-serif, system-ui, sans-serif" font-size="19" font-weight="800">0 Errors</text><text x="44" y="388" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10">Console &amp; HTTP 5xx</text><rect x="176" y="346" width="136" height="54" rx="8" fill="#132042"/><text x="190" y="370" fill="#22d3ee" font-family="ui-sans-serif, system-ui, sans-serif" font-size="19" font-weight="800">Dual Mode</text><text x="190" y="388" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10">Live + Fixtures</text><rect x="326" y="346" width="134" height="54" rx="8" fill="#132042"/><text x="340" y="370" fill="#a5b4fc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="19" font-weight="800">100% CUJs</text><text x="340" y="388" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10">ADK Eval + E2E</text></svg>',
      arch: '<svg viewBox="0 0 1160 380" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="System and ADK agent architecture diagram"><defs><marker id="arrowCyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#22d3ee"/></marker><marker id="arrowIndigo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#818cf8"/></marker><marker id="arrowEmerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399"/></marker></defs><rect x="18" y="26" width="320" height="328" rx="16" fill="#111d38" stroke="#38bdf8" stroke-width="1.6"/><text x="38" y="56" fill="#22d3ee" font-family="ui-monospace, monospace" font-size="12" font-weight="700">CLIENT LAYER // PORT 5173</text><text x="38" y="82" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="750">React + Vite + TS</text><rect x="38" y="102" width="280" height="72" rx="10" fill="#0b1328" stroke="#334155"/><text x="52" y="128" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">Domain Workspace UI</text><text x="52" y="152" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="11">M3 Expressive + data-testid="*"</text><rect x="38" y="188" width="280" height="76" rx="10" fill="#0b1328" stroke="#6366f1" stroke-opacity="0.7"/><text x="52" y="214" fill="#c7d2fe" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">Visible Agent Activity Trace</text><text x="52" y="238" fill="#34d399" font-family="ui-monospace, monospace" font-size="11">Tool calls, citations, HITL gate</text><rect x="38" y="278" width="280" height="54" rx="10" fill="#132042" stroke="#29385f"/><text x="52" y="309" fill="#f8fafc" font-family="ui-monospace, monospace" font-size="12" font-weight="700">Live ADK vs Fixture Mode</text><line x1="338" y1="150" x2="410" y2="150" stroke="#22d3ee" stroke-width="2.2" marker-end="url(#arrowCyan)"/><line x1="410" y1="226" x2="338" y2="226" stroke="#818cf8" stroke-width="2.2" stroke-dasharray="6 4" marker-end="url(#arrowIndigo)"/><rect x="416" y="26" width="330" height="328" rx="16" fill="#111d38" stroke="#6366f1" stroke-width="1.8"/><text x="436" y="56" fill="#a5b4fc" font-family="ui-monospace, monospace" font-size="12" font-weight="700">ORCHESTRATION // PORT 8000</text><text x="436" y="82" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="750">FastAPI + Python ADK</text><rect x="436" y="102" width="290" height="72" rx="10" fill="#0b1328" stroke="#6366f1" stroke-opacity="0.55"/><text x="450" y="128" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">Root &amp; Specialist ADK Agents</text><text x="450" y="152" fill="#38bdf8" font-family="ui-monospace, monospace" font-size="11">Typed Pydantic tools &amp; routing</text><rect x="436" y="188" width="290" height="72" rx="10" fill="#0b1328" stroke="#334155"/><text x="450" y="214" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">API Gateway &amp; SSE Streamer</text><text x="450" y="238" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="11">GET /api/health | Strict CORS</text><rect x="436" y="274" width="290" height="58" rx="10" fill="#132042" stroke="#34d399" stroke-opacity="0.5"/><text x="450" y="308" fill="#a7f3d0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">HITL Policy &amp; Audit Guard</text><line x1="746" y1="84" x2="818" y2="84" stroke="#22d3ee" stroke-width="2.2" marker-end="url(#arrowCyan)"/><line x1="746" y1="190" x2="818" y2="190" stroke="#818cf8" stroke-width="2.2" marker-end="url(#arrowIndigo)"/><line x1="746" y1="298" x2="818" y2="298" stroke="#34d399" stroke-width="2.2" marker-end="url(#arrowEmerald)"/><rect x="824" y="26" width="318" height="100" rx="14" fill="#111d38" stroke="#22d3ee" stroke-width="1.5"/><text x="844" y="54" fill="#22d3ee" font-family="ui-monospace, monospace" font-size="11" font-weight="700">MODEL RUNTIME</text><text x="844" y="80" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="750">Gemini Models (Vertex / API)</text><text x="844" y="104" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="11">MODEL_ID via .env | location=global</text><rect x="824" y="140" width="318" height="100" rx="14" fill="#111d38" stroke="#818cf8" stroke-width="1.5"/><text x="844" y="168" fill="#a5b4fc" font-family="ui-monospace, monospace" font-size="11" font-weight="700">GROUNDING &amp; TOOLS</text><text x="844" y="194" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="750">Domain APIs &amp; Search</text><text x="844" y="218" fill="#cbd5e1" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12">Typed tools with source citations</text><rect x="824" y="254" width="318" height="100" rx="14" fill="#111d38" stroke="#34d399" stroke-width="1.5"/><text x="844" y="282" fill="#34d399" font-family="ui-monospace, monospace" font-size="11" font-weight="700">VERIFICATION LAYER</text><text x="844" y="308" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="750">Eval Sets &amp; Seeded Fixtures</text><text x="844" y="332" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="11">APP_MODE=fixture | agents-cli eval</text></svg>',
      swarm: '<svg viewBox="0 0 520 275" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Swarm coordinator and worker lanes diagram"><rect width="520" height="275" fill="#080f20"/><rect x="170" y="16" width="180" height="50" rx="11" fill="#17254a" stroke="#6366f1" stroke-width="1.6"/><text x="260" y="38" text-anchor="middle" fill="#c7d2fe" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@coordinator</text><text x="260" y="55" text-anchor="middle" fill="#94a3b8" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Board orchestration &amp; handoffs</text><line x1="210" y1="66" x2="90" y2="112" stroke="#38bdf8" stroke-width="1.6"/><line x1="260" y1="66" x2="260" y2="112" stroke="#818cf8" stroke-width="1.6"/><line x1="310" y1="66" x2="430" y2="112" stroke="#34d399" stroke-width="1.6"/><rect x="16" y="114" width="148" height="90" rx="11" fill="#111d38" stroke="#22d3ee" stroke-opacity="0.7"/><text x="30" y="138" fill="#22d3ee" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@agent-backend</text><text x="30" y="160" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Owns: backend/</text><text x="30" y="180" fill="#94a3b8" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">ADK tools &amp; evals</text><rect x="186" y="114" width="148" height="90" rx="11" fill="#111d38" stroke="#6366f1" stroke-opacity="0.8"/><text x="200" y="138" fill="#a5b4fc" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@frontend-ui</text><text x="200" y="160" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Owns: frontend/</text><text x="200" y="180" fill="#94a3b8" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">React M3 &amp; Trace UI</text><rect x="356" y="114" width="148" height="90" rx="11" fill="#111d38" stroke="#34d399" stroke-opacity="0.75"/><text x="370" y="138" fill="#34d399" font-family="ui-monospace, monospace" font-size="12" font-weight="700">@verifier</text><text x="370" y="160" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Read-Only QA</text><text x="370" y="180" fill="#94a3b8" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">Evals &amp; E2E CUJs</text><rect x="16" y="224" width="488" height="36" rx="9" fill="#0f1a33" stroke="#29385f"/><text x="260" y="246" text-anchor="middle" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="11">Shared Swarm Board: disjoint ownership, zero conflicts</text></svg>',
      trace: '<svg viewBox="0 0 420 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Agent tool-call trace evidence preview"><rect width="420" height="190" fill="#091022"/><rect x="18" y="16" width="384" height="158" rx="10" fill="#111c36" stroke="#6366f1" stroke-opacity="0.55"/><text x="34" y="42" fill="#a5b4fc" font-family="ui-monospace, monospace" font-size="11" font-weight="700">02_AGENT_TRACE.PNG // LIVE TOOL EVENTS</text><rect x="34" y="56" width="352" height="32" rx="7" fill="#0b1328" stroke="#22d3ee" stroke-opacity="0.45"/><text x="46" y="76" fill="#e2e8f0" font-family="ui-monospace, monospace" font-size="11">tool: retrieve_policy(id="P-402") -> 94ms</text><rect x="34" y="96" width="352" height="32" rx="7" fill="#0b1328" stroke="#34d399" stroke-opacity="0.45"/><text x="46" y="116" fill="#a7f3d0" font-family="ui-monospace, monospace" font-size="11">tool: score_compliance() -> PASS (2 citations)</text><rect x="34" y="136" width="160" height="24" rx="6" fill="rgba(52,211,153,0.16)"/><text x="46" y="152" fill="#34d399" font-family="ui-monospace, monospace" font-size="10" font-weight="700">STREAM COMPLETE GATE OK</text></svg>',
      result: '<svg viewBox="0 0 420 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Grounded result evidence preview"><rect width="420" height="190" fill="#091022"/><rect x="18" y="16" width="384" height="158" rx="10" fill="#111c36" stroke="#34d399" stroke-opacity="0.55"/><text x="34" y="42" fill="#34d399" font-family="ui-monospace, monospace" font-size="11" font-weight="700">04_RESULT.PNG // GROUNDED FINAL OUTPUT</text><rect x="34" y="56" width="220" height="102" rx="8" fill="#0b1328" stroke="#334155"/><text x="46" y="78" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="700">Structured Recommendation</text><rect x="46" y="92" width="184" height="9" rx="4" fill="#334155"/><rect x="46" y="124" width="104" height="22" rx="6" fill="#10b981"/><text x="64" y="139" fill="#042f2e" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="800">Approved</text><rect x="266" y="56" width="120" height="102" rx="8" fill="#132042" stroke="#34d399" stroke-opacity="0.4"/><text x="278" y="80" fill="#a7f3d0" font-family="ui-monospace, monospace" font-size="10" font-weight="700">AUDIT TRAIL</text><text x="278" y="106" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="10">Citations: 3</text><text x="278" y="130" fill="#34d399" font-family="ui-monospace, monospace" font-size="10">HTTP: 200 OK</text></svg>',
      qr: '<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="60" fill="#ffffff"/><rect x="4" y="4" width="16" height="16" fill="#0f172a"/><rect x="7" y="7" width="10" height="10" fill="#ffffff"/><rect x="10" y="10" width="4" height="4" fill="#0f172a"/><rect x="40" y="4" width="16" height="16" fill="#0f172a"/><rect x="43" y="7" width="10" height="10" fill="#ffffff"/><rect x="46" y="10" width="4" height="4" fill="#0f172a"/><rect x="4" y="40" width="16" height="16" fill="#0f172a"/><rect x="7" y="43" width="10" height="10" fill="#ffffff"/><rect x="10" y="46" width="4" height="4" fill="#0f172a"/><rect x="24" y="24" width="12" height="12" rx="2" fill="#4f46e5"/><rect x="40" y="26" width="14" height="6" fill="#0f172a"/><rect x="26" y="42" width="14" height="5" fill="#0f172a"/><rect x="44" y="40" width="12" height="12" fill="#4f46e5"/></svg>'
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

  hydrateSlideHeaders();
  hydrateDefaultVisuals();
  scaleStage();
  bindMediaFallbacks();
  var initialSlide = parseHash() || 1;
  goTo(initialSlide, { syncHash: true });
})();
