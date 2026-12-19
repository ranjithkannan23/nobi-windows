const path = require("path");
const fs = require("fs");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const iconPath = path.resolve(__dirname, "..", "assets", "nobitv-logo.ico");

  if (!fs.existsSync(exePath) || !fs.existsSync(iconPath)) {
    console.warn("[afterPack] Skipping icon patch — missing exe or ico:", exePath, iconPath);
    return;
  }

  try {
    const rceditMod = await import("rcedit");
    const rcedit = rceditMod.rcedit || rceditMod.default;
    await rcedit(exePath, {
      icon: iconPath,
      "version-string": {
        ProductName: "NOBI TV",
        FileDescription: "NOBI TV Desktop — Movies, TV Shows, Anime & Lossless Music",
        CompanyName: "NOBI TV",
        LegalCopyright: "Copyright © 2026 NOBI TV",
        OriginalFilename: "NOBI TV.exe",
      },
      "file-version": context.packager.appInfo.version || "1.0.0",
      "product-version": context.packager.appInfo.version || "1.0.0",
    });
    console.log("[afterPack] Embedded NOBI TV logo icon into:", exePath);
  } catch (err) {
    console.warn("[afterPack] rcedit warning:", err?.message || err);
  }
};
