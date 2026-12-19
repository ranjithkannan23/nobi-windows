/**
 * NOBI TV Windows Desktop Shell Injector
 * Renders the native-feel Fluent Design titlebar with:
 * - Quick nav (Back / Forward / Reload) + section pills (Home / Movies / TV / Anime / Music)
 * - Live refresh-rate smoothness badge (measures actual display Hz up to 300Hz+)
 * - Fullscreen, Minimize, Maximize/Restore, and Close controls
 */
(function initNobiDesktopShell() {
  if (document.getElementById("nobi-win-titlebar")) return;

  const api = window.nobitvDesktop;
  if (!api || !api.isDesktopApp) return;

  const NAV_ITEMS = [
    { label: "Home", path: "/" },
    { label: "Movies", path: "/browse?type=movie" },
    { label: "TV", path: "/tv-shows" },
    { label: "Anime", path: "/anime" },
    { label: "Music", path: "/music" },
  ];

  const bar = document.createElement("div");
  bar.id = "nobi-win-titlebar";
  bar.innerHTML = `
    <div class="nobi-tb-group">
      <div class="nobi-tb-brand" data-nav="/">
        <img src="/favicon1.png" alt="NOBI TV" onerror="this.style.display='none'" />
        <span>NOBI TV</span>
      </div>
      <button class="nobi-tb-navbtn" data-action="back" title="Back (Alt+Left)" aria-label="Back">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
      </button>
      <button class="nobi-tb-navbtn" data-action="forward" title="Forward (Alt+Right)" aria-label="Forward">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
      </button>
      <button class="nobi-tb-navbtn" data-action="reload" title="Reload (F5)" aria-label="Reload">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
      </button>
      <div class="nobi-tb-pills">
        ${NAV_ITEMS.map(
          (item) =>
            `<button class="nobi-tb-pill" data-nav="${item.path}">${item.label}</button>`
        ).join("")}
      </div>
    </div>

    <div class="nobi-tb-center" id="nobi-tb-title">NOBI TV Desktop</div>

    <div class="nobi-tb-group" style="gap: 8px; height: 100%;">
      <button class="nobi-update-pill" id="nobi-update-pill" style="display:none;" title="Update available — click to install"></button>
      <button class="nobi-tb-navbtn" data-action="check-update" title="Check for Updates (GitHub)" aria-label="Check for Updates">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      </button>
      <div class="nobi-hz-badge" title="Live compositor refresh rate">
        <span class="nobi-hz-dot"></span>
        <span id="nobi-hz-val">LIQUID</span>
      </div>
      <button class="nobi-tb-navbtn" data-action="fullscreen" title="Fullscreen (F11)" aria-label="Fullscreen">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
      </button>
      <div class="nobi-win-controls">
        <button class="nobi-win-btn" data-action="minimize" title="Minimize" aria-label="Minimize">
          <svg width="11" height="11" viewBox="0 0 12 12"><rect x="1" y="5.5" width="10" height="1" fill="currentColor"/></svg>
        </button>
        <button class="nobi-win-btn" id="nobi-max-btn" data-action="maximize" title="Maximize" aria-label="Maximize">
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><rect x="1.5" y="1.5" width="9" height="9" rx="1" stroke="currentColor" stroke-width="1.2"/></svg>
        </button>
        <button class="nobi-win-btn nobi-win-close" data-action="close" title="Close" aria-label="Close">
          <svg width="11" height="11" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
        </button>
      </div>
    </div>
  `;

  document.body.prepend(bar);

  // SPA navigation helper using pushState + popstate so React Router transitions instantly with zero reload
  function navigateSpa(targetPath) {
    if (window.location.pathname + window.location.search === targetPath) return;
    window.history.pushState({}, "", targetPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
    updateActiveState();
  }

  function updateActiveState() {
    const p = window.location.pathname;
    const s = window.location.search;
    bar.querySelectorAll(".nobi-tb-pill").forEach((btn) => {
      const target = btn.getAttribute("data-nav");
      let active = false;
      if (target === "/") active = p === "/";
      else if (target.startsWith("/browse")) active = p.startsWith("/browse") && !s.includes("type=tv");
      else active = p.startsWith(target);
      btn.classList.toggle("active", active);
    });
    const titleEl = document.getElementById("nobi-tb-title");
    if (titleEl) {
      const t = document.title.replace(/\s*\|\s*NOBI TV.*$/i, "").replace(/^NOBI TV\s*[-•|]\s*/i, "");
      titleEl.textContent = t && t.length < 48 ? t : "NOBI TV Desktop";
    }
  }

  // Click delegation
  bar.addEventListener("click", (e) => {
    const navTarget = e.target.closest("[data-nav]");
    if (navTarget) {
      navigateSpa(navTarget.getAttribute("data-nav"));
      return;
    }
    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;
    const action = actionBtn.getAttribute("data-action");
    if (action === "minimize") api.minimize();
    else if (action === "maximize") api.toggleMaximize();
    else if (action === "close") api.close();
    else if (action === "fullscreen") api.toggleFullscreen();
    else if (action === "check-update") {
      openUpdateCheckModal(true);
    }
    else if (action === "back") window.history.back();
    else if (action === "forward") window.history.forward();
    else if (action === "reload") window.location.reload();
  });

  // -----------------------------------------------------------------------
  // In-App GitHub Update Checker Modal
  // -----------------------------------------------------------------------
  let latestUpdateInfo = null;
  const updatePill = document.getElementById("nobi-update-pill");
  if (updatePill) {
    updatePill.addEventListener("click", () => {
      if (latestUpdateInfo) showUpdateModal(latestUpdateInfo);
    });
  }

  function showUpdateModal(info) {
    const existing = document.getElementById("nobi-update-modal");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "nobi-update-modal";
    const hasUpdate = Boolean(info?.hasUpdate);
    const verText = info?.currentVersion || "1.0.0";
    const nextText = info?.latestVersion || verText;

    overlay.innerHTML = `
      <div class="nobi-upd-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <span style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${hasUpdate ? "#34d399" : "rgba(255,255,255,0.55)"};">
            ${hasUpdate ? "Update Available" : info?.ok === false ? "Update Check" : "Up to Date"}
          </span>
          <button id="nobi-upd-close" style="background:transparent;border:none;color:rgba(255,255,255,0.6);font-size:16px;cursor:pointer;">✕</button>
        </div>
        <h3 style="margin:0 0 6px;font-size:18px;font-weight:800;">
          ${hasUpdate ? `NOBI TV v${nextText} is ready` : info?.ok === false ? "Could not reach GitHub" : `You're on the latest version (v${verText})`}
        </h3>
        <p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:rgba(255,255,255,0.68);white-space:pre-line;max-height:140px;overflow-y:auto;">
          ${hasUpdate ? (info.notes || "A new release is available on GitHub.") : info?.ok === false ? (info.error || "Check your connection or open GitHub Releases.") : "Whenever you push a new release to GitHub (ranjithkannan23/nobitv-window), this app will notify you here."}
        </p>
        <div id="nobi-upd-progress" style="display:none;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:5px;color:#e4e4e7;">
            <span id="nobi-upd-status">Downloading update...</span>
            <span id="nobi-upd-pct">0%</span>
          </div>
          <div style="height:6px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
            <div id="nobi-upd-bar" style="height:100%;width:0%;background:#10b981;transition:width 150ms ease;"></div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
          ${info?.releaseUrl ? `<button id="nobi-upd-github" class="nobi-upd-btn" style="background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.14);">GitHub</button>` : ""}
          ${hasUpdate ? `<button id="nobi-upd-oneclick" class="nobi-upd-btn" style="background:#10b981;color:#052e16;">⚡ One-Click Update Now</button>` : ""}
          ${!hasUpdate ? `<button id="nobi-upd-ok" class="nobi-upd-btn" style="background:#ffffff;color:#09090b;">Done</button>` : ""}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector("#nobi-upd-close")?.addEventListener("click", close);
    overlay.querySelector("#nobi-upd-ok")?.addEventListener("click", close);
    overlay.querySelector("#nobi-upd-github")?.addEventListener("click", () => {
      api.openExternal(info.releaseUrl);
    });

    overlay.querySelector("#nobi-upd-oneclick")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.style.opacity = "0.6";
      btn.textContent = "Updating...";
      const pWrap = overlay.querySelector("#nobi-upd-progress");
      const pStatus = overlay.querySelector("#nobi-upd-status");
      if (pWrap) pWrap.style.display = "block";
      if (pStatus) {
        pStatus.textContent =
          info.updateType === "binary"
            ? "Downloading & installing update..."
            : "Fetching latest files directly from GitHub...";
      }
      const res = await api.applyOneClickUpdate(info);
      if (!res?.ok) {
        btn.disabled = false;
        btn.style.opacity = "1";
        btn.textContent = "Retry Update";
        if (pStatus) pStatus.textContent = res?.error || "Update failed";
      } else if (pStatus) {
        pStatus.textContent =
          res.mode === "ota"
            ? "Update applied! Reloading NOBI TV..."
            : "Installing silently & restarting...";
      }
    });
  }

  async function openUpdateCheckModal(showIfCurrent) {
    try {
      const info = await api.checkUpdate();
      latestUpdateInfo = info;
      if (info?.hasUpdate && updatePill) {
        updatePill.style.display = "inline-flex";
        updatePill.textContent = `↑ Update v${info.latestVersion}`;
      }
      if (showIfCurrent || info?.hasUpdate) {
        showUpdateModal(info);
      }
    } catch {
      if (showIfCurrent) {
        showUpdateModal({ ok: false, error: "Unable to check GitHub for updates." });
      }
    }
  }

  api.onUpdateProgress(({ pct, status }) => {
    const barEl = document.getElementById("nobi-upd-bar");
    const pctEl = document.getElementById("nobi-upd-pct");
    const stEl = document.getElementById("nobi-upd-status");
    if (barEl && typeof pct === "number") barEl.style.width = `${pct}%`;
    if (pctEl && typeof pct === "number") pctEl.textContent = `${pct}%`;
    if (stEl && status) stEl.textContent = status;
  });
  api.onUpdateResult((info) => {
    latestUpdateInfo = info;
    if (info?.hasUpdate && updatePill) {
      updatePill.style.display = "inline-flex";
      updatePill.textContent = `↑ Update v${info.latestVersion}`;
    }
    showUpdateModal(info);
  });

  // Silent background check 3.5s after launch
  setTimeout(() => {
    void openUpdateCheckModal(false);
  }, 3500);

  // Update maximize/restore glyph
  function setMaxIcon(isMax) {
    const btn = document.getElementById("nobi-max-btn");
    if (!btn) return;
    btn.title = isMax ? "Restore" : "Maximize";
    btn.innerHTML = isMax
      ? `<svg width="10" height="10" viewBox="0 0 12 12" fill="none"><rect x="1.5" y="3.5" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.2"/><path d="M3.5 3.5V2a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5H8.5" stroke="currentColor" stroke-width="1.2"/></svg>`
      : `<svg width="10" height="10" viewBox="0 0 12 12" fill="none"><rect x="1.5" y="1.5" width="9" height="9" rx="1" stroke="currentColor" stroke-width="1.2"/></svg>`;
  }

  api.isMaximized().then(setMaxIcon).catch(() => {});
  api.onMaximizeChange(setMaxIcon);
  api.onFullscreenChange((isFs) => {
    document.documentElement.classList.toggle("nobi-is-fullscreen", Boolean(isFs));
  });

  // Keep active pill & title synced with SPA navigation
  const origPush = window.history.pushState.bind(window.history);
  window.history.pushState = function (...args) {
    const ret = origPush(...args);
    setTimeout(updateActiveState, 30);
    return ret;
  };
  window.addEventListener("popstate", () => setTimeout(updateActiveState, 30));
  updateActiveState();

  // Measure live display refresh rate (supports 60Hz / 120Hz / 144Hz / 240Hz / 300Hz+)
  const hzEl = document.getElementById("nobi-hz-val");
  if (hzEl) {
    let frames = 0;
    const start = performance.now();
    function measureHz(now) {
      frames++;
      const elapsed = now - start;
      if (elapsed >= 650) {
        const rawHz = (frames * 1000) / elapsed;
        // Snap cleanly to common monitor refresh rates for tidy readout
        const common = [60, 75, 90, 120, 144, 165, 240, 300, 360];
        const snapped = common.reduce((prev, curr) =>
          Math.abs(curr - rawHz) < Math.abs(prev - rawHz) ? curr : prev
        );
        const displayHz = Math.abs(snapped - rawHz) <= 10 ? snapped : Math.round(rawHz);
        hzEl.textContent = `${displayHz}Hz`;
        return;
      }
      requestAnimationFrame(measureHz);
    }
    requestAnimationFrame(measureHz);
  }
})();
