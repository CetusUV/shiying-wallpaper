'use strict';

/**
 * 图源模块
 * 所有图源统一输出如下结构：
 * { id, source, title, author, thumb, full, width, height }
 */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const fs = require('fs');
const path = require('path');
const { rotateDaily, todayKey } = require('./daily-rotate');

/**
 * HTTP 请求入口：默认 Node fetch，应用内由 main 注入 net.fetch，
 * 这样所有图源请求都会走 Chromium 会话（跟随系统代理与应用内代理设置）
 */
let httpFetch = (url, options) => fetch(url, options);
function setHttpFetch(fn) {
  httpFetch = fn;
}

/** 必应的 14 个市场：不同市场的每日壁纸不同，轮换可扩大图池 */
const BING_MARKETS = [
  'zh-CN', 'en-US', 'ja-JP', 'de-DE', 'fr-FR', 'en-GB', 'en-IN',
  'pt-BR', 'es-ES', 'it-IT', 'ru-RU', 'ko-KR', 'en-AU', 'zh-TW',
];

const SOURCES = [
  {
    id: 'bing',
    name: 'Bing 每日',
    desc: '必应官方每日一图 · 近两周约 15 张',
    badge: '推荐',
    pages: 1,
  },
  {
    id: 'bingbest',
    name: 'Bing 精选',
    desc: '必应历史壁纸库 · 随机抽取',
    badge: '推荐',
    pages: 1,
  },
  {
    id: 'binghistory',
    name: 'Bing 历史库',
    desc: '内置 97 张往期壁纸 · 每日轮换',
    badge: '4K',
    pages: 4,
  },
  {
    id: 'suman',
    name: '精选图库',
    desc: 'GitHub 开源精选 · 337 张 4K 壁纸',
    badge: '4K',
    pages: 8,
  },
  {
    id: 'spotlight',
    name: 'Windows 聚焦',
    desc: '系统每日推送的锁屏美图',
    badge: '本地',
    pages: 1,
  },
  {
    id: 'epic',
    name: 'NASA 地球',
    desc: 'DSCOVR 卫星拍摄的地球',
    badge: '海外',
    pages: 1,
  },
  {
    id: 'nasa',
    name: 'NASA APOD',
    desc: '天文每日一图 · 宇宙',
    badge: '海外',
    pages: 1,
  },
  {
    id: 'simple',
    name: 'Simple Desktops',
    desc: '极简风格壁纸',
    badge: '极简',
    pages: 1,
  },
  {
    id: 'picsum',
    name: 'Picsum',
    desc: 'Lorem Picsum 摄影集',
    badge: '',
    pages: 8,
  },
  {
    id: 'wallhaven',
    name: 'Wallhaven',
    desc: '高分壁纸社区 · 需代理/科学上网',
    badge: '需代理',
    pages: 6,
  },
  {
    id: 'unsplash',
    name: 'Unsplash',
    desc: 'Unsplash 精选 · Cuto 同款图源',
    badge: '需 Key',
    pages: 10,
  },
  {
    id: 'local',
    name: '本地图库',
    desc: '扫描你指定的文件夹',
    badge: '本地',
    pages: 1,
  },
];

const META = Object.fromEntries(SOURCES.map((s) => [s.id, s]));

/** 网络请求：5xx / 网络错误自动重试一次，规避图源偶发抖动 */
async function requestWithRetry(url, options, tries = 2) {
  let lastError;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await httpFetch(url, options);
      if (res.status >= 500 && attempt < tries - 1) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < tries - 1) await new Promise((r) => setTimeout(r, 900));
      else throw err;
    }
  }
  throw lastError;
}

async function requestJSON(url, headers = {}, timeout = 15000) {
  let res;
  try {
    res = await requestWithRetry(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(timeout),
    });
  } catch (err) {
    const e = new Error(
      err.name === 'TimeoutError'
        ? '请求超时，请检查网络后重试'
        : '网络请求失败，该图源可能被当前网络环境限制'
    );
    e.code = 'NETWORK';
    throw e;
  }
  if (!res.ok) throw new Error(`请求失败 (HTTP ${res.status})`);
  return res.json();
}

/* ---------------------------------- 图源实现 --------------------------------- */

async function wallhaven(page = 1) {
  const url =
    'https://wallhaven.cc/api/v1/search?sorting=toplist&topRange=1M' +
    `&purity=100&categories=111&atleast=1920x1080&ratios=16x9&page=${page}`;
  const json = await requestJSON(url);
  return (json.data || []).map((item) => ({
    id: `wallhaven-${item.id}`,
    source: 'wallhaven',
    title: (item.id || '').toUpperCase(),
    author: item.uploader?.username || 'Wallhaven',
    thumb: item.thumbs?.large || item.thumbs?.original,
    full: item.path,
    width: Number(item.dimension_x) || 1920,
    height: Number(item.dimension_y) || 1080,
  }));
}

/** NASA EPIC：DSCOVR 卫星拍摄的地球全貌 */
async function epic() {
  const json = await requestJSON('https://epic.gsfc.nasa.gov/api/natural');
  if (!Array.isArray(json) || !json.length) throw new Error('NASA 地球暂时没有新图');
  return json.slice(0, 30).map((item) => {
    const dt = String(item.date || '').slice(0, 10).replace(/-/g, '/');
    const base = `https://epic.gsfc.nasa.gov/archive/natural/${dt}/png/${item.image}.png`;
    return {
      id: `epic-${item.identifier || item.image}`,
      source: 'epic',
      title: 'DSCOVR 镜头下的地球',
      author: 'NASA EPIC',
      thumb: base.replace('/png/', '/thumbs/').replace('.png', '.jpg'),
      full: base,
      width: 2048,
      height: 2048,
    };
  });
}

/**
 * Bing 每日：官方归档开放两段（idx=0 近 8 天、idx=8 第 9-16 天），合计约 15 张。
 * 实测 14 个市场返回完全相同的壁纸（全球统一推送），所以市场轮换毫无意义；
 * 真正丢图的原因是只取了 idx=0 一段——第 9-16 天那 8 张里有 7 张是新的，
 * 之前 pages=1 + 单段导致图库永远只有 8 张，「换一批」只是把这 8 张换个顺序。
 * 这里一次拉两段并按 OHR 视觉名去重，图库可直接拿到约 15 张。
 */
async function bing(page = 1) {
  const market = BING_MARKETS[0];
  const results = await Promise.allSettled(
    [0, 8].map((idx) =>
      requestJSON(
        `https://www.bing.com/HPImageArchive.aspx?format=js&idx=${idx}&n=8&mkt=${market}`
      )
    )
  );
  const seen = new Set();
  const items = [];
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const item of result.value.images || []) {
      const base = `https://www.bing.com${item.urlbase}`;
      const full = `${base}_UHD.jpg`;
      const key = bingVisualKey(full);
      if (seen.has(key)) continue;
      seen.add(key);
      const title = (item.title || item.copyright || 'Bing 每日一图').split('，')[0];
      items.push({
        id: `bing-${market}-${item.startdate || seen.size}`,
        source: 'bing',
        title,
        author: '',
        thumb: `${base}_1920x1080.jpg`,
        full,
        width: 3840,
        height: 2160,
      });
    }
  }
  if (!items.length) throw new Error('Bing 每日壁纸暂时不可用，请稍后重试');
  return items;
}

/**
 * Bing 历史库：内置从 niumoo/bing-wallpaper 归档提取的 97 张往期壁纸 ID。
 * 图片走 cn.bing.com/th?id= 直链（国内可达，实测 3840×2160），不依赖 GitHub 运行时可用。
 * 分页每页 25 张，配 daily-rotate 做到每天轮换。
 */
function bingHistory(page = 1) {
  let history;
  try {
    history = require('./data/bing-history.json');
  } catch {
    return [];
  }
  const perPage = 25;
  const start = ((page - 1) * perPage) % history.length;
  const slice = [];
  for (let i = 0; i < perPage && i < history.length; i++) {
    const x = history[(start + i) % history.length];
    const full = `https://cn.bing.com/th?id=OHR.${x.v}_${x.m}_UHD.jpg&w=3840&h=2160`;
    slice.push({
      id: `bhing-${x.v}-${x.d}`,
      source: 'binghistory',
      title: x.v.replace(/([a-z])([A-Z])/g, '$1 $2'),
      author: '',
      thumb: `https://cn.bing.com/th?id=OHR.${x.v}_${x.m}_UHD.jpg&w=800&h=450`,
      full,
      width: 3840,
      height: 2160,
    });
  }
  return slice;
}

/**
 * 精选图库：SumanCH8514/Wallpaper-Collection-Project（GitHub 开源，MIT）
 * 337 张人工精选高清壁纸，免 Key；官方站提供分页 API，图片走 /api/images 直链（真 4K）。
 * 原 raw.githubusercontent 直链在国内不可达，统一改用官方 CDN。
 */
async function suman(page = 1) {
  const pageSize = 48;
  const json = await requestJSON(
    `https://wallpapers.sumanonline.com/api/wallpapers?limit=${pageSize}&page=${page}`
  );
  const list = Array.isArray(json?.data) ? json.data : [];
  if (!list.length) throw new Error('精选图库暂时没有返回图片');
  return list.map((x, i) => {
    const file = String(x.filename || '');
    const base = 'https://wallpapers.sumanonline.com/api/images/';
    return {
      id: `suman-${x.id || file || i}`,
      source: 'suman',
      title: x.title || file.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '),
      author: x.author || '',
      thumb: `${base}${file}`,
      full: `${base}${file}`,
      width: 3840,
      height: 2160,
    };
  });
}

async function picsum(page = 1) {  const json = await requestJSON(
    `https://picsum.photos/v2/list?page=${page}&limit=24`
  );
  return (Array.isArray(json) ? json : []).map((item) => ({
    id: `picsum-${item.id}`,
    source: 'picsum',
    title: item.author || `Picsum #${item.id}`,
    author: item.author || 'Picsum',
    thumb: `https://picsum.photos/id/${item.id}/640/400`,
    full: `https://picsum.photos/id/${item.id}/2560/1440`,
    width: 2560,
    height: 1440,
  }));
}

async function nasa(config, cacheDir) {
  const key = config?.sources?.nasaKey?.trim() || 'DEMO_KEY';
  const cacheFile = cacheDir ? path.join(cacheDir, 'nasa-apod-cache.json') : null;

  /** 缓存累积：新图与旧图按 id 合并，图池随成功次数增长（上限 60） */
  const writeCache = (fresh) => {
    if (!cacheFile || !fresh.length) return;
    try {
      let merged = [...fresh];
      try {
        const prev = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (Array.isArray(prev)) {
          const ids = new Set(merged.map((i) => i.id));
          merged = [...merged, ...prev.filter((i) => !ids.has(i.id))];
        }
      } catch {
        /* 没有旧缓存 */
      }
      fs.writeFileSync(cacheFile, JSON.stringify(merged.slice(0, 60)), 'utf8');
    } catch {
      /* 忽略 */
    }
  };

  /* 第一层：官方 API（个人 Key 或公共 DEMO_KEY，后者按 IP 限流） */
  try {
    const json = await requestJSON(
      `https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(key)}&count=30&thumbs=true`,
      {},
      25000
    );
    const items = (Array.isArray(json) ? json : [])
      .filter((item) => item.media_type === 'image')
      .map((item) => ({
        id: `nasa-${item.date}`,
        source: 'nasa',
        title: item.title,
        author: 'NASA APOD',
        thumb: item.thumbnail_url || item.url,
        full: item.hdurl || item.url,
        width: 2400,
        height: 1350,
      }));
    // 缓存是累积的：每次成功拉取都并入，图池随使用时间增长
    writeCache(items);
    return items;
  } catch {
    /* 额度用完或网络失败，走下面的兜底 */
  }

  /* 第二层：NASA 影像库（images-api.nasa.gov，无需 Key） */
  try {
    const queries = [
      'nebula', 'galaxy', 'orion nebula', 'milky way', 'deep space',
      'eagle nebula', 'aurora', 'earth from space', 'supernova',
    ];
    const q = queries[Math.floor(Math.random() * queries.length)];
    const json = await requestJSON(
      `https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=40`,
      {},
      20000
    );
    const seen = new Set();
    const items = (json.collection?.items || [])
      .map((entry) => {
        const data = entry.data?.[0];
        const thumbLink = entry.links?.[0]?.href;
        if (!data?.nasa_id || !thumbLink) return null;
        const thumb = thumbLink.startsWith('http') ? thumbLink : `https:${thumbLink}`;
        // 原图：把 ~thumb/~medium 替换为 ~orig，并统一 https
        const full = thumb
          .replace(/~(thumb|medium|small|large)\.jpg/, '~orig.jpg')
          .replace(/^http:/, 'https:');
        return {
          id: `nasa-${data.nasa_id}`,
          source: 'nasa',
          title: (data.title || 'NASA 影像').trim(),
          author: 'NASA 影像库',
          thumb,
          full,
          width: 2400,
          height: 1350,
        };
      })
      .filter(Boolean)
      // 影像库会把同一张图以不同编号收录多次，按标题去重
      .filter((item) => {
        const key = `${item.title.toLowerCase()}|${item.thumb.split('/image/')[1]?.split('~')[0]}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    if (items.length) {
      // 并入累积缓存，与 APOD 图共同构成图池
      writeCache(items);
      return items;
    }
  } catch {
    /* 影像库失败则继续走缓存兜底 */
  }

  /* 第四层：上次成功的磁盘缓存 */
  if (cacheFile) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (Array.isArray(cached) && cached.length) return cached;
    } catch {
      /* 没有缓存则继续 */
    }
  }

  /* 第五层：抓取 APOD 官网页面上的今日图片，保证图源始终有货 */
  try {
    const html = await requestText('https://apod.nasa.gov/apod/astropix.html', {}, 15000);
    const ogImage = [
      ...html.matchAll(/property="og:image"[^>]*content="([^"]+)"/gi),
    ].map((m) => m[1])[0];
    if (ogImage) {
      const full = ogImage.replace(/([?&])w=\d+/, '$1w=1920');
      const items = [
        {
          id: `nasa-today-${new Date().toISOString().slice(0, 10)}`,
          source: 'nasa',
          title: 'NASA · 每日天文图',
          author: 'NASA APOD',
          thumb: ogImage,
          full: full.startsWith('http') ? full : `https://${full}`,
          width: 1920,
          height: 1350,
        },
      ];
      writeCache(items);
      return items;
    }
  } catch {
    /* 继续抛错 */
  }

  const e = new Error(
    'NASA 图源暂时不可用：可在设置里填写自己的免费 API Key（api.nasa.gov 申请），稍后再试'
  );
  e.code = 'NASA_LIMIT';
  throw e;
}

/** 壁纸向的 Unsplash 检索词（参考 Cuto 的「适合做壁纸」审美：简洁、留白、适合垫图标） */
const UNSPLASH_QUERIES = [
  'minimalist wallpaper',
  'landscape nature',
  'abstract gradient',
  'architecture minimal',
  'aerial view',
];

async function unsplash(page = 1, config) {
  const key = config?.sources?.unsplashKey?.trim();
  if (!key) {
    const err = new Error('请先在设置中填写 Unsplash Access Key（api.unsplash.com 免费申请）');
    err.code = 'NEED_KEY';
    throw err;
  }
  // Cuto 同款用法：奇数页走热门精选流，偶数页按壁纸向关键词检索
  // （注：官方 curated 端点已不可用，实测 404）
  const endpoint =
    page % 2 === 1
      ? `https://api.unsplash.com/photos?per_page=24&orientation=landscape&order_by=popular&page=${Math.ceil(page / 2)}`
      : `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
          UNSPLASH_QUERIES[(page / 2 - 1) % UNSPLASH_QUERIES.length]
        )}&per_page=24&orientation=landscape&page=1`;
  let json;
  try {
    json = await requestJSON(endpoint, { Authorization: `Client-ID ${key}` });
  } catch (err) {
    if (/401/.test(err.message)) {
      throw new Error(
        'Unsplash Key 无效：请确认复制的是「Access Key」而不是「Secret key」，且应用已创建'
      );
    }
    throw err;
  }
  const list = Array.isArray(json) ? json : json.results || [];
  return list.map((item) => ({
    id: `unsplash-${item.id}`,
    source: 'unsplash',
    title: item.description || item.alt_description || 'Unsplash',
    author: item.user?.name || 'Unsplash',
    thumb: item.urls?.regular || item.urls?.small,
    // raw 源可自由控制输出尺寸：锁 2560 宽、85 质量
    full: item.urls?.raw
      ? `${item.urls.raw}&w=2560&q=85&fm=jpg&fit=max`
      : item.urls?.full || item.urls?.raw,
    width: item.width || 1920,
    height: item.height || 1080,
  }));
}

const IMAGE_EXT = /\.(jpe?g|png|webp|bmp|gif|avif)$/i;

async function local(config, toMediaUrl) {
  const dir = config?.sources?.localDir;
  if (!dir) {
    const err = new Error('请先在设置中选择本地图库文件夹');
    err.code = 'NEED_DIR';
    throw err;
  }
  const fs = require('fs');
  const path = require('path');
  const results = [];
  const walk = async (current, depth) => {
    if (depth > 3 || results.length >= 120) return;
    let entries = [];
    try {
      entries = await fs.promises.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= 120) break;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (IMAGE_EXT.test(entry.name)) {
        const url = toMediaUrl(full);
        results.push({
          id: `local-${Buffer.from(full).toString('base64url')}`,
          source: 'local',
          title: path.parse(entry.name).name,
          author: '本地图库',
          thumb: url,
          full: url,
          localPath: full,
          width: 1920,
          height: 1080,
        });
      }
    }
  };
  await walk(dir, 0);
  return results;
}

async function requestText(url, headers = {}, timeout = 15000) {
  let res;
  try {
    res = await requestWithRetry(url, {
      headers: { 'User-Agent': UA, ...headers },
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    const e = new Error('网络请求失败，请检查网络后重试');
    e.code = 'NETWORK';
    throw e;
  }
  if (!res.ok) throw new Error(`请求失败 (HTTP ${res.status})`);
  return res.text();
}

/** 部分接口返回的 JSON 含非法转义，做一次宽松解析 */
async function requestJSONLoose(url, headers = {}, timeout = 15000) {
  const text = await requestText(url, headers, timeout);
  try {
    return JSON.parse(text);
  } catch {
    return JSON.parse(text.replace(/\\(?!["\\/bfnrtu])/g, '\\\\'));
  }
}

/* ------------------------------ Bing 精选（历史库） ------------------------ */

/**
 * 通过社区接口随机抽取必应历史精选壁纸（十余年积累，国内可达）。
 * 每次调用返回一张，这里并发拉一批并按 URL 去重。
 */
/** 必应壁纸的视觉去重键：同一张图跨市场 URL 不同但 OHR 名称相同 */
function bingVisualKey(url) {
  const m = String(url).match(
    /OHR\.(.+?)_(?:[A-Z]{2}-[A-Z]{2}|[A-Z]{2,3})\d+_UHD/i
  );
  return (m ? `ohr:${m[1]}` : String(url)).toLowerCase();
}

/**
 * Bing 精选：必应全球各市场的历史壁纸库。
 * 官方归档每市场可取 15 天（idx=0 与 idx=8 两段），14 市场 × 15 天去重后 ≈ 40-60 张。
 */
async function bingbest(cacheDir) {
  const cacheFile = cacheDir ? path.join(cacheDir, 'bingbest-cache.json') : null;

  // 12 小时内直接用磁盘缓存，避免每次启动都等十余个请求
  if (cacheFile) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      const cachedDay = cached.day || '';
      if (
        Array.isArray(cached.items) &&
        cached.items.length &&
        cachedDay === todayKey() &&
        Date.now() - (cached.fetchedAt || 0) < 12 * 3600 * 1000
      ) {
        return cached.items;
      }
    } catch {
      /* 没有缓存则正常拉取 */
    }
  }

  const targets = [];
  for (const mkt of BING_MARKETS) {
    // 官方归档：idx=0 覆盖近 8 天，idx=8 覆盖第 9-15 天
    for (const idx of [0, 8]) {
      targets.push({
        url: `https://www.bing.com/HPImageArchive.aspx?format=js&idx=${idx}&n=8&mkt=${mkt}`,
      });
    }
    // 社区接口：包含官方归档之外的 ROW（全球其它地区）市场图
    for (let index = 0; index <= 7; index++) {
      targets.push({
        url: `https://bing.biturl.top/?resolution=UHD&format=json&index=${index}&mkt=${mkt}`,
      });
    }
  }

  const seen = new Set();
  const items = [];
  // 分批并发
  const CHUNK = 16;
  for (let i = 0; i < targets.length; i += CHUNK) {
    const chunk = targets.slice(i, i + CHUNK);
    const results = await Promise.allSettled(
      chunk.map((t) => requestJSON(t.url, {}, 10000))
    );
    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      const images = Array.isArray(result.value.images)
        ? result.value.images.map((image) => ({
            urlbase: image.urlbase,
            title: image.title,
            copyright: image.copyright,
          }))
        : result.value.url
          ? [
              {
                urlbase: null,
                full: result.value.url,
                title: result.value.copyright,
                copyright: result.value.copyright,
              },
            ]
          : [];
      for (const image of images) {
        const full = image.full || (image.urlbase ? `https://www.bing.com${image.urlbase}_UHD.jpg` : null);
        if (!full || !/^https?:\/\//.test(full)) continue;
        // 同一张壁纸在多个市场推送时 URL 不同，按 OHR 名称去重
        const key = bingVisualKey(full);
        if (seen.has(key)) continue;
        seen.add(key);
        const copyright = String(image.copyright || '');
        const title = String(image.title || copyright || 'Bing 精选').split('，')[0];
        items.push({
          id: `bingbest-${key.replace(/^ohr:/, '') || seen.size}`,
          source: 'bingbest',
          title,
          author: (copyright.match(/©\s*([^，(]+)/)?.[1] || '').trim(),
          thumb: full.includes('_UHD') ? full.replace('_UHD.jpg', '_1920x1080.jpg') : full,
          full,
          width: 3840,
          height: 2160,
        });
      }
    }
  }

  if (!items.length) {
    // 接口全部失败时回退到过期缓存，保证始终有图
    if (cacheFile) {
      try {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (Array.isArray(cached.items) && cached.items.length) return cached.items;
      } catch {
        /* 无缓存 */
      }
    }
    throw new Error('Bing 精选接口暂时不可用，请稍后再试');
  }
  if (cacheFile) {
    try {
      fs.writeFileSync(
        cacheFile,
        JSON.stringify({ fetchedAt: Date.now(), day: todayKey(), items }),
        'utf8'
      );
    } catch {
      /* 忽略 */
    }
  }
  // 打乱顺序，让图库每次浏览顺序都不同
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/* ---------------------------- Simple Desktops ----------------------------- */

async function simple() {
  const html = await requestText('http://simpledesktops.com/browse/', {}, 20000);
  const seen = new Set();
  const items = [];
  const re =
    /(https?:\/\/static\.simpledesktops\.com\/uploads\/desktops\/[^"'\s]+?\.(?:png|jpg))\.\d+x\d+_q\d+\.(?:png|jpg)/gi;
  for (const match of html.matchAll(re)) {
    const full = match[1];
    if (seen.has(full)) continue;
    seen.add(full);
    const name = full
      .split('/')
      .pop()
      .replace(/\.(png|jpg)$/i, '')
      .replace(/[_-]+/g, ' ');
    items.push({
      id: `simple-${Buffer.from(full).toString('base64url').slice(-26)}`,
      source: 'simple',
      title: name,
      author: 'Simple Desktops',
      thumb: full,
      full,
      width: 2560,
      height: 1600,
    });
  }
  return items;
}

/* ----------------------------- Windows 聚焦 ------------------------------- */

async function spotlight(options) {
  const os = require('os');
  const localAppData =
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const packagesDir = path.join(localAppData, 'Packages');
  const cache = options.cacheDir;
  fs.mkdirSync(cache, { recursive: true });

  // 依次扫描三个可能存有聚焦壁纸的位置
  const dirs = [
    // 经典：Content Delivery Manager（文件没有扩展名）
    {
      dir: path.join(
        packagesDir,
        'Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy',
        'LocalState',
        'Assets'
      ),
      minSize: 150000,
    },
    // Win11：IrisService（递归）
    {
      dir: path.join(
        packagesDir,
        'MicrosoftWindows.Client.CBS_cw5n1h2txyewy',
        'LocalCache',
        'Microsoft',
        'IrisService'
      ),
      minSize: 200000,
      recursive: true,
    },
  ];
  // Dynamic Theme 等第三方应用同步的聚焦图
  try {
    if (fs.existsSync(packagesDir)) {
      for (const name of fs.readdirSync(packagesDir)) {
        if (!/dynamictheme/i.test(name)) continue;
        dirs.push({
          dir: path.join(packagesDir, name, 'LocalState', 'WinSpotlight'),
          minSize: 300000,
        });
      }
    }
  } catch {
    /* 忽略 */
  }

  const items = [];
  const add = (file, id) => {
    if (items.some((it) => it.id === id)) return;
    const dest = path.join(cache, `${id}.jpg`);
    if (!fs.existsSync(dest)) {
      try {
        fs.copyFileSync(file, dest);
      } catch {
        return;
      }
    }
    const url = options.toMediaUrl(dest);
    items.push({
      id,
      source: 'spotlight',
      title: 'Windows 聚焦',
      author: '',
      thumb: url,
      full: url,
      localPath: dest,
      width: 0,
      height: 0,
    });
  };

  for (const { dir, minSize, recursive } of dirs) {
    if (!fs.existsSync(dir)) continue;
    const walk = (current) => {
      let names;
      try {
        names = fs.readdirSync(current);
      } catch {
        return;
      }
      for (const name of names) {
        const file = path.join(current, name);
        let stat;
        try {
          stat = fs.statSync(file);
        } catch {
          continue;
        }
        if (stat.isDirectory() && recursive) {
          walk(file);
          continue;
        }
        if (!stat.isFile() || stat.size < minSize) continue;
        // Assets 里的文件没有扩展名，其余目录要求是图片
        if (minSize !== 150000 && !/\.(jpe?g|png)$/i.test(name)) continue;
        const id = `spotlight-${name.replace(/[^\w.-]/g, '').slice(0, 56) || stat.size}`;
        add(file, id);
      }
    };
    walk(dir);
  }

  if (!items.length) {
    const err = new Error(
      '没有找到 Windows 聚焦图片：本机聚焦缓存为空或轮换未开启。请到「设置 → 个性化 → 锁屏界面」把背景设为「Windows 聚焦」，' +
        '并运行项目里的 scripts/fix-spotlight.ps1 打开轮换开关；聚焦图由微软联网推送，通常几分钟到几小时后才会出现'
    );
    err.code = 'NO_SPOTLIGHT';
    throw err;
  }
  return items.slice(0, 60);
}

/* ---------------------------------- 对外接口 --------------------------------- */

/**
 * @param {string} sourceId
 * @param {{page?:number, config?:object, toMediaUrl?:Function}} options
 */
async function fetchImages(sourceId, options = {}) {
  const page = options.page || 1;
  let items;
  switch (sourceId) {
    case 'wallhaven':
      items = await wallhaven(page);
      break;
    case 'bing':
      items = await bing(page);
      break;
    case 'bingbest':
      items = await bingbest(options.cacheDir);
      break;
    case 'binghistory':
      items = bingHistory(page);
      break;
    case 'suman':
      items = await suman(page);
      break;
    case 'spotlight':
      items = await spotlight(options);
      break;
    case 'epic':
      items = await epic();
      break;
    case 'simple':
      items = await simple();
      break;
    case 'picsum':
      items = await picsum(page);
      break;
    case 'nasa':
      items = await nasa(options.config, options.cacheDir);
      break;
    case 'unsplash':
      items = await unsplash(page, options.config);
      break;
    case 'local':
      items = await local(options.config, options.toMediaUrl || ((p) => p));
      break;
    default:
      throw new Error(`未知图源: ${sourceId}`);
  }

  // 所有图源统一做每日轮换：同一天顺序稳定，跨天必定变化。
  // 本地图库由用户自己管理，不参与打乱。
  if (sourceId !== 'local' && Array.isArray(items) && items.length > 1) {
    items = rotateDaily(items, sourceId, options.dateKey);
  }
  return items;
}

module.exports = { SOURCES, META, fetchImages, setHttpFetch };
