'use strict';

/**
 * 一键构建并归档安装包（Windows）
 * 流程：electron-builder --dir → rcedit 写版本/图标 → NSIS 打包 → 按版本归档到 installers/
 * 用法：npm run release
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;
// 每次构建用全新的暂存目录，避免上一次残留的 app.asar 被占用导致清理失败
const STAGE = path.join(ROOT, `dist-stage-${Date.now()}`);
const STAGE_REL = path.relative(ROOT, STAGE).replace(/\\/g, '/');
const OUT = path.join(ROOT, 'dist-out');
const BUILDER_CLI = path.join(ROOT, 'node_modules', 'electron-builder', 'cli.js');

function run(command, args, cwd = ROOT) {
  console.log(`\n[build] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} 退出码 ${result.status}`);
}

/** 用 Node 直接跑 electron-builder CLI，避免 Windows 下 npx.cmd 无法 spawn 的问题 */
function buildBuilder(args) {
  run(process.execPath, [BUILDER_CLI, ...args]);
}

function findRcedit() {
  const base = path.join(os.homedir(), 'AppData', 'Local', 'electron-builder', 'Cache', 'winCodeSign');
  if (!fs.existsSync(base)) throw new Error('找不到 electron-builder winCodeSign 缓存目录');
  const candidates = [];
  for (const dir of fs.readdirSync(base)) {
    const exe = path.join(base, dir, 'rcedit-x64.exe');
    if (fs.existsSync(exe)) candidates.push({ exe, mtime: fs.statSync(exe).mtimeMs });
  }
  if (!candidates.length) throw new Error('找不到 rcedit-x64.exe');
  candidates.sort((a, b) => b.mtime - a.mtime);
  return candidates[0].exe;
}

function main() {
  console.log(`[build] 开始构建 ${pkg.productName} v${version}`);

  // 1) 生成未打包目录，跳过 rcedit/签名（Windows 无符号链接权限）
  buildBuilder([
    '--win', '--dir',
    '--config.win.signAndEditExecutable=false',
    `-c.directories.output=${STAGE_REL}`,
  ]);

  // 2) 手动写入图标与版本信息
  const exe = path.join(STAGE, 'win-unpacked', `${pkg.productName}.exe`);
  const rcedit = findRcedit();
  run(rcedit, [
    exe,
    '--set-icon', path.join(ROOT, 'assets', 'icon.ico'),
    '--set-version-string', 'ProductVersion', version,
    '--set-version-string', 'FileVersion', version,
  ]);

  // 3) 用 prepackaged 目录生成 NSIS 安装包
  buildBuilder([
    '--prepackaged', `${STAGE_REL}/win-unpacked`,
    '--win', 'nsis', '--config.win.signAndEditExecutable=false',
    '-c.directories.output=dist-out',
  ]);

  // 4) 按版本归档（每个版本一个独立目录）
  run(process.execPath, [path.join(__dirname, 'archive-installers.js')]);

  console.log(`\n[build] 完成：installers/${version}/拾影壁纸 Setup ${version}.exe`);
  console.log(`[build] 已归档，dist-out 中不再堆积历史安装包。`);
}

main();
