'use strict';

/**
 * 生成 Bing 历史壁纸内置清单（一次性构建脚本，不需要每天运行）
 *
 * 数据来源：niumoo/bing-wallpaper（MIT）的按月归档 README。
 * 这些归档只在 GitHub 上，国内运行时不可达，所以把 OHR 图片 ID 固化成本地 JSON。
 * 图片本身走 cn.bing.com/th?id=... 直链（国内可达，实测 3840×2160）。
 *
 * 用法：node scripts/gen-bing-history.js
 */
const fs = require('fs');
const path = require('path');

// 每个月归档 README 的原始文本（从 GitHub 获取后粘贴到这里，或由 tools/fetch-bing-history 生成）
const SOURCE_DIR = path.join(__dirname, '..', '.cache', 'bing-archive');
const OUT = path.join(__dirname, '..', 'electron', 'lib', 'data', 'bing-history.json');

function main() {
  if (!fs.existsSync(SOURCE_DIR)) {
    console.error('缺少归档缓存目录：' + SOURCE_DIR);
    process.exit(1);
  }
  const seen = new Set();
  const items = [];
  for (const name of fs.readdirSync(SOURCE_DIR)) {
    if (!name.endsWith('.md')) continue;
    const text = fs.readFileSync(path.join(SOURCE_DIR, name), 'utf8');
    // 匹配 th?id=OHR.<Name>_<MKT><NUM>_UHD.jpg 以及中间的日期
    const re = /OHR\.([A-Za-z0-9]+)_([A-Z]{2}-[A-Z]{2})(\d+)_UHD\.jpg[^)]*?\)(\d{4}-\d{2}-\d{2})/g;
    let m;
    while ((m = re.exec(text))) {
      const [, visual, mkt, num, date] = m;
      const key = visual.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ v: visual, m: mkt + num, d: date });
    }
  }
  items.sort((a, b) => b.d.localeCompare(a.d));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(items), 'utf8');
  console.log('生成 ' + items.length + ' 条历史壁纸 → ' + OUT);
}

main();
