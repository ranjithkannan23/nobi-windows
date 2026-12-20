const { app, BrowserWindow, Tray, Menu, shell, ipcMain, session, nativeImage } = require("electron");
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { Readable } = require("stream");
const { execFile, spawn } = require("child_process");

const GITHUB_REPO = "ranjithkannan23/nobi-windows";
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const GITHUB_COMMITS_API = `https://api.github.com/repos/${GITHUB_REPO}/commits/main`;
const GITHUB_VERSION_RAW = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/version.json`;
const GITHUB_MAIN_ZIP = `https://codeload.github.com/${GITHUB_REPO}/zip/refs/heads/main`;
const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;

// Windows taskbar grouping & AppUserModelID for Windows 10 & 11
app.setAppUserModelId("com.nobitv.desktop");

// High-refresh (120Hz / 144Hz / 240Hz / 300Hz) GPU compositor & smooth media flags
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("enable-accelerated-2d-canvas");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("force-high-performance-gpu");
app.commandLine.appendSwitch("enable-smooth-scrolling");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

const APP_ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(APP_ROOT, "app-dist");
const ICON_PATH = path.join(APP_ROOT, "assets", "nobitv-logo.ico");
const ICON_PNG_PATH = path.join(APP_ROOT, "assets", "icon-256.png");
const DESKTOP_CSS_PATH = path.join(__dirname, "desktop-theme.css");
const DESKTOP_SHELL_PATH = path.join(__dirname, "desktop-shell.js");
const PREFERRED_PORT = 47820;

function getAppNativeIcon() {
  for (const candidate of [ICON_PATH, ICON_PNG_PATH]) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function getLiveDistDir() {
  return path.join(app.getPath("userData"), "live-app-dist");
}

function getLiveElectronDir() {
  return path.join(app.getPath("userData"), "live-electron");
}

function getOtaStatePath() {
  return path.join(app.getPath("userData"), "ota-state.json");
}

function loadOtaState() {
  try {
    return JSON.parse(fs.readFileSync(getOtaStatePath(), "utf8"));
  } catch {
    return { commitSha: null, version: null, updatedAt: null };
  }
}

function saveOtaState(state) {
  try {
    fs.writeFileSync(getOtaStatePath(), JSON.stringify(state, null, 2), "utf8");
  } catch {}
}

function resolveActiveDistDir() {
  const live = getLiveDistDir();
  if (fs.existsSync(path.join(live, "index.html"))) {
    return live;
  }
  return DIST_DIR;
}

function resolveActiveAsset(liveFilename, bundledPath) {
  const livePath = path.join(getLiveElectronDir(), liveFilename);
  if (fs.existsSync(livePath)) return livePath;
  return bundledPath;
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webm": "video/webm",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".map": "application/json",
};

let mainWindow = null;
let tray = null;
let localServer = null;
let serverOrigin = "";
let apiHandlers = null;

function getWindowStatePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getWindowStatePath(), "utf8");
    const state = JSON.parse(raw);
    if (state && typeof state.width === "number" && typeof state.height === "number") {
      return state;
    }
  } catch {
    // Use defaults
  }
  return { width: 1366, height: 840, isMaximized: false };
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = win.getNormalBounds();
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({ ...bounds, isMaximized }),
      "utf8"
    );
  } catch {
    // Ignore write failures
  }
}

async function loadApiHandlers() {
  if (apiHandlers) return apiHandlers;
  try {
    // Prefer OTA-updated api-handlers.mjs if present, else bundled app.asar.unpacked
    let handlerPath = resolveActiveAsset("api-handlers.mjs", path.join(__dirname, "api-handlers.mjs"));
    if (handlerPath.includes("app.asar") && !handlerPath.includes("app.asar.unpacked")) {
      const unpacked = handlerPath.replace("app.asar", "app.asar.unpacked");
      if (fs.existsSync(unpacked)) {
        handlerPath = unpacked;
      }
    }
    if (fs.existsSync(handlerPath)) {
      apiHandlers = await import(`${pathToFileURL(handlerPath).href}?t=${Date.now()}`);
    }
  } catch (err) {
    console.error("[NOBI TV] Failed to load API handlers:", err);
  }
  return apiHandlers;
}

async function readNodeRequestBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

async function handleApiRoute(req, res, port) {
  const handlers = await loadApiHandlers();
  if (!handlers) {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: false, error: "Embedded API handlers unavailable" }));
    return;
  }

  try {
    const fullUrl = `http://127.0.0.1:${port}${req.url}`;
    const body = await readNodeRequestBody(req);
    const webReq = new Request(fullUrl, {
      method: req.method,
      headers: req.headers,
      body,
    });

    let webRes;
    if (req.url.startsWith("/api/scraper") || req.url.startsWith("/api/stream")) {
      webRes = await handlers.handleStreamScraperRequest(webReq);
    } else if (req.url.startsWith("/api/music")) {
      webRes = await handlers.handleMusicProxyRequest(webReq);
    } else {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "API route not found" }));
      return;
    }

    res.statusCode = webRes.status;
    webRes.headers.forEach((value, key) => {
      try {
        res.setHeader(key, value);
      } catch {
        // Skip restricted headers
      }
    });

    if (webRes.body) {
      const nodeStream = Readable.fromWeb(webRes.body);
      nodeStream.on("error", () => {
        if (!res.headersSent) res.statusCode = 502;
        res.end();
      });
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    console.error("[NOBI TV] API error:", err);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: false, error: err?.message || "API proxy error" }));
    } else {
      res.end();
    }
  }
}

function serveStaticFile(req, res) {
  const activeDist = resolveActiveDistDir();
  const urlPath = (req.url || "/").split("?")[0];
  let safePath;
  try {
    safePath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  } catch {
    safePath = "/";
  }

  let filePath = path.join(activeDist, safePath === "/" ? "index.html" : safePath);

  // Prevent path traversal outside activeDist
  if (!filePath.startsWith(activeDist)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }

  // SPA fallback for BrowserRouter routes without file extensions
  if (!fs.existsSync(filePath)) {
    if (!path.extname(safePath)) {
      filePath = path.join(activeDist, "index.html");
    } else {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=86400",
  });
  fs.createReadStream(filePath).pipe(res);
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = req.url || "/";
      if (
        reqUrl.startsWith("/api/music") ||
        reqUrl.startsWith("/api/scraper") ||
        reqUrl.startsWith("/api/stream")
      ) {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : PREFERRED_PORT;
        void handleApiRoute(req, res, port);
        return;
      }
      serveStaticFile(req, res);
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        // Fallback to any free local port if PREFERRED_PORT is taken
        server.listen(0, "127.0.0.1");
      } else {
        reject(err);
      }
    });

    server.on("listening", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : PREFERRED_PORT;
      serverOrigin = `http://127.0.0.1:${port}`;
      localServer = server;
      resolve(serverOrigin);
    });

    server.listen(PREFERRED_PORT, "127.0.0.1");
  });
}

function createTray() {
  const appIcon = getAppNativeIcon();
  if (!appIcon) return;
  try {
    tray = new Tray(appIcon);
    tray.setToolTip("NOBI TV");
    const menu = Menu.buildFromTemplate([
      {
        label: "Open NOBI TV",
        click: () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: "Listen Music",
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
            mainWindow.loadURL(`${serverOrigin}/music`);
          }
        },
      },
      { type: "separator" },
      {
        label: "Reload App",
        click: () => mainWindow?.reload(),
      },
      {
        label: "Check for Updates...",
        click: async () => {
          const info = await checkForGitHubUpdate();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.send("nobitv:update-result", info);
          }
        },
      },
      {
        label: "Toggle Fullscreen (F11)",
        click: () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()),
      },
      { type: "separator" },
      {
        label: "Quit NOBI TV",
        click: () => app.quit(),
      },
    ]);
    tray.setContextMenu(menu);
    tray.on("double-click", () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (err) {
    console.warn("[NOBI TV] Tray setup skipped:", err);
  }
}

function createWindow(origin) {
  const state = loadWindowState();

  const appIcon = getAppNativeIcon();

  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: Math.max(960, state.width),
    height: Math.max(600, state.height),
    minWidth: 420,
    minHeight: 540,
    title: "NOBI TV",
    icon: appIcon || ICON_PATH,
    backgroundColor: "#050507",
    frame: false,
    titleBarStyle: "hidden",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  if (appIcon) {
    try {
      mainWindow.setIcon(appIcon);
    } catch {}
  }

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  // Inject native Fluent Design titlebar & liquid 300Hz desktop theme (supports OTA overrides)
  const injectDesktopUi = async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      const cssFile = resolveActiveAsset("desktop-theme.css", DESKTOP_CSS_PATH);
      if (fs.existsSync(cssFile)) {
        const css = fs.readFileSync(cssFile, "utf8");
        await mainWindow.webContents.insertCSS(css, { cssOrigin: "author" });
      }
      const shellFile = resolveActiveAsset("desktop-shell.js", DESKTOP_SHELL_PATH);
      if (fs.existsSync(shellFile)) {
        const script = fs.readFileSync(shellFile, "utf8");
        await mainWindow.webContents.executeJavaScript(script, true);
      }
    } catch (err) {
      console.warn("[NOBI TV] Desktop shell inject warning:", err?.message || err);
    }
  };

  mainWindow.webContents.on("did-finish-load", () => {
    void injectDesktopUi();
  });

  // Push native maximize / restore / fullscreen events to custom titlebar
  mainWindow.on("maximize", () => {
    mainWindow?.webContents.send("nobitv:maximize-changed", true);
    saveWindowState(mainWindow);
  });
  mainWindow.on("unmaximize", () => {
    mainWindow?.webContents.send("nobitv:maximize-changed", false);
    saveWindowState(mainWindow);
  });
  mainWindow.on("enter-full-screen", () => {
    mainWindow?.webContents.send("nobitv:fullscreen-changed", true);
  });
  mainWindow.on("leave-full-screen", () => {
    mainWindow?.webContents.send("nobitv:fullscreen-changed", false);
  });

  // Smooth reveal once ready to paint
  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  // Persist window geometry
  mainWindow.on("resize", () => saveWindowState(mainWindow));
  mainWindow.on("move", () => saveWindowState(mainWindow));
  mainWindow.on("close", () => saveWindowState(mainWindow));

  // Keyboard shortcuts (F11 Fullscreen, F5/Ctrl+R Reload, Alt+Arrows Back/Forward, Ctrl+Shift+I DevTools)
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") {
      event.preventDefault();
      mainWindow?.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === "F5" || (input.control && input.key.toLowerCase() === "r")) {
      event.preventDefault();
      mainWindow?.reload();
    } else if (input.control && input.shift && input.key.toLowerCase() === "i") {
      event.preventDefault();
      mainWindow?.webContents.toggleDevTools();
    } else if (input.alt && input.key === "ArrowLeft") {
      if (mainWindow?.webContents.navigationHistory.canGoBack()) {
        mainWindow.webContents.navigationHistory.goBack();
      }
    } else if (input.alt && input.key === "ArrowRight") {
      if (mainWindow?.webContents.navigationHistory.canGoForward()) {
        mainWindow.webContents.navigationHistory.goForward();
      }
    }
  });

  // Block top-level redirects away from the app (e.g. player ad hijacks)
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (
      url.startsWith(origin) ||
      url.includes("accounts.google.com") ||
      url.includes("supabase.co")
    ) {
      return;
    }
    if (adBlockEnabled) {
      blockedAdsCount++;
      event.preventDefault();
    }
  });

  // Handle popups / external links cleanly — NEVER allow any ad popunder/onclick tab
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith(origin) ||
      url.includes("accounts.google.com") ||
      url.includes("supabase.co")
    ) {
      return { action: "allow" };
    }
    if (adBlockEnabled) {
      blockedAdsCount++;
    }
    return { action: "deny" };
  });

  // Clean permission handling for media playback, fullscreen & clipboard
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = new Set([
      "media",
      "fullscreen",
      "clipboard-read",
      "clipboard-sanitized-write",
      "notifications",
      "pointerLock",
    ]);
    callback(allowed.has(permission));
  });

  mainWindow.loadURL(origin);
}

// ---------------------------------------------------------------------------
// Built-in GitHub Release & version.json Auto-Updater
// ---------------------------------------------------------------------------
function compareSemver(a, b) {
  const pa = String(a || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          "User-Agent": `NOBI-TV-Desktop/${app.getVersion()}`,
          Accept: "application/vnd.github+json",
        },
        timeout: 9000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchJson(res.headers.location).then(resolve, reject);
          res.resume();
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data.replace(/^\uFEFF/, "")));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error("Request timed out"));
    });
    req.on("error", reject);
  });
}

async function checkForGitHubUpdate() {
  const otaState = loadOtaState();
  const currentVersion = otaState.version || app.getVersion();

  // 1. Check latest commit on `main` (instant zero-release one-click OTA push update!)
  let latestCommitSha = null;
  let latestCommitMsg = "";
  try {
    const commit = await fetchJson(GITHUB_COMMITS_API);
    latestCommitSha = commit?.sha || null;
    latestCommitMsg = commit?.commit?.message || "";
  } catch {}

  // 2. Check GitHub Releases API (for major binary .exe updates)
  try {
    const rel = await fetchJson(GITHUB_RELEASES_API);
    const latestTag = String(rel.tag_name || "").replace(/^v/i, "");
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const installerAsset =
      assets.find((a) => /setup.*\.exe$/i.test(a.name)) ||
      assets.find((a) => /\.exe$/i.test(a.name));
    const zipAsset = assets.find((a) => /\.zip$/i.test(a.name));

    if (latestTag && compareSemver(latestTag, app.getVersion()) > 0 && installerAsset) {
      return {
        ok: true,
        updateType: "binary",
        currentVersion,
        latestVersion: latestTag,
        hasUpdate: true,
        notes: rel.body || "A new desktop update is ready to install.",
        releaseUrl: rel.html_url || `${GITHUB_REPO_URL}/releases`,
        installerUrl: installerAsset.browser_download_url,
        installerName: installerAsset.name,
        zipUrl: zipAsset ? zipAsset.browser_download_url : null,
        zipName: zipAsset ? zipAsset.name : null,
        commitSha: latestCommitSha,
      };
    }
  } catch {}

  // 3. Check version.json + main commit SHA for instant in-app OTA update
  try {
    const meta = await fetchJson(`${GITHUB_VERSION_RAW}?t=${Date.now()}`);
    const remoteVer = String(meta.version || "").replace(/^v/i, "");
    const hasNewVer = remoteVer && compareSemver(remoteVer, currentVersion) > 0;
    const hasNewCommit =
      latestCommitSha &&
      otaState.commitSha &&
      latestCommitSha !== otaState.commitSha;
    const hasFirstOta =
      latestCommitSha &&
      !otaState.commitSha &&
      hasNewVer;

    if (hasNewVer || hasNewCommit || hasFirstOta) {
      return {
        ok: true,
        updateType: "ota",
        currentVersion,
        latestVersion: remoteVer || currentVersion,
        hasUpdate: true,
        notes: meta.notes || latestCommitMsg || "New update pushed to GitHub. Ready for instant one-click update.",
        releaseUrl: `${GITHUB_REPO_URL}/commits/main`,
        otaZipUrl: GITHUB_MAIN_ZIP,
        commitSha: latestCommitSha,
      };
    }

    return {
      ok: true,
      updateType: "none",
      currentVersion,
      latestVersion: remoteVer || currentVersion,
      hasUpdate: false,
      notes: "You are already running the latest version pushed to GitHub.",
      releaseUrl: GITHUB_REPO_URL,
      commitSha: latestCommitSha,
    };
  } catch (err) {
    if (latestCommitSha && otaState.commitSha && latestCommitSha !== otaState.commitSha) {
      return {
        ok: true,
        updateType: "ota",
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: true,
        notes: latestCommitMsg || "New push detected on GitHub main branch.",
        releaseUrl: `${GITHUB_REPO_URL}/commits/main`,
        otaZipUrl: GITHUB_MAIN_ZIP,
        commitSha: latestCommitSha,
      };
    }
    return {
      ok: false,
      updateType: "none",
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      error: err?.message || "Unable to reach GitHub",
      releaseUrl: GITHUB_REPO_URL,
    };
  }
}

function runPowerShell(command) {
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
      { windowsHide: true },
      (err, stdout, stderr) => {
        if (err) reject(new Error(stderr || err.message));
        else resolve(stdout);
      }
    );
  });
}

async function applyOtaUpdateFromGitHub(info) {
  const userData = app.getPath("userData");
  const zipPath = path.join(userData, "nobi-ota-update.zip");
  const extractDir = path.join(userData, "nobi-ota-extract");

  const sendProgress = (pct, status) => {
    mainWindow?.webContents.send("nobitv:update-progress", { pct, status });
  };

  sendProgress(5, "Downloading latest update from GitHub...");
  await downloadFileWithProgress(info.otaZipUrl || GITHUB_MAIN_ZIP, zipPath, (pct) => {
    sendProgress(Math.round(5 + pct * 0.55), "Downloading update package...");
  });

  sendProgress(65, "Extracting update files...");
  const psCmd = `
    $ErrorActionPreference = 'Stop'
    if (Test-Path '${extractDir}') { Remove-Item '${extractDir}' -Recurse -Force }
    Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force
    $root = Get-ChildItem '${extractDir}' -Directory | Select-Object -First 1
    if (-not $root) { throw 'Invalid update archive' }
    $srcDist = Join-Path $root.FullName 'app-dist'
    if (Test-Path $srcDist) {
      $dstDist = '${getLiveDistDir()}'
      if (Test-Path $dstDist) { Remove-Item $dstDist -Recurse -Force }
      Copy-Item $srcDist $dstDist -Recurse -Force
    }
    $srcElectron = Join-Path $root.FullName 'electron'
    if (Test-Path $srcElectron) {
      $dstElectron = '${getLiveElectronDir()}'
      New-Item -ItemType Directory -Path $dstElectron -Force | Out-Null
      foreach ($f in @('desktop-theme.css', 'desktop-shell.js', 'api-handlers.mjs')) {
        $fp = Join-Path $srcElectron $f
        if (Test-Path $fp) { Copy-Item $fp (Join-Path $dstElectron $f) -Force }
      }
    }
    Remove-Item '${extractDir}' -Recurse -Force
    Remove-Item '${zipPath}' -Force
  `;
  await runPowerShell(psCmd);

  saveOtaState({
    commitSha: info.commitSha || Date.now().toString(),
    version: info.latestVersion || app.getVersion(),
    updatedAt: new Date().toISOString(),
  });

  apiHandlers = null; // Force API handlers reload on restart
  sendProgress(100, "Update applied! Restarting NOBI TV...");
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  }, 600);

  return { ok: true, mode: "ota" };
}

async function applyBinaryUpdate(info) {
  const filename = path.basename(info.installerName || `NOBI-TV-Setup-${info.latestVersion}.exe`);
  const destPath = path.join(app.getPath("temp"), filename);
  const sendProgress = (pct, status) => {
    mainWindow?.webContents.send("nobitv:update-progress", { pct, status });
  };
  sendProgress(5, `Downloading ${filename}...`);
  await downloadFileWithProgress(info.installerUrl, destPath, (pct) => {
    sendProgress(Math.round(5 + pct * 0.9), `Downloading ${filename}...`);
  });
  sendProgress(100, "Installing update silently & restarting...");
  setTimeout(() => {
    try {
      const child = spawn(destPath, ["/S", "--updated"], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
    } catch {
      shell.openPath(destPath).catch(() => {});
    }
    app.quit();
  }, 500);
  return { ok: true, mode: "binary" };
}

function downloadFileWithProgress(url, destPath, onProgress) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": `NOBI-TV-Desktop/${app.getVersion()}` } },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          downloadFileWithProgress(res.headers.location, destPath, onProgress).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const total = parseInt(res.headers["content-length"] || "0", 10);
        let received = 0;
        const fileStream = fs.createWriteStream(destPath);
        res.on("data", (chunk) => {
          received += chunk.length;
          if (total > 0 && onProgress) {
            onProgress(Math.min(100, Math.round((received / total) * 100)), received, total);
          }
        });
        res.pipe(fileStream);
        fileStream.on("finish", () => fileStream.close(() => resolve(destPath)));
        fileStream.on("error", (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on("error", reject);
  });
}

// IPC window & desktop controls
ipcMain.handle("nobitv:win-minimize", () => {
  mainWindow?.minimize();
});

ipcMain.handle("nobitv:win-maximize", () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle("nobitv:win-is-maximized", () => {
  return Boolean(mainWindow?.isMaximized());
});

ipcMain.handle("nobitv:win-close", () => {
  mainWindow?.close();
});

ipcMain.handle("nobitv:toggle-fullscreen", () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle("nobitv:get-version", () => {
  const ota = loadOtaState();
  return ota.version || app.getVersion();
});

ipcMain.handle("nobitv:check-update", async () => {
  return checkForGitHubUpdate();
});

ipcMain.handle("nobitv:apply-one-click-update", async (_event, info) => {
  try {
    if (info?.updateType === "binary" && info?.installerUrl) {
      return await applyBinaryUpdate(info);
    }
    return await applyOtaUpdateFromGitHub(info || {});
  } catch (err) {
    return { ok: false, error: err?.message || "One-click update failed" };
  }
});

ipcMain.handle("nobitv:download-update", async (_event, payload) => {
  const url = payload?.url;
  const filename = path.basename(payload?.filename || "NOBI-TV-Update.exe");
  if (!url || !String(url).startsWith("https://")) {
    return { ok: false, error: "Invalid download URL" };
  }
  const destPath = path.join(app.getPath("downloads"), filename);
  try {
    await downloadFileWithProgress(url, destPath, (pct, received, total) => {
      mainWindow?.webContents.send("nobitv:update-progress", { pct, received, total });
    });
    if (payload?.autoLaunch && /\.exe$/i.test(filename)) {
      await shell.openPath(destPath);
    } else {
      shell.showItemInFolder(destPath);
    }
    return { ok: true, path: destPath };
  } catch (err) {
    return { ok: false, error: err?.message || "Download failed" };
  }
});

ipcMain.handle("nobitv:open-external", (_event, url) => {
  if (typeof url === "string" && (url.startsWith("https://") || url.startsWith("http://"))) {
    return shell.openExternal(url);
  }
});

// ---------------------------------------------------------------------------
// Built-in Third-Party Ad Blocker (Allowlists NOBI TV's own ads from index.html)
// ---------------------------------------------------------------------------
const OWN_AD_ALLOWLIST = [
  "5gvci.com", // Monetag Web Push (zone 12245776)
  "nap5k.com", // Monetag In-Page Push (zone 12245779)
  "n6wxm.com", // Monetag Vignette Banner (zone 12245785)
];

const THIRD_PARTY_AD_DOMAINS = [
  "doubleclick.net",
  "googlesyndication.com",
  "adservice.google.com",
  "pagead2.googlesyndication.com",
  "adsterra.com",
  "popads.net",
  "popcash.net",
  "propellerads.com",
  "exoclick.com",
  "juicyads.com",
  "taboola.com",
  "outbrain.com",
  "mgid.com",
  "clickadu.com",
  "adcash.com",
  "hilltopads.net",
  "admaven.com",
  "profitableratecpm.com",
  "highperformanceformat.com",
  "effectiveratecpm.com",
  "alwingulla.com",
  "onclkds.com",
  "tsyndicate.com",
  "realsrv.com",
  "trafficjunky.net",
  "bidvertiser.com",
  "revcontent.com",
  "pubmatic.com",
  "criteo.com",
  "adnxs.com",
  "scorecardresearch.com",
  "hotjar.com",
  "clarity.ms",
  "amazon-adsystem.com",
  "adsafeprotected.com",
  "moatads.com",
  "quantserve.com",
  "openx.net",
  "rubiconproject.com",
  "casalemedia.com",
  "smartadserver.com",
  "yieldmo.com",
  "sharethrough.com",
  "imasdk.googleapis.com",
  "acscdn.com",
  "acint.net",
  "adskeeper.com",
  "adspyglass.com",
  "adtrue.com",
  "a-ads.com",
  "bidgear.com",
  "bmcdn6.com",
  "bouncingclicks.com",
  "clkmon.com",
  "dolohen.com",
  "exosrv.com",
  "galaksion.com",
  "onclasrv.com",
  "highcpmgate.com",
  "highrevenuegate.com",
  "histats.com",
  "jads.co",
  "kadam.net",
  "magsrv.com",
  "mc.yandex.ru",
  "mybestmv.com",
  "notifpush.com",
  "onclickalgo.com",
  "onclickmax.com",
  "onclickmega.com",
  "onclickperformance.com",
  "onclicksuper.com",
  "onclckmn.com",
  "opoxv.com",
  "pemsrv.com",
  "plugrush.com",
  "popmyads.com",
  "propush.me",
  "pushame.com",
  "pushwhy.com",
  "realwap.net",
  "richads.com",
  "richpush.co",
  "rtmark.net",
  "adform.net",
  "vemtouten.com",
  "vidazoo.com",
  "wpushsdk.com",
  "ylx-1.com",
  "zeustrack.io",
  "zeroredirect.com",
  "bvtpk.com",
  "mvt10.com",
  "whos.amung.us",
  "dtscout.com",
  "tapad.com",
  "adsrvr.org",
  "adroll.com",
  "media.net",
  "smartclip.net",
  "spotxchange.com",
  "springserve.com",
  "connatix.com",
  "aniview.com",
  "vdo.ai",
  "playwire.com",
  "nitropay.com",
  "ezoic.net",
  "infolinks.com",
  "monetag.com",
];

const THIRD_PARTY_AD_PATTERNS = [
  /[/?&.](vast|vmap|preroll|midroll|postroll|popunder|popads|inpagepush|adserver|adsystem|adservice|pagead|syndication|banner_ad|video_ad|clicktrack|trackad)[/?&.=_-]/i,
  /\/(ads|ad|adv|banner|pop|pops|popunder|sponsor|track|pixel|prebid)\//i,
];

const MEDIA_OR_SAFE_HOSTS = [
  "127.0.0.1",
  "localhost",
  "themoviedb.org",
  "tmdb.org",
  "supabase.co",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "github.com",
  "githubusercontent.com",
  "youtube.com",
  "ytimg.com",
  "googlevideo.com",
  "jiosaavn.com",
  "saavn.dev",
  "lrclib.net",
];

let adBlockEnabled = true;
let blockedAdsCount = 0;

function isOwnAdUrl(urlStr) {
  const lower = urlStr.toLowerCase();
  return OWN_AD_ALLOWLIST.some((d) => lower.includes(d));
}

function isBlockedThirdPartyAd(urlStr, resourceType, referrer) {
  if (!adBlockEnabled || !urlStr) return false;
  const lower = urlStr.toLowerCase();
  const refLower = String(referrer || "").toLowerCase();
  const isPlayerContext = refLower.includes("/watch") || (serverOrigin && refLower && !refLower.startsWith(serverOrigin.toLowerCase()));

  // Inside video player / third-party player iframes: block ALL ads (even our own head ads)
  if (isOwnAdUrl(urlStr)) {
    return isPlayerContext;
  }

  if (MEDIA_OR_SAFE_HOSTS.some((h) => lower.includes(h))) return false;
  if (THIRD_PARTY_AD_DOMAINS.some((d) => lower.includes(d))) return true;
  if (/\.(m3u8|ts|m4s|mp4|webm|vtt|srt|flac|mp3|m4a|ogg)(\?|$)/i.test(lower)) return false;
  if (resourceType === "mainFrame" || resourceType === "subFrame") {
    return THIRD_PARTY_AD_DOMAINS.some((d) => lower.includes(d));
  }
  return THIRD_PARTY_AD_PATTERNS.some((re) => re.test(lower));
}

let braveBlocker = null;

async function initBraveAdBlocker() {
  try {
    const { ElectronBlocker } = require("@ghostery/adblocker-electron");
    const fetch = require("cross-fetch");
    const cachePath = path.join(app.getPath("userData"), "brave-adblocker-engine.bin");

    braveBlocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
      path: cachePath,
      read: fs.promises.readFile,
      write: fs.promises.writeFile,
    });

    braveBlocker.on("request-blocked", () => {
      blockedAdsCount++;
    });

    if (adBlockEnabled) {
      braveBlocker.enableBlockingInSession(session.defaultSession);
    }
    console.log("[NOBI TV] Brave-style adblocker engine active (EasyList + EasyPrivacy).");
  } catch (err) {
    console.warn("[NOBI TV] Brave adblocker init warning:", err?.message || err);
  }
}

function installAdBlocker() {
  try {
    // 1. Activate Brave-style EasyList / EasyPrivacy / uBlock-compatible engine
    void initBraveAdBlocker();

    // 2. Block popups & onclick ad tabs across ALL webContents (including embedded player iframes)
    app.on("web-contents-created", (_event, contents) => {
      contents.setWindowOpenHandler(({ url }) => {
        if (
          (serverOrigin && url.startsWith(serverOrigin)) ||
          url.includes("accounts.google.com") ||
          url.includes("supabase.co")
        ) {
          return { action: "allow" };
        }
        if (adBlockEnabled) {
          blockedAdsCount++;
        }
        return { action: "deny" };
      });
    });
  } catch (err) {
    console.warn("[NOBI TV] Ad blocker init warning:", err?.message || err);
  }
}

ipcMain.handle("nobitv:get-adblock", () => ({
  enabled: adBlockEnabled,
  blockedCount: blockedAdsCount,
}));

ipcMain.handle("nobitv:set-adblock", (_e, enabled) => {
  adBlockEnabled = Boolean(enabled);
  if (braveBlocker) {
    try {
      if (adBlockEnabled) {
        braveBlocker.enableBlockingInSession(session.defaultSession);
      } else {
        braveBlocker.disableBlockingInSession(session.defaultSession);
      }
    } catch {}
  }
  return { enabled: adBlockEnabled, blockedCount: blockedAdsCount };
});

ipcMain.handle("nobitv:clear-cache", async () => {
  try {
    await session.defaultSession.clearCache();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "Failed to clear cache" };
  }
});

// Single-instance lock so reopening focuses the existing window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      installAdBlocker();
      const origin = await startLocalServer();
      createWindow(origin);
      createTray();
    } catch (err) {
      console.error("[NOBI TV] Startup failed:", err);
      app.quit();
    }
  });

  app.on("before-quit", () => {
    if (localServer) {
      try {
        localServer.close();
      } catch {}
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
