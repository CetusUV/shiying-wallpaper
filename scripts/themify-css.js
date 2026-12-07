'use strict';

/**
 * 把 styles.css 中的硬编码颜色替换为主题变量，便于实现浅色主题
 * 运行一次即可：node scripts/themify-css.js
 */
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'renderer', 'styles.css');
let css = fs.readFileSync(file, 'utf8');
const before = css.length;

// 文本颜色（白色文本与浅灰文本 → --txt-rgb）
css = css.replace(/color:\s*rgba\(255, 255, 255, ([\d.]+)\)/g, 'color: rgb(var(--txt-rgb) / $1)');
css = css.replace(/rgba\(238, 242, 239, ([\d.]+)\)/g, 'rgb(var(--txt-rgb) / $1)');

// 边框颜色（白色描边 → --ovl-rgb）
css = css.replace(
  /border(?:-color)?:\s*(1px solid\s*)rgba\(255, 255, 255, ([\d.]+)\)/g,
  'border$1rgb(var(--ovl-rgb) / $2)'
);

// 其余白色叠加（背景、阴影等）→ --ovl-rgb
css = css.replace(/rgba\(255, 255, 255, ([\d.]+)\)/g, 'rgb(var(--ovl-rgb) / $1)');

// 薄荷点缀色
css = css.replace(/rgba\(168, 230, 196, ([\d.]+)\)/g, 'rgb(var(--accent-rgb) / $1)');

// 背景遮罩（深色渐变）
css = css.replace(/rgba\(6, 9, 7, ([\d.]+)\)/g, 'rgb(var(--veil-rgb) / $1)');
css = css.replace(/rgba\(10, 15, 12, ([\d.]+)\)/g, 'rgb(var(--veil2-rgb) / $1)');
css = css.replace(/#eef2ef/g, 'rgb(var(--txt-rgb))');

fs.writeFileSync(file, css, 'utf8');
console.log('完成，长度', before, '->', css.length);
