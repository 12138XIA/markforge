const fs = require('fs');
const path = require('path');

/**
 * Electron-builder afterPack hook:
 * Strips ~48 MB of unused Chromium locale packs and license bloat before packing .exe
 */
exports.default = async function afterPack(context) {
  const appOutDir = context.appOutDir;
  let savedBytes = 0;

  // 1. Keep only zh-CN and en-US Chromium locales (~39 MB saved)
  const localesDir = path.join(appOutDir, 'locales');
  if (fs.existsSync(localesDir)) {
    const keep = new Set(['zh-CN.pak', 'en-US.pak']);
    for (const file of fs.readdirSync(localesDir)) {
      if (!keep.has(file)) {
        const full = path.join(localesDir, file);
        try {
          const stat = fs.statSync(full);
          if (stat.isFile()) {
            savedBytes += stat.size;
            fs.unlinkSync(full);
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // 2. Remove bulky license html (~8.75 MB saved)
  for (const removable of ['LICENSES.chromium.html', 'LICENSE.electron.txt']) {
    const full = path.join(appOutDir, removable);
    if (fs.existsSync(full)) {
      try {
        savedBytes += fs.statSync(full).size;
        fs.unlinkSync(full);
      } catch {
        // ignore
      }
    }
  }

  console.log(
    `[afterPack] Pruned ${(savedBytes / (1024 * 1024)).toFixed(2)} MB of unused Chromium locales/licenses`
  );
};
