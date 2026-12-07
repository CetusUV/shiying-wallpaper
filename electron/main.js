'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  net,
  shell,
  dialog,
  Notification,
  Tray,
  Menu,
  nativeImage,
  session,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const { getConfig, update, configPath } = require('./lib/config');
const { SOURCES, META, fetchImages, setHttpFetch } = require('./lib/sources');
const {
  setDesktop,
  setLock,
  setLockWithUAC,
  installLockHelper,
  hasLockHelper,
  clearCspPolicy,
} = require('./lib/wallpaper');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const isDev = process.argv.includes('--dev');

/** 主窗口 */
let win = null;
/** 托盘 */
let tray = null;
/** 自动更换定时器 */
const timers = { desktop: null, lock: null };
/** 防止同一目标并发更换 */
const busy = { desktop: false, lock: false };
/** 当前图源缓存池 */
const pool = { source: null, items: [], page: 1, at: 0 };

/* ------------------------------- 自定义协议 -------------------------------- */

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
  {
    // 远程图片代理：由主进程带 UA/Referer 抓取，解决 http 混合内容与防盗链
    scheme: 'img',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

function toMediaUrl(filePath) {
  return `media://local/?p=${encodeURIComponent(filePath)}`;
}

/** 远程图片走主进程代理，渲染层不再直接请求外链 */
function toRemoteImgUrl(url) {
  if (!/^https?:/i.test(url || '')) return url;
  return `img://remote/?u=${encodeURIComponent(url)}`;
}

/** 安全日志：控制台管道断裂（EPIPE）时不再抛未捕获异常 */
function safeLog(message) {
  try {
    console.log(message);
  } catch {
    /* 忽略 */
  }
}

// 全局兜底：未捕获异常写入日志而不是弹「JavaScript error」对话框打断使用
process.on('uncaughtException', (err) => {
  try {
    const logFile = path.join(app.getPath('userData'), 'main-error.log');
    fs.appendFileSync(
      logFile,
      `${new Date().toISOString()} ${err?.stack || err?.message || err}\n`
    );
  } catch {
    /* 忽略 */
  }
  safeLog('[main] 未捕获异常:', err?.message);
});

/* --------------------------------- 代理管理 -------------------------------- */

/** 让所有网络请求（图源 API + 图片下载）走指定代理；空则跟随系统 */
async function applyProxy(proxy) {
  const rules = String(proxy || '').trim();
  try {
    if (rules) {
      await session.defaultSession.setProxy({ proxyRules: rules });
    } else {
      await session.defaultSession.setProxy({ mode: 'system' });
    }
    return true;
  } catch (err) {
    console.warn('[proxy] 应用代理失败:', err.message);
    return false;
  }
}

/** 读取 Windows 系统代理（注册表） */
async function readSystemProxy() {
  try {
    const out = await run('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$p = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; if ($p.ProxyEnable -eq 1 -and $p.ProxyServer) { Write-Output $p.ProxyServer }",
    ]);
    return out.trim().split(/\r?\n/)[0] || null;
  } catch {
    return null;
  }
}

/** 用指定代理规则请求一次测试地址，成功返回 true */
function probeThrough(rules, url, timeout = 7000) {
  return new Promise((resolve) => {
    const ses = session.fromPartition(`probe-${Math.random()}`);
    let settled = false;
    const finish = (ok) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    const timer = setTimeout(() => finish(false), timeout);
    ses
      .setProxy({ proxyRules: rules })
      .then(() => {
        const request = net.request({ url, session: ses, redirect: 'follow' });
        request.setHeader('User-Agent', UA);
        request.on('response', (response) => {
          clearTimeout(timer);
          finish(response.statusCode >= 200 && response.statusCode < 400);
          response.on('data', () => {});
        });
        request.on('error', () => {
          clearTimeout(timer);
          finish(false);
        });
        request.end();
      })
      .catch(() => {
        clearTimeout(timer);
        finish(false);
      });
  });
}

/**
 * 自动检测可用网络路径：直连 → 系统代理 → 常见本地代理端口
 * 命中即返回，检测结果会保存到配置并立即生效
 */
async function detectProxy() {
  const testUrl = 'https://wallhaven.cc/api/v1/search?page=1&sorting=toplist';
  const candidates = [{ label: '直连', rules: '' }];
  const systemProxy = await readSystemProxy();
  if (systemProxy) {
    candidates.push({ label: `系统代理 ${systemProxy}`, rules: systemProxy });
  }
  for (const port of [7890, 7897, 10809, 1080, 8888, 8080]) {
    candidates.push({ label: `本地代理 127.0.0.1:${port}`, rules: `127.0.0.1:${port}` });
  }

  for (const candidate of candidates) {
    const ok = await probeThrough(candidate.rules, testUrl);
    if (ok) return { ok: true, proxy: candidate.rules, label: candidate.label };
  }
  return { ok: false };
}

/* --------------------------------- 工具函数 -------------------------------- */

function cacheDir() {
  const dir = path.join(app.getPath('userData'), 'cache');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function guessExt(url, contentType) {
  const fromUrl = (url || '').split('?')[0].match(/\.(jpe?g|png|webp|bmp|avif)$/i);
  if (fromUrl) return fromUrl[1].toLowerCase().replace('jpeg', 'jpg');
  if (/png/i.test(contentType || '')) return 'png';
  if (/webp/i.test(contentType || '')) return 'webp';
  return 'jpg';
}

function safeName(id) {
  return String(id).replace(/[^\w.-]/g, '_').slice(0, 80);
}

/**
 * 把图片下载到本地缓存，返回本地绝对路径。
 * 已缓存则直接复用，避免重复流量。
 */
async function download(item, onProgress) {
  if (item.localPath) return item.localPath;

  // 命中缓存则直接复用（不区分扩展名）
  const base = safeName(item.id);
  const cached = fs
    .readdirSync(cacheDir())
    .find((name) => name.startsWith(`${base}.`) && !name.endsWith('.part'));
  if (cached) {
    const file = path.join(cacheDir(), cached);
    if (fs.statSync(file).size > 20000) return file;
  }

  // 多候选地址依次尝试（如百度：原图 → 备选 → 中图），
  // 下载后解码真实像素，宽度过小的（图床用缩略图冒充原图）自动换下一个
  const candidates = item.candidates?.length ? item.candidates : [item.full];
  let accepted = null;
  let lastStatus = 0;
  let lastExt = 'jpg';

  for (const url of candidates) {
    let res;
    try {
      res = await net.fetch(url, {
        headers: { 'User-Agent': UA, Referer: new URL(url).origin + '/' },
      });
      // NASA 影像库：部分原图是 tif，~orig.jpg 会 404，依次降级尝试其它尺寸
      if (res.status === 404 && /images-assets\.nasa\.gov/.test(url)) {
        for (const suffix of ['~large.jpg', '~medium.jpg']) {
          const fallbackUrl = url.replace(/~orig\.jpg/, suffix);
          const r2 = await net.fetch(fallbackUrl, { headers: { 'User-Agent': UA } });
          if (r2.ok) {
            res = r2;
            break;
          }
        }
      }
    } catch {
      try {
        // 部分图床会校验 Referer，失败后去掉再试一次
        res = await net.fetch(url, { headers: { 'User-Agent': UA } });
      } catch {
        continue;
      }
    }
    if (!res.ok) {
      lastStatus = res.status;
      continue;
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 20000) continue;

    // 分辨率准入：能解码且宽度 < 1280 视为低清冒充，换下一个候选
    try {
      const img = nativeImage.createFromBuffer(buffer);
      if (!img.isEmpty() && img.getSize().width < 1280) continue;
    } catch {
      /* 解不开就不做限制 */
    }

    accepted = buffer;
    lastExt = guessExt(url, res.headers.get('content-type'));
    item.full = url; // 记录实际生效的地址
    break;
  }

  if (!accepted) {
    if (lastStatus) throw new Error(`图片下载失败 (HTTP ${lastStatus})`);
    throw new Error('图片实际分辨率过低，已自动跳过（可换个关键词或图源）');
  }

  const dest = path.join(cacheDir(), `${safeName(item.id)}.${lastExt}`);
  await fs.promises.writeFile(dest, accepted);
  if (onProgress) onProgress(1);
  trimCache();
  return dest;
}

/** 缓存只保留最近 120 张，避免无限膨胀 */
function trimCache() {
  try {
    const dir = cacheDir();
    const files = fs
      .readdirSync(dir)
      .map((name) => ({ name, ...fs.statSync(path.join(dir, name)) }))
      .filter((f) => f.isFile() && f.name !== 'nasa-apod-cache.json')
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    files.slice(120).forEach((f) => {
      try {
        fs.unlinkSync(path.join(dir, f.name));
      } catch {
        /* 忽略占用中的文件 */
      }
    });
  } catch {
    /* 忽略 */
  }
}

/* --------------------------------- 图源池 --------------------------------- */

async function getPool(sourceId, { force = false, page } = {}) {
  const config = getConfig();
  // 图池缓存 10 分钟，但跨天必定失效：保证应用常开过夜时第二天换成新一批图
  const dayKey = require('./lib/daily-rotate').todayKey();
  if (
    !force &&
    !page &&
    pool.source === sourceId &&
    pool.items.length &&
    pool.day === dayKey &&
    Date.now() - pool.at < 10 * 60 * 1000
  ) {
    return pool.items;
  }

  const maxPage = META[sourceId]?.pages || 1;
  const targetPage = page || 1 + Math.floor(Math.random() * maxPage);
  const items = await fetchImages(sourceId, {
    page: targetPage,
    config,
    toMediaUrl,
    cacheDir: cacheDir(),
  });
  const filtered = items.filter((i) => !config.disliked.includes(i.id));
  pool.source = sourceId;
  pool.page = targetPage;
  pool.items = filtered;
  pool.at = Date.now();
  pool.day = dayKey;
  return filtered;
}

/** 视觉去重键：同一张 Bing 壁纸跨日期/市场 URL 不同，按 OHR 名称判定为同一张 */
function visualKey(item) {
  const url = String(item?.full || item?.thumb || '');
  const m = url.match(
    /OHR\.(.+?)_(?:[A-Za-z]{2}-[A-Za-z]{2}|[A-Za-z]{2,3})\d+_UHD/i
  );
  return (m ? `ohr:${m[1]}` : item?.id || url).toLowerCase();
}

/* ------------------------------- 更换壁纸逻辑 ------------------------------- */

async function applyWallpaper(target, item) {
  if (!item) throw new Error('没有可用的壁纸');
  send('wallpaper:status', { target, phase: 'downloading', item });
  const file = await download(item, (p) =>
    send('wallpaper:status', { target, phase: 'downloading', progress: p, item })
  );

  send('wallpaper:status', { target, phase: 'applying', item });
  const config = getConfig();
  if (target === 'desktop') {
    await setDesktop(file, config.style);
  } else {
    try {
      await setLock(file);
    } catch (err) {
      // 需要提权时询问用户是否一次性授权（之后换锁屏不再弹任何窗）
      if (err.code !== 'LOCK_NEEDS_ELEVATION') throw err;

      const isPolicy = err.reason === 'CSP_POLICY';
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        title: '一次性授权',
        message: isPolicy
          ? '检测到旧版锁屏策略占位，是否一次性清除？'
          : '更换锁屏壁纸需要管理员权限，是否进行一次性授权？',
        detail: isPolicy
          ? '旧版本曾写入系统级锁屏策略，它会阻止免提权接口生效。清除后以后换锁屏都不会再弹窗，只需现在授权一次。'
          : '授权后可免除后续更换锁屏时的确认弹窗。不授权则本次需在 UAC 弹窗中确认。',
        buttons: ['一次性授权（推荐）', '本次使用弹窗'],
        defaultId: 0,
        cancelId: 1,
      });

      if (response === 0) {
        if (isPolicy) {
          send('toast', { type: 'info', message: '正在清除旧锁屏策略，请在 UAC 弹窗中点「是」…' });
          await clearCspPolicy();
        } else {
          send('toast', { type: 'info', message: '正在安装锁屏助手，请在 UAC 弹窗中点「是」…' });
          await installLockHelper();
        }
        send('lock:helper-ready');
        await setLock(file);
      } else {
        await setLockWithUAC(file);
      }
    }
  }

  const record = {
    id: item.id,
    source: item.source,
    title: item.title,
    author: item.author,
    thumb: item.thumb,
    full: item.full,
    width: item.width,
    height: item.height,
    file,
    local: toMediaUrl(file),
    at: Date.now(),
  };

  const recent = { ...(getConfig().recent || {}) };
  recent[target] = [visualKey(item), ...(recent[target] || []).filter((k) => k !== visualKey(item))].slice(0, 12);
  update({
    [target === 'desktop' ? 'lastDesktop' : 'lastLock']: record,
    recent,
    lastChangeAt: { ...getConfig().lastChangeAt, [target]: Date.now() },
  });

  send('wallpaper:changed', { target, item: record });
  return record;
}

async function rotate(target, options = {}) {
  if (busy[target]) return { ok: false, reason: 'busy' };
  busy[target] = true;
  try {
    const config = getConfig();

    // 图源失败或为空时，自动改用「Bing 每日」，保证「立即换一张」始终可用
    let items = [];
    try {
      items = await getPool(config.source);
    } catch (err) {
      console.warn('[rotate] 图源拉取失败，尝试回退:', err.message);
    }
    if (!items.length && config.source !== 'bing') {
      send('toast', {
        type: 'info',
        message: `「${META[config.source]?.name || config.source}」暂时不可用，本次改用 Bing 每日壁纸`,
      });
      items = await getPool('bing');
    }
    if (!items.length) throw new Error('当前图源没有取到图片，请稍后再试');

    // 避开最近用过的壁纸：按视觉键排除，防止同一张图跨日期/市场换个 id 后又出现
    const excludeId =
      options.excludeId ||
      (target === 'desktop' ? config.lastDesktop?.id : config.lastLock?.id);
    const recent = new Set((config.recent?.[target] || []).map((k) => String(k).toLowerCase()));
    const excludeItem = items.find((i) => i.id === excludeId);
    if (excludeItem) recent.add(visualKey(excludeItem));

    let candidates = items.filter((i) => !recent.has(visualKey(i)) && i.id !== excludeId);
    // 图池太小（例如 Bing 每日只有 8 张）时，只排除最近 3 张，保证还有得选
    if (candidates.length < 2) {
      const shortRecent = new Set((config.recent?.[target] || []).slice(0, 3));
      candidates = items.filter((i) => !shortRecent.has(visualKey(i)) && i.id !== excludeId);
    }
    if (candidates.length) items = candidates;

    const item = items[Math.floor(Math.random() * items.length)];
    const record = await applyWallpaper(target, item);

    if (config.notify) {
      new Notification({
        title: target === 'desktop' ? '桌面壁纸已更换' : '锁屏壁纸已更换',
        body: `${record.title} · 来自 ${META[record.source]?.name || record.source}`,
        silent: true,
      }).show();
    }
    if (options.silent !== true) {
      send('toast', {
        type: 'success',
        message: `${target === 'desktop' ? '桌面' : '锁屏'}已更换：${record.title}`,
      });
    }
    return { ok: true, item: record };
  } catch (err) {
    send('toast', { type: 'error', message: err.message || '更换失败' });
    send('wallpaper:status', { target, phase: 'error', message: err.message });
    return { ok: false, error: err.message };
  } finally {
    busy[target] = false;
  }
}

/* --------------------------------- 定时任务 -------------------------------- */

const MINUTE = 60 * 1000;

function applySchedule() {
  Object.values(timers).forEach((t) => t && clearInterval(t));
  timers.desktop = null;
  timers.lock = null;

  const config = getConfig();

  if (config.autoDesktop.enabled) {
    const interval = Math.max(5, config.autoDesktop.interval) * MINUTE;
    timers.desktop = setInterval(() => rotate('desktop', { silent: true }), interval);
    // 启动时若已超过周期，则补一次
    const elapsed = Date.now() - (config.lastChangeAt.desktop || 0);
    if (elapsed >= interval) {
      setTimeout(() => rotate('desktop', { silent: true }), 8000);
    }
  }

  if (config.autoLock.enabled) {
    const interval = Math.max(5, config.autoLock.interval) * MINUTE;
    timers.lock = setInterval(() => rotate('lock', { silent: true }), interval);
    const elapsed = Date.now() - (config.lastChangeAt.lock || 0);
    if (elapsed >= interval) {
      setTimeout(() => rotate('lock', { silent: true }), 12000);
    }
  }
}

/* --------------------------------- 每日一言 -------------------------------- */

const FALLBACK_QUOTES = [
  { text: '绿蚁新醅酒，红泥小火炉。', from: '白居易 · 问刘十九' },
  { text: '人生如逆旅，我亦是行人。', from: '苏轼 · 临江仙' },
  { text: '且将新火试新茶，诗酒趁年华。', from: '苏轼 · 望江南' },
  { text: '此心安处是吾乡。', from: '苏轼 · 定风波' },
  { text: '山中何事？松花酿酒，春水煎茶。', from: '张可久 · 人月圆' },
  { text: '万物皆有裂痕，那是光照进来的地方。', from: 'Leonard Cohen' },
  { text: '把日子过成诗，需要一点耐心和很多光。', from: '拾影' },
  { text: '愿你的每个清晨，都被温柔以待。', from: '拾影' },
];

let quoteCache = { date: '', data: null };

async function getQuote(force = false) {
  const today = new Date().toDateString();
  if (!force && quoteCache.date === today && quoteCache.data) return quoteCache.data;

  const categories = ['d', 'i', 'k']; // 文学 / 诗词 / 哲学
  const category = categories[Math.floor(Math.random() * categories.length)];
  try {
    const res = await fetch(`https://v1.hitokoto.cn/?c=${category}&encode=json`, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': UA },
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const data = {
      text: json.hitokoto,
      from: [json.from_who, json.from].filter(Boolean).join(' · ') || '一言',
    };
    quoteCache = { date: today, data };
    return data;
  } catch {
    const fallback = FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)];
    quoteCache = { date: today, data: fallback };
    return fallback;
  }
}

/* --------------------------------- 窗口创建 -------------------------------- */

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');
  win = new BrowserWindow({
    width: 1280,
    height: 812,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    frame: false,
    backgroundColor: '#0a0c0b',
    titleBarStyle: 'hidden',
    icon: fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  const startHidden = process.argv.includes('--hidden');
  win.once('ready-to-show', () => {
    if (!startHidden) win.show();
    if (isDev) win.webContents.openDevTools({ mode: 'detach' });
  });

  // 开发用：--shot / --shot-grid / --shot-ctx 截图后退出，便于快速检查界面
  const shotFlag = process.argv.find((a) => a.startsWith('--shot'));
  if (shotFlag) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (shotFlag === '--shot-grid') {
            await win.webContents.executeJavaScript("openSheet('browse')");
            await new Promise((r) => setTimeout(r, 5000));
            win.show();
            win.focus();
          } else if (shotFlag === '--shot-settings') {
            await win.webContents.executeJavaScript("openSheet('settings')");
            await new Promise((r) => setTimeout(r, 1200));
          } else if (shotFlag === '--shot-ctx') {
            await win.webContents.executeJavaScript('openContextMenu(700, 220)');
            await new Promise((r) => setTimeout(r, 900));
          } else if (shotFlag === '--shot-apply') {
            await win.webContents.executeJavaScript("applyTo('desktop')");
            await new Promise((r) => setTimeout(r, 6000));
          } else if (shotFlag === '--shot-menu') {
            const r = await win.webContents.executeJavaScript(`(async () => {
              const chip = document.querySelector('[data-row="source"] .chip');
              chip.click();
              await new Promise((r) => setTimeout(r, 300));
              const menu = document.querySelector('#dropdown');
              const opened = menu.classList.contains('is-open');
              const scrollable = menu.scrollHeight > menu.clientHeight;
              menu.scrollTop = 120;
              await new Promise((r) => setTimeout(r, 350));
              const afterScroll = { open: menu.classList.contains('is-open'), top: Math.round(menu.scrollTop) };
              menu.scrollTop = 0;
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
              await new Promise((r) => setTimeout(r, 450));
              const afterKey = { open: menu.classList.contains('is-open'), top: Math.round(menu.scrollTop) };
              return JSON.stringify({ opened, scrollable, afterScroll, afterKey });
            })()`);
            console.log('[shot] menu =', r);
            await new Promise((r2) => setTimeout(r2, 700));
          } else if (shotFlag === '--shot-rotate') {
            const r = await win.webContents.executeJavaScript(`(async () => {
              const before = { id: currentItem()?.id, source: currentItem()?.source, cfgSource: state.config.source };
              await triggerRotate('desktop');
              return JSON.stringify({ before, after: { id: currentItem()?.id, source: currentItem()?.source }, badge: document.querySelector('#heroBadge').textContent });
            })()`);
            console.log('[shot] rotate =', r);
            await new Promise((r2) => setTimeout(r2, 9000));
          } else if (shotFlag === '--shot-probe') {
            const idx = process.argv.findIndex((a) => a.startsWith('--source='));
            const probeId = idx >= 0 ? process.argv[idx].split('=')[1] : 'wallhaven';
            const r = await win.webContents.executeJavaScript(`(async () => {
              const res = await api.fetchImages('${probeId}', 1, true);
              return JSON.stringify({ ok: res.ok, error: res.error || null, count: res.items ? res.items.length : 0, first: res.items && res.items[0] ? res.items[0].thumb.slice(0, 70) : null });
            })()`);
            safeLog('[shot] probe =', r);
            try {
              fs.writeFileSync('D:/Data/2026-12-06-00-18-34/probe-result.txt', String(r), 'utf8');
            } catch {}
            await new Promise((r2) => setTimeout(r2, 500));
          } else if (shotFlag.startsWith('--shot-quote')) {
            // 用一条超长一言验证换行 / 展开效果
            const expand = shotFlag === '--shot-quote-open';
            await win.webContents.executeJavaScript(`
              els.quoteText.textContent = '我爱你，你是我呼吸的城堡，如此轻柔，我们要天长地久，直到海水干涸、星辰陨落，直到所有语言都失去意义，直到最后一盏灯在风里熄灭，我们仍然并肩站在这里，看潮水漫过脚踝，看时间在掌心慢慢变旧。';
              els.quoteFrom.textContent = '— 理查德·布劳提恩 · 布劳提根诗选';
              updateQuoteToggle();
              ${expand ? "document.querySelector('#quoteWrap').classList.add('is-expanded')" : ''}
            `);
            await new Promise((r) => setTimeout(r, 900));
          }
          await win.webContents.capturePage(); // 先丢弃一帧，确保拿到最新合成结果
          await new Promise((r) => setTimeout(r, 400));
          const image = await win.webContents.capturePage();
          const out = path.join(process.cwd(), `${shotFlag.replace('--', '')}.png`);
          fs.writeFileSync(out, image.toPNG());
          safeLog(`[shot] saved ${out}`);
        } catch (err) {
          safeLog(`[shot] failed ${err?.stack || err}`);
        }
        app.quit();
      }, 9000);
    });
  }
  win.on('closed', () => {
    win = null;
  });
  win.on('maximize', () => send('window:state', { maximized: true }));
  win.on('unmaximize', () => send('window:state', { maximized: false }));
}

/* --------------------------------- IPC 注册 -------------------------------- */

function registerIPC() {
  ipcMain.handle('app:init', async () => {
    const config = getConfig();
    return {
      config,
      sources: SOURCES,
      platform: process.platform,
      version: app.getVersion(),
      configPath: configPath(),
      cacheDir: cacheDir(),
      lockHelper: await hasLockHelper(),
      windowState: { maximized: win?.isMaximized() ?? false },
    };
  });

  ipcMain.handle('source:images', async (_e, { source, page, force }) => {
    try {
      const items = await getPool(source, { page, force });
      return { ok: true, items };
    } catch (err) {
      return { ok: false, error: err.message, code: err.code };
    }
  });

  ipcMain.handle('wallpaper:set', async (_e, { target, item }) => {
    if (busy[target]) return { ok: false, error: '正在更换中，请稍候' };
    busy[target] = true;
    try {
      const record = await applyWallpaper(target, item);
      send('toast', {
        type: 'success',
        message: `${target === 'desktop' ? '已设为桌面背景' : '已设为锁屏界面'}：${record.title}`,
      });
      return { ok: true, item: record };
    } catch (err) {
      send('toast', { type: 'error', message: err.message });
      return { ok: false, error: err.message };
    } finally {
      busy[target] = false;
    }
  });

  ipcMain.handle('wallpaper:rotate', (_e, { target, excludeId }) =>
    rotate(target, { excludeId })
  );

  ipcMain.handle('config:update', (_e, patch) => {
    const config = update(patch);
    if (patch.autoDesktop || patch.autoLock) applySchedule();
    if (patch.launchAtLogin !== undefined) {
      app.setLoginItemSettings({ openAtLogin: !!patch.launchAtLogin, args: ['--hidden'] });
    }
    if (patch.source) pool.items = [];
    send('config:changed', config);
    return config;
  });

  ipcMain.handle('favorite:toggle', (_e, item) => {
    const config = getConfig();
    const exists = config.favorites.some((f) => f.id === item.id);
    const favorites = exists
      ? config.favorites.filter((f) => f.id !== item.id)
      : [item, ...config.favorites].slice(0, 300);
    update({ favorites });
    return { added: !exists, favorites };
  });

  ipcMain.handle('dislike:add', (_e, id) => {
    const config = getConfig();
    if (!config.disliked.includes(id)) {
      update({ disliked: [id, ...config.disliked].slice(0, 500) });
      pool.items = pool.items.filter((i) => i.id !== id);
    }
    return true;
  });

  ipcMain.handle('quote:get', (_e, force) => getQuote(force));

  ipcMain.handle('dialog:pickFolder', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: '选择本地图库文件夹',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('open:external', (_e, url) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
  });

  ipcMain.handle('cache:clear', async () => {
    const dir = cacheDir();
    const files = fs.readdirSync(dir);
    for (const name of files) {
      try {
        fs.unlinkSync(path.join(dir, name));
      } catch {
        /* 忽略 */
      }
    }
    return true;
  });

  ipcMain.handle('window:minimize', () => win?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!win) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });
  ipcMain.handle('window:close', () => win?.close());
}

/* --------------------------------- 系统托盘 -------------------------------- */

function createTray() {
  if (tray) return;
  const iconFile = ['icon-256.png', 'icon.png']
    .map((n) => path.join(__dirname, '..', 'assets', n))
    .find((p) => fs.existsSync(p));
  if (!iconFile) return;

  const image = nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 });
  tray = new Tray(image);
  tray.setToolTip('拾影壁纸');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: '显示主界面',
        click: () => {
          if (!win) return createWindow();
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        },
      },
      { type: 'separator' },
      { label: '立即更换桌面', click: () => rotate('desktop') },
      { label: '立即更换锁屏', click: () => rotate('lock') },
      { type: 'separator' },
      { label: '退出拾影壁纸', click: () => app.quit() },
    ])
  );
  tray.on('click', () => {
    if (!win) return createWindow();
    if (win.isVisible()) win.hide();
    else {
      win.show();
      win.focus();
    }
  });
}

/* --------------------------------- 生命周期 -------------------------------- */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // 网络代理：海外图源（Wallhaven 等）需要，修改配置后重启应用生效
  try {
    const earlyConfig = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    if (earlyConfig.proxy) {
      app.commandLine.appendSwitch('proxy-server', String(earlyConfig.proxy));
    }
  } catch {
    /* 尚无配置文件 */
  }

  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.shiying.wallpaper');
    Menu.setApplicationMenu(null); // 无边框窗口，去掉默认菜单（同时释放 Ctrl+R 等快捷键）

    // 所有图源请求改走 Chromium 网络栈（跟随系统代理与应用内代理设置）
    // 必应检索走专用会话：默认会话积累的必应 cookie 会触发反爬标记（持续空响应）
    let bingSearchSession = null;
    setHttpFetch(async (url, options = {}) => {
      if (/bing\.com\/images\/async/i.test(url)) {
        try {
          if (!bingSearchSession) {
            bingSearchSession = session.fromPartition('bing-search');
          }
          const cookies = await bingSearchSession.cookies.get({
            url: 'https://www.bing.com',
          });
          for (const c of cookies) {
            await bingSearchSession.cookies
              .remove({ url: 'https://www.bing.com', name: c.name })
              .catch(() => {});
          }
          options.session = bingSearchSession;
        } catch {
          /* cookie 清理失败不影响请求 */
        }
      }
      return net.fetch(url, options);
    });

    // 应用已保存的代理设置（无需重启即可生效）
    if (getConfig().proxy) await applyProxy(getConfig().proxy);

    protocol.handle('media', (request) => {
      try {
        const url = new URL(request.url);
        const file = url.searchParams.get('p');
        if (!file) return new Response('Not found', { status: 404 });
        return net.fetch(pathToFileURL(file).toString());
      } catch {
        return new Response('Bad request', { status: 400 });
      }
    });

    // 远程图片代理：解决 http 混合内容、防盗链 Referer 与 CSP 限制
    protocol.handle('img', (request) => {
      try {
        const url = new URL(request.url);
        const target = url.searchParams.get('u');
        if (!target || !/^https?:/i.test(target)) {
          return new Response('Bad request', { status: 400 });
        }
        return net.fetch(target, {
          headers: { 'User-Agent': UA, Referer: new URL(target).origin + '/' },
        });
      } catch {
        return new Response('Bad request', { status: 400 });
      }
    });

    ipcMain.handle('proxy:apply', (_e, { proxy }) => applyProxy(proxy));

  ipcMain.handle('proxy:detect', async () => {
    const result = await detectProxy();
    if (result.ok) {
      config.update({ proxy: result.proxy });
      await applyProxy(result.proxy);
    }
    return result;
  });

  registerIPC();
    createWindow();
    createTray();
    applySchedule();

    // 开发用自检：验证图源、下载、一言链路
    if (process.argv.includes('--selftest')) {
      setTimeout(async () => {
        try {
          const bingItems = await getPool('bing', { force: true });
          console.log('[selftest] Bing 每日条目:', bingItems.length);
          const file = await download(bingItems[0]);
          console.log('[selftest] 下载成功:', path.basename(file), fs.statSync(file).size, 'bytes');
          const quote = await getQuote(true);
          console.log('[selftest] 一言:', quote.text, '—', quote.from);
          const smItems = await getPool('suman', { force: true });
          console.log('[selftest] 精选图库条目:', smItems.length);
          const picItems = await getPool('picsum', { force: true });
          console.log('[selftest] Picsum 条目:', picItems.length);
        } catch (err) {
          console.log('[selftest] 失败:', err.message);
        }
        app.quit();
      }, 2500);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
