'use strict';

/**
 * 安装包归档脚本
 * 把 dist-out 里散落的「拾影壁纸 Setup <版本>.exe」按版本移动到 installers/<版本>/，
 * 每个版本一个独立目录，避免多版本混在一起。
 *
 * 用法：node scripts/archive-installers.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist-out');
const ARCHIVE = path.join(ROOT, 'installers');

function archive() {
  if (!fs.existsSync(DIST)) {
    console.log('[archive] 没有 dist-out 目录，无需归档');
    return;
  }
  fs.mkdirSync(ARCHIVE, { recursive: true });

  const entries = fs.readdirSync(DIST, { withFileTypes: true });
  const moved = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = entry.name.match(/^拾影壁纸 Setup (\d+\.\d+\.\d+)\.exe(\.blockmap)?$/);
    if (!match) continue;

    const version = match[1];
    const targetDir = path.join(ARCHIVE, version);
    fs.mkdirSync(targetDir, { recursive: true });

    const src = path.join(DIST, entry.name);
    const dest = path.join(targetDir, entry.name);
    if (fs.existsSync(dest)) {
      console.log(`[archive] 跳过（已归档）: ${entry.name}`);
      continue;
    }
    fs.renameSync(src, dest);
    moved.push(`${version}/${entry.name}`);
  }

  if (moved.length) {
    console.log('[archive] 已归档:');
    for (const item of moved) console.log('  - ' + item);
  } else {
    console.log('[archive] 没有新安装包需要归档');
  }
}

archive();
