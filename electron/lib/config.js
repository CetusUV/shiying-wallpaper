'use strict';

/**
 * 配置持久化模块
 * 配置以 JSON 形式保存在 Electron userData 目录下，方便用户随时查看与迁移。
 */
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULTS = {
  // 当前浏览图源
  source: 'bing',
  // 图源相关设置
  sources: {
    unsplashKey: '',
    localDir: '',
    nasaKey: '',
  },
  // 界面主题：system 跟随系统 / dark / light
  theme: 'system',
  // 网络代理，例如 http://127.0.0.1:7890（海外图源需要），留空跟随系统
  proxy: '',
  // 自动更换桌面
  autoDesktop: { enabled: true, interval: 60 },
  // 自动更换锁屏
  autoLock: { enabled: false, interval: 120 },
  // 每日一言
  quote: true,
  // 系统通知
  notify: false,
  // 开机自启
  launchAtLogin: false,
  // 壁纸铺满方式：fill / fit / stretch / center / tile / span
  style: 'fill',
  // 收藏与不喜欢
  favorites: [],
  disliked: [],
  // 最近一次设置的壁纸
  lastDesktop: null,
  lastLock: null,
  // 最近用过的壁纸视觉键（避免自动更换短期内抽到同一张）
  recent: { desktop: [], lock: [] },
  // 最近一次自动更换的时间戳（用于重启后补齐周期）
  lastChangeAt: { desktop: 0, lock: 0 },
};

let cache = null;

function configPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(base, patch) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [key, value] of Object.entries(patch || {})) {
    if (isPlainObject(value) && isPlainObject(out[key])) {
      out[key] = deepMerge(out[key], value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

function getConfig() {
  if (cache) return cache;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    cache = deepMerge(DEFAULTS, raw);
  } catch {
    cache = JSON.parse(JSON.stringify(DEFAULTS));
  }
  return cache;
}

function update(patch) {
  cache = deepMerge(getConfig(), patch);
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(cache, null, 2), 'utf8');
  } catch (err) {
    console.error('[config] 保存失败:', err.message);
  }
  return cache;
}

module.exports = { DEFAULTS, getConfig, update, configPath };
