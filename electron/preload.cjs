const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nobitvDesktop", {
  isDesktopApp: true,
  platform: process.platform,
  osVersion: process.getSystemVersion ? process.getSystemVersion() : "",
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  minimize: () => ipcRenderer.invoke("nobitv:win-minimize"),
  toggleMaximize: () => ipcRenderer.invoke("nobitv:win-maximize"),
  close: () => ipcRenderer.invoke("nobitv:win-close"),
  isMaximized: () => ipcRenderer.invoke("nobitv:win-is-maximized"),
  toggleFullscreen: () => ipcRenderer.invoke("nobitv:toggle-fullscreen"),
  openExternal: (url) => ipcRenderer.invoke("nobitv:open-external", url),
  getVersion: () => ipcRenderer.invoke("nobitv:get-version"),
  checkUpdate: () => ipcRenderer.invoke("nobitv:check-update"),
  applyOneClickUpdate: (info) => ipcRenderer.invoke("nobitv:apply-one-click-update", info),
  downloadUpdate: (payload) => ipcRenderer.invoke("nobitv:download-update", payload),
  getAdBlock: () => ipcRenderer.invoke("nobitv:get-adblock"),
  setAdBlock: (enabled) => ipcRenderer.invoke("nobitv:set-adblock", enabled),
  clearCache: () => ipcRenderer.invoke("nobitv:clear-cache"),
  onUpdateResult: (cb) => {
    const handler = (_e, val) => cb(val);
    ipcRenderer.on("nobitv:update-result", handler);
    return () => ipcRenderer.removeListener("nobitv:update-result", handler);
  },
  onUpdateProgress: (cb) => {
    const handler = (_e, val) => cb(val);
    ipcRenderer.on("nobitv:update-progress", handler);
    return () => ipcRenderer.removeListener("nobitv:update-progress", handler);
  },
  onMaximizeChange: (cb) => {
    const handler = (_e, val) => cb(Boolean(val));
    ipcRenderer.on("nobitv:maximize-changed", handler);
    return () => ipcRenderer.removeListener("nobitv:maximize-changed", handler);
  },
  onFullscreenChange: (cb) => {
    const handler = (_e, val) => cb(Boolean(val));
    ipcRenderer.on("nobitv:fullscreen-changed", handler);
    return () => ipcRenderer.removeListener("nobitv:fullscreen-changed", handler);
  },
});
