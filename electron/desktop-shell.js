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
    </div>

    <div class="nobi-tb-center" id="nobi-tb-title">NOBI TV</div>

    <div class="nobi-tb-group" style="gap: 6px; height: 100%;">
      <button class="nobi-update-pill" id="nobi-update-pill" style="display:none;" title="Update available — click to install"></button>
      <button class="nobi-tb-navbtn" data-action="check-update" title="Check for Updates" aria-label="Check for Updates">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      </button>
      <button class="nobi-tb-navbtn" data-action="settings" title="App Settings" aria-label="App Settings">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
      </button>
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
      titleEl.textContent = "NOBI TV";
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
    else if (action === "settings") {
      void showDesktopSettingsModal();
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
          ${hasUpdate ? (info.notes || "A new update is ready to install.") : info?.ok === false ? (info.error || "Unable to check for updates right now.") : "You are running the latest version of NOBI TV."}
        </p>
        <div id="nobi-upd-progress" style="display:none;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:5px;color:#e4e4e7;">
            <span id="nobi-upd-status">Downloading update...</span>
            <span id="nobi-upd-pct">0%</span>
          </div>
          <div style="height:6px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
            <div id="nobi-upd-bar" style="height:100%;width:0%;background:#e50914;transition:width 150ms ease;"></div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
          ${hasUpdate ? `<button id="nobi-upd-oneclick" class="nobi-upd-btn" style="background:#e50914;color:#ffffff;">Update Now</button>` : ""}
          ${!hasUpdate ? `<button id="nobi-upd-ok" class="nobi-upd-btn" style="background:#e50914;color:#ffffff;">Done</button>` : ""}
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
        showUpdateModal({ ok: false, error: "Unable to check for updates." });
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

  // Native Windows Desktop Settings Modal
  async function showDesktopSettingsModal() {
    document.getElementById("nobi-desktop-settings-overlay")?.remove();

    let adState = { enabled: true, blockedCount: 0 };
    try {
      adState = (await api.getAdBlock()) || adState;
    } catch {}
    let appVer = "1.0.0";
    try {
      appVer = (await api.getVersion()) || appVer;
    } catch {}

    const overlay = document.createElement("div");
    overlay.id = "nobi-desktop-settings-overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483645;background:rgba(0,0,0,0.78);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;";
    overlay.innerHTML = `
      <div style="width:460px;max-width:92vw;background:#0a0304;border:1px solid rgba(229,9,20,0.28);border-radius:16px;padding:24px;color:#fff;box-shadow:0 28px 80px rgba(0,0,0,0.9);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;color:#e50914;text-transform:uppercase;">NOBI TV</div>
            <div style="font-size:20px;font-weight:800;margin-top:2px;">App Settings</div>
          </div>
          <button id="nobi-set-close" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:#fff;width:32px;height:32px;border-radius:8px;cursor:pointer;font-size:16px;">✕</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px;border-radius:12px;background:#120608;border:1px solid rgba(229,9,20,0.18);">
            <div>
              <div style="font-size:14px;font-weight:700;">Third-Party Ad Blocker</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:2px;">
                Blocks external ads & popups (keeps NOBI TV ads). Blocked: <span id="nobi-ad-count" style="color:#e50914;font-weight:700;">${adState.blockedCount || 0}</span>
              </div>
            </div>
            <label style="position:relative;display:inline-block;width:44px;height:24px;cursor:pointer;flex-shrink:0;">
              <input id="nobi-ad-toggle" type="checkbox" ${adState.enabled ? "checked" : ""} style="opacity:0;width:0;height:0;" />
              <span id="nobi-ad-track" style="position:absolute;inset:0;border-radius:999px;background:${adState.enabled ? "#e50914" : "#2a1a1c"};transition:background .2s;"></span>
              <span id="nobi-ad-thumb" style="position:absolute;top:3px;left:${adState.enabled ? "23px" : "3px"};width:18px;height:18px;border-radius:50%;background:#fff;transition:left .2s;"></span>
            </label>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px;border-radius:12px;background:#120608;border:1px solid rgba(229,9,20,0.18);">
            <div>
              <div style="font-size:14px;font-weight:700;">Liquid Smooth Engine</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:2px;">Locked ON for maximum smoothness across all launches.</div>
            </div>
            <span style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:#fff;background:#e50914;padding:4px 10px;border-radius:999px;">LOCKED ON</span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px;border-radius:12px;background:#120608;border:1px solid rgba(229,9,20,0.18);">
            <div>
              <div style="font-size:14px;font-weight:700;">Startup UI Theme Picker</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:2px;">Show the Default vs YouTube UI choice again on next load.</div>
            </div>
            <button id="nobi-reset-picker" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;padding:7px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">Reset</button>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px;border-radius:12px;background:#120608;border:1px solid rgba(229,9,20,0.18);">
            <div>
              <div style="font-size:14px;font-weight:700;">Cache & Updates</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:2px;">Version v${appVer} • Red-Black Obsidian Theme</div>
            </div>
            <div style="display:flex;gap:8px;">
              <button id="nobi-clear-cache" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;padding:7px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">Clear Cache</button>
              <button id="nobi-check-upd" style="background:#e50914;border:none;color:#fff;padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">Check Updates</button>
            </div>
          </div>
        </div>
        <div id="nobi-set-toast" style="margin-top:12px;font-size:12px;color:#ff6b72;min-height:16px;text-align:right;"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    const toast = (msg) => {
      const el = document.getElementById("nobi-set-toast");
      if (el) el.textContent = msg;
    };

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.remove();
    });
    document.getElementById("nobi-set-close")?.addEventListener("click", () => overlay.remove());

    document.getElementById("nobi-ad-toggle")?.addEventListener("change", async (e) => {
      const enabled = Boolean(e.target.checked);
      const track = document.getElementById("nobi-ad-track");
      const thumb = document.getElementById("nobi-ad-thumb");
      if (track) track.style.background = enabled ? "#e50914" : "#2a1a1c";
      if (thumb) thumb.style.left = enabled ? "23px" : "3px";
      try {
        const res = await api.setAdBlock(enabled);
        const cnt = document.getElementById("nobi-ad-count");
        if (cnt && typeof res?.blockedCount === "number") cnt.textContent = String(res.blockedCount);
        toast(enabled ? "Third-party ad blocker enabled." : "Third-party ad blocker disabled.");
      } catch {
        toast("Failed to update ad blocker setting.");
      }
    });

    document.getElementById("nobi-reset-picker")?.addEventListener("click", () => {
      try {
        localStorage.removeItem("nobi_ui_picker_seen");
        sessionStorage.removeItem("nobi_ui_picker_seen");
        toast("UI theme picker reset. Reload to choose again.");
      } catch {
        toast("Could not reset UI theme picker.");
      }
    });

    document.getElementById("nobi-clear-cache")?.addEventListener("click", async () => {
      try {
        await api.clearCache();
        toast("Cache cleared.");
      } catch {
        toast("Failed to clear cache.");
      }
    });

    document.getElementById("nobi-check-upd")?.addEventListener("click", () => {
      overlay.remove();
      void openUpdateCheckModal(true);
    });
  }
})();
