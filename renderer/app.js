'use strict';

/* ==========================================================================
   拾影壁纸 · 渲染进程
   ========================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* --------------------------------- 图标库 -------------------------------- */

const ICONS = {
  compass:
    '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2l-1.6 4.2-4.2 1.6 1.6-4.2z"/>',
  monitor:
    '<rect x="2.5" y="4.5" width="19" height="12.5" rx="2"/><path d="M9 20.5h6M12 17v3.5"/>',
  lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
  refresh:
    '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4.5V9h-4.5"/>',
  quote:
    '<path d="M9.2 7.5H6.6A1.6 1.6 0 0 0 5 9.1v2.8a1.6 1.6 0 0 0 1.6 1.6h1.3c0 2-1 3-2.4 3.5"/><path d="M18.4 7.5h-2.6A1.6 1.6 0 0 0 14.2 9.1v2.8a1.6 1.6 0 0 0 1.6 1.6H17c0 2-1 3-2.4 3.5"/>',
  heart:
    '<path d="M12 20s-7-4.4-7-9.3A4 4 0 0 1 12 7.6 4 4 0 0 1 19 10.7C19 15.6 12 20 12 20z"/>',
  bell: '<path d="M18 15.5V11a6 6 0 1 0-12 0v4.5L4.5 18h15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 8.2v.2"/>',
  folder:
    '<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.2l1.8 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2z"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  palette:
    '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1-.7-1.5-.7-2.3 0-.9.7-1.5 1.7-1.5h1.4A4.3 4.3 0 0 0 20.5 11c0-4.1-3.8-7.5-8.5-7.5z"/><circle cx="8.2" cy="10.2" r="1"/><circle cx="12" cy="7.8" r="1"/><circle cx="15.8" cy="10.2" r="1"/>',
  power: '<path d="M12 4v7"/><path d="M7.5 6.8a7 7 0 1 0 9 0"/>',
  key: '<circle cx="8.5" cy="12" r="3.5"/><path d="M12 12h8M17 12v3M20 12v2.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevronRight: '<path d="M9.5 6.5L15 12l-5.5 5.5"/>',
  chevronDown: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  download:
    '<path d="M12 4v11"/><path d="M7.5 11l4.5 4.5L16.5 11"/><path d="M5 19.5h14"/>',
  trash:
    '<path d="M4.5 7.5h15"/><path d="M9.2 7.5V5.5h5.6v2"/><path d="M6.8 7.5l.7 11a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l.7-11"/>',
  sparkle:
    '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z"/>',
  image:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 17l4.5-4 3.5 3 3-2.5 4.5 4"/>',
  star: '<path d="M12 4.5l2.3 5 5.4.6-4 3.7 1.1 5.3L12 16.4 7.2 19.1l1.1-5.3-4-3.7 5.4-.6z"/>',
  sliders:
    '<path d="M5 8h9M17 8h2M5 16h3M11 16h8"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  external:
    '<path d="M14 5h5v5"/><path d="M19 5l-7 7"/><path d="M18 14v4a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 18V7.5A1.5 1.5 0 0 1 6.5 6h4"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6.5 6.5l11 11"/>',
  layers: '<path d="M12 4l8 4.5-8 4.5-8-4.5z"/><path d="M4 12.5L12 17l8-4.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.2 4.2"/>',
  theme:
    '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
};

const icon = (name, cls = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24">${ICONS[name] || ''}</svg>`;

/* --------------------------------- 状态 ---------------------------------- */

const state = {
  config: null,
  sources: [],
  items: [],
  index: 0,
  page: 1,
  loading: false,
  hasMore: true,
  view: 'browse',
  platform: 'win32',
  version: '1.0.0',
  heroToken: 0,
  fallbackFrom: null,
  lockHelper: false,
};

/** 应用主题：跟随系统 / 深色 / 浅色 */
function applyTheme() {
  const pref = state.config?.theme || 'system';
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = pref === 'dark' || (pref === 'system' && systemDark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

window
  .matchMedia('(prefers-color-scheme: dark)')
  .addEventListener('change', applyTheme);

const els = {
  rows: $('#rows'),
  hero: $('#hero'),
  bgBlur: $('#bgBlur'),
  skeleton: $('#heroSkeleton'),
  pillTitle: $('#pillTitle'),
  pillMeta: $('#pillMeta'),
  badge: $('#heroBadge'),
  quoteText: $('#quoteText'),
  quoteFrom: $('#quoteFrom'),
  quoteWrap: $('#quoteWrap'),
  quoteBody: $('#quoteBody'),
  quoteToggle: $('#quoteToggle'),
  sheet: $('#sheet'),
  sheetTitle: $('#sheetTitle'),
  sheetSub: $('#sheetSub'),
  sheetChips: $('#sheetChips'),
  sheetBody: $('#sheetBody'),
  sheetMore: $('#sheetMore'),
  btnMore: $('#btnMore'),
  btnShuffle: $('#btnShuffle'),
  ctx: $('#ctxMenu'),
  dropdown: $('#dropdown'),
  toasts: $('#toasts'),
  dock: $('#dock'),
};

const INTERVALS = [15, 30, 60, 120, 240, 360, 720, 1440];
const STYLES = [
  { id: 'fill', name: '填充' },
  { id: 'fit', name: '适应' },
  { id: 'stretch', name: '拉伸' },
  { id: 'center', name: '居中' },
  { id: 'tile', name: '平铺' },
  { id: 'span', name: '跨区' },
];

/** 支持自定义关键词的图源 */
/* -------------------------------- 小工具 --------------------------------- */

const sourceName = (id) => state.sources.find((s) => s.id === id)?.name || id;

function intervalText(minutes) {
  if (minutes >= 1440) return '每天';
  if (minutes === 60) return '每小时';
  if (minutes > 60) return `每${Math.round(minutes / 60)}小时`;
  return `每${minutes}分钟`;
}

function toast(message, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.innerHTML = `<span class="toast__dot"></span><span></span>`;
  el.lastElementChild.textContent = message;
  els.toasts.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 320);
  }, 2600);
}

function isFavorite(id) {
  return !!state.config?.favorites?.some((f) => f.id === id);
}

function clampMenu(x, y, el) {
  const rect = el.getBoundingClientRect();
  const pad = 10;
  let left = x;
  let top = y;
  if (left + rect.width + pad > window.innerWidth) left = window.innerWidth - rect.width - pad;
  if (top + rect.height + pad > window.innerHeight) top = window.innerHeight - rect.height - pad;
  return { left: Math.max(pad, left), top: Math.max(pad, top) };
}

function closeFloating() {
  els.ctx.classList.remove('is-open');
  els.dropdown.classList.remove('is-open');
  $$('.menu').forEach((m) => {
    if (m !== els.dropdown) m.classList.remove('is-open');
  });
}

/* -------------------------------- 通用菜单 -------------------------------- */

function openMenu(anchor, items, current, onSelect) {
  const menu = els.dropdown;
  menu.innerHTML = items
    .map((item) => {
      if (item.type === 'label') return `<div class="menu__label">${item.label}</div>`;
      const checked = item.value !== undefined && item.value === current;
      return `<div class="menu__item" data-value="${item.value ?? ''}" data-checked="${checked}">
        <span class="check">${icon('check')}</span>
        <span>${item.label}</span>
      </div>`;
    })
    .join('');

  menu.classList.add('is-open');
  const rect = anchor.getBoundingClientRect();
  const pos = clampMenu(rect.left, rect.bottom + 6, menu);
  menu.style.left = `${pos.left}px`;
  menu.style.top = `${pos.top}px`;

  $$('.menu__item', menu).forEach((node) => {
    node.addEventListener('click', () => {
      const value = node.dataset.value;
      closeFloating();
      onSelect(value);
    });
  });
}

/* -------------------------------- 设置行 --------------------------------- */

function chipEl(label, onClick, opts = {}) {
  const el = document.createElement('button');
  el.className = `chip${opts.accent ? ' chip--accent' : ''}`;
  el.innerHTML = `${opts.iconName ? icon(opts.iconName) : ''}<span>${label}</span>${
    opts.arrow ? icon('chevronDown') : ''
  }`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(el);
  });
  return el;
}

function switchEl(on, onChange) {
  const el = document.createElement('button');
  el.className = 'switch';
  el.dataset.on = String(!!on);
  el.setAttribute('role', 'switch');
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = el.dataset.on !== 'true';
    el.dataset.on = String(next);
    onChange(next);
  });
  return el;
}

function makeRow({ iconName, title, sub, tail = [], onClick, id }) {
  const row = document.createElement('div');
  row.className = 'row';
  if (id) row.dataset.row = id;
  row.innerHTML = `
    <div class="row__icon">${icon(iconName)}</div>
    <div class="row__body">
      <div class="row__title"></div>
      <div class="row__sub"></div>
    </div>
    <div class="row__tail"></div>`;
  $('.row__title', row).textContent = title;
  $('.row__sub', row).textContent = sub || '';
  const tailBox = $('.row__tail', row);
  tail.forEach((t) => tailBox.appendChild(t));
  if (onClick) {
    row.classList.add('row--action');
    row.addEventListener('click', () => onClick(row));
  }
  return row;
}

/** 设置分组标题（非交互行） */
function groupLabel(label) {
  const el = document.createElement('div');
  el.className = 'rows__group';
  el.textContent = label;
  return el;
}

function renderRows() {
  const scrollTop = els.rows.scrollTop;
  const c = state.config;
  const rows = [];
  buildMainRows(c, rows);
  els.rows.replaceChildren(...rows);
  els.rows.scrollTop = scrollTop;
  // 「全部设置」页打开时同步刷新
  if (state.view === 'settings' && els.sheet.classList.contains('is-open')) renderSheet();
}

/** 主面板：高频设置项 */
function buildMainRows(c, rows) {
  rows.push(groupLabel('壁纸'));

  // 图源
  rows.push(
    makeRow({
      id: 'source',
      iconName: 'compass',
      title: '浏览图源',
      sub: `${state.sources.find((s) => s.id === c.source)?.desc || ''}`,
      tail: [
        chipEl(sourceName(c.source), (el) => {
          openMenu(
            el,
            state.sources.map((s) => ({ label: s.name, value: s.id })),
            c.source,
            (value) => changeSource(value)
          );
        }, { arrow: true, accent: true }),
      ],
      onClick: () => openSheet('browse'),
    })
  );

  // 立即更换一次
  rows.push(
    makeRow({
      id: 'rotate',
      iconName: 'refresh',
      title: '立即更换一次',
      sub: '随机抽取并应用 · 图源不可用时自动改用必应',
      tail: [
        chipEl('桌面', (el) => {
          openMenu(
            el,
            [
              { label: '更换桌面壁纸', value: 'desktop' },
              { label: '更换锁屏壁纸', value: 'lock' },
            ],
            null,
            (value) => triggerRotate(value)
          );
        }, { arrow: true }),
      ],
      onClick: () => triggerRotate('desktop'),
    })
  );

  rows.push(groupLabel('自动化'));

  // 自动更换桌面
  rows.push(
    makeRow({
      id: 'autoDesktop',
      iconName: 'monitor',
      title: '自动更换桌面',
      sub: c.autoDesktop.enabled
        ? `周期：${intervalText(c.autoDesktop.interval)}`
        : '已关闭 · 不会自动更换',
      tail: [
        chipEl(intervalText(c.autoDesktop.interval), (el) => {
          openMenu(
            el,
            INTERVALS.map((m) => ({ label: intervalText(m), value: String(m) })),
            String(c.autoDesktop.interval),
            (value) => {
              api.updateConfig({ autoDesktop: { interval: Number(value) } });
              state.config.autoDesktop.interval = Number(value);
              renderRows();
              toast(`桌面更换周期已设为${intervalText(Number(value))}`);
            }
          );
        }, { arrow: true }),
        switchEl(c.autoDesktop.enabled, (on) => {
          api.updateConfig({ autoDesktop: { enabled: on } });
          state.config.autoDesktop.enabled = on;
          renderRows();
          toast(on ? '已开启自动更换桌面' : '已关闭自动更换桌面');
        }),
      ],
    })
  );

  // 自动更换锁屏
  rows.push(
    makeRow({
      id: 'autoLock',
      iconName: 'lock',
      title: '自动更换锁屏',
      sub: c.autoLock.enabled
        ? `周期：${intervalText(c.autoLock.interval)} · ${
            state.lockHelper ? '免提权接口已就绪' : '使用系统用户级接口 · 无需授权'
          }`
        : '已关闭 · 锁屏保持原样',
      tail: [
        chipEl(intervalText(c.autoLock.interval), (el) => {
          openMenu(
            el,
            INTERVALS.map((m) => ({ label: intervalText(m), value: String(m) })),
            String(c.autoLock.interval),
            (value) => {
              api.updateConfig({ autoLock: { interval: Number(value) } });
              state.config.autoLock.interval = Number(value);
              renderRows();
              toast(`锁屏更换周期已设为${intervalText(Number(value))}`);
            }
          );
        }, { arrow: true }),
        switchEl(c.autoLock.enabled, (on) => {
          api.updateConfig({ autoLock: { enabled: on } });
          state.config.autoLock.enabled = on;
          renderRows();
          toast(on ? '已开启自动更换锁屏' : '已关闭自动更换锁屏');
        }),
      ],
    })
  );

  rows.push(groupLabel('外观'));

  // 界面主题
  const THEME_OPTIONS = [
    { value: 'system', label: '跟随系统' },
    { value: 'dark', label: '深色' },
    { value: 'light', label: '浅色' },
  ];
  rows.push(
    makeRow({
      id: 'theme',
      iconName: 'theme',
      title: '界面主题',
      sub: `当前：${(THEME_OPTIONS.find((t) => t.value === (c.theme || 'system')) || THEME_OPTIONS[0]).label}`,
      tail: [
        chipEl(
          (THEME_OPTIONS.find((t) => t.value === (c.theme || 'system')) || THEME_OPTIONS[0]).label,
          (el) =>
            openMenu(
              el,
              THEME_OPTIONS.map((t) => ({ label: t.label, value: t.value })),
              c.theme || 'system',
              (value) => {
                api.updateConfig({ theme: value });
                state.config.theme = value;
                applyTheme();
                renderRows();
                toast(`主题：${THEME_OPTIONS.find((t) => t.value === value)?.label || value}`);
              }
            ),
          { arrow: true }
        ),
      ],
      onClick: () => {
        const order = ['system', 'dark', 'light'];
        const next = order[(order.indexOf(c.theme || 'system') + 1) % order.length];
        api.updateConfig({ theme: next });
        state.config.theme = next;
        applyTheme();
        renderRows();
        toast(`主题：${THEME_OPTIONS.find((t) => t.value === next)?.label || next}`);
      },
    })
  );

  // 全部设置入口（二级页）
  rows.push(
    makeRow({
      id: 'moreSettings',
      iconName: 'sliders',
      title: '全部设置',
      sub: '铺满方式 · 一言 · 推送 · 收藏 · 图源 Key · 代理 · 自启',
      tail: [chipEl('打开', () => openSheet('settings'), { iconName: 'chevronRight' })],
      onClick: () => openSheet('settings'),
    })
  );
}

/** 二级设置页：其余常见设置项 */
function buildMoreRows(c, rows) {
  rows.push(groupLabel('壁纸'));

  // 铺满方式
  rows.push(
    makeRow({
      id: 'style',
      iconName: 'palette',
      title: '壁纸铺满方式',
      sub: '不合适的比例会被裁切或留白',
      tail: [
        chipEl(STYLES.find((s) => s.id === c.style)?.name || '填充', (el) => {
          openMenu(
            el,
            STYLES.map((s) => ({ label: s.name, value: s.id })),
            c.style,
            (value) => {
              api.updateConfig({ style: value });
              state.config.style = value;
              renderRows();
              toast(`铺满方式：${STYLES.find((s) => s.id === value)?.name}`);
            }
          );
        }, { arrow: true }),
      ],
    })
  );

  rows.push(groupLabel('自动化'));

  // 每日推送
  rows.push(
    makeRow({
      id: 'notify',
      iconName: 'bell',
      title: '每日推送',
      sub: '自动更换时推送系统通知',
      tail: [
        switchEl(c.notify, (on) => {
          api.updateConfig({ notify: on });
          state.config.notify = on;
          renderRows();
          toast(on ? '已开启更换通知' : '已关闭更换通知');
        }),
      ],
    })
  );

  rows.push(groupLabel('外观'));

  // 每日一言
  rows.push(
    makeRow({
      id: 'quote',
      iconName: 'quote',
      title: '每日一言',
      sub: '在标题下方显示一句诗与远方',
      tail: [
        switchEl(c.quote, (on) => {
          api.updateConfig({ quote: on });
          state.config.quote = on;
          $('#quoteWrap').style.display = on ? '' : 'none';
          renderRows();
        }),
      ],
    })
  );

  rows.push(groupLabel('收藏'));

  // 收藏夹
  rows.push(
    makeRow({
      id: 'favorites',
      iconName: 'heart',
      title: '收藏夹',
      sub: `${c.favorites.length} 张已收藏`,
      tail: [chipEl('查看', () => openSheet('favorites'), { iconName: 'chevronRight' })],
      onClick: () => openSheet('favorites'),
    })
  );

  rows.push(groupLabel('图源配置'));
  if (c.source === 'local') {
    rows.push(
      makeRow({
        id: 'localDir',
        iconName: 'folder',
        title: '本地图库目录',
        sub: c.sources.localDir || '尚未选择文件夹',
        tail: [
          chipEl(c.sources.localDir ? '更换' : '选择', async () => {
            const dir = await api.pickFolder();
            if (!dir) return;
            await api.updateConfig({ sources: { localDir: dir } });
            state.config.sources.localDir = dir;
            renderRows();
            reloadImages();
          }, { arrow: true }),
        ],
        onClick: async () => {
          const dir = await api.pickFolder();
          if (!dir) return;
          await api.updateConfig({ sources: { localDir: dir } });
          state.config.sources.localDir = dir;
          renderRows();
          reloadImages();
        },
      })
    );
  }

  // 图源 Key 配置常驻显示，避免「要先切到对应图源才能找到入口」的困惑
  rows.push(
    makeRow({
      id: 'unsplashKey',
      iconName: 'key',
      title: 'Unsplash Access Key',
      sub: c.sources.unsplashKey
        ? '已填写 · Cuto 同款图源已可用'
        : '未填写 · 到 unsplash.com/developers 免费申请',
      tail: [
        chipEl('申请入口', () => api.openExternal('https://unsplash.com/developers')),
        chipEl(c.sources.unsplashKey ? '修改' : '填写', () => askKey(), { arrow: true }),
      ],
      onClick: () => askKey(),
    })
  );

  rows.push(
    makeRow({
      id: 'nasaKey',
      iconName: 'key',
      title: 'NASA API Key',
      sub: c.sources.nasaKey
        ? '已填写 · NASA APOD 图池更丰富'
        : '未填写 · 到 api.nasa.gov 免费申请（DEMO_KEY 易限流）',
      tail: [
        chipEl('申请入口', () => api.openExternal('https://api.nasa.gov/')),
        chipEl(c.sources.nasaKey ? '修改' : '填写', () => askNasaKey(), { arrow: true }),
      ],
      onClick: () => askNasaKey(),
    })
  );

  // 网络代理
  rows.push(
    makeRow({
      id: 'proxy',
      iconName: 'sliders',
      title: '网络代理',
      sub: c.proxy
        ? `已设置：${c.proxy} · 即时生效`
        : '未设置 · 跟随系统（海外图源需要时配置）',
      tail: [
        chipEl('自动检测', async () => {
          toast('正在检测可用网络路径，请稍候…');
          const res = await api.detectProxy();
          if (res.ok) {
            state.config.proxy = res.proxy;
            renderRows();
            toast(
              res.proxy
                ? `已连通：${res.label}，Wallhaven 等海外图源现在可用`
                : '检测到当前网络可直连，无需代理'
            );
          } else {
            toast('未检测到可用代理：请确认代理工具已开启（如系统代理 / TUN 模式）', 'error');
          }
        }),
        chipEl(c.proxy ? '修改' : '设置', () => askProxy(), { arrow: true }),
      ],
      onClick: () => askProxy(),
    })
  );

  rows.push(groupLabel('应用'));

  // 开机自启
  rows.push(
    makeRow({
      id: 'autostart',
      iconName: 'power',
      title: '开机自启动',
      sub: '登录系统后静默启动并按时更换',
      tail: [
        switchEl(c.launchAtLogin, (on) => {
          api.updateConfig({ launchAtLogin: on });
          state.config.launchAtLogin = on;
          renderRows();
          toast(on ? '已设置开机自启' : '已取消开机自启');
        }),
      ],
    })
  );

  // 关于
  rows.push(
    makeRow({
      id: 'about',
      iconName: 'info',
      title: '关于与开源',
      sub: `MIT 协议 · v${state.version} · 完全免费`,
      tail: [chipEl('更多', () => openAbout(), { arrow: true })],
      onClick: () => openAbout(),
    })
  );
}

/* -------------------------------- 图片逻辑 -------------------------------- */

/** 远程图片统一走主进程代理（解决 http 混合内容、防盗链与 CSP 限制） */
function imgProxy(url) {
  if (!url) return url;
  return /^https?:/i.test(url) ? `img://remote/?u=${encodeURIComponent(url)}` : url;
}

/** 必应壁纸的视觉去重键：同一张图跨市场 URL 不同但 OHR 名称相同 */
function imageKey(item) {
  const url = String(item.full || item.thumb || '');
  const m = url.match(/OHR\.(.+?)_(?:[A-Za-z]{2}-[A-Za-z]{2}|[A-Za-z]{2,3})\d+_UHD/i);
  return (m ? `ohr:${m[1]}` : item.id || url).toLowerCase();
}

function currentItem() {
  return state.items[state.index] || null;
}

async function reloadImages() {
  state.items = [];
  state.index = 0;
  state.page = 1;
  state.hasMore = true;
  state.fallbackFrom = null;
  await loadImages();
}

async function loadImages({ append = false, page, shuffle: doShuffle = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  els.skeleton.classList.remove('is-hidden');
  try {
    const target = page || (append ? state.page : 1);
    const res = await api.fetchImages(state.config.source, target, !append);

    // 图源不可用时，临时回退到必应每日一图，避免出现空白
    if (!res.ok && !append && state.config.source !== 'bing') {
      const msg =
        state.config.source === 'wallhaven'
          ? 'Wallhaven 需要代理才能访问，可在「网络代理」中配置；已临时回退到必应每日'
          : `${sourceName(state.config.source)} 暂时不可用，已临时回退到必应每日一图`;
      toast(msg, 'error');
      const fallback = await api.fetchImages('bing', 1, true);
      if (fallback.ok) {
        state.items = fallback.items;
        state.index = 0;
        state.hasMore = false;
        state.fallbackFrom = state.config.source;
        renderHero(currentItem());
        return;
      }
    }

    if (!res.ok) {
      toast(res.error || '图源加载失败', 'error');
      state.hasMore = false;
      if (!state.items.length) {
        els.pillTitle.textContent = '暂时没有取到图片';
        els.pillMeta.textContent = res.error || '请切换图源试试';
      }
      return;
    }
    const list = append
      ? res.items.filter((i) => !state.items.some((x) => imageKey(x) === imageKey(i)))
      : res.items;
    state.items = append ? [...state.items, ...list] : res.items;
    const maxPages = state.sources.find((s) => s.id === state.config.source)?.pages || 1;
    state.hasMore = append ? list.length > 0 : maxPages > 1;
    if (page && !append) state.page = page;
    if (!append) state.index = 0;
    if (doShuffle && !append) {
      for (let i = state.items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [state.items[i], state.items[j]] = [state.items[j], state.items[i]];
      }
    }
    renderHero(currentItem());
    if (state.view === 'browse' && els.sheet.classList.contains('is-open')) renderSheet({ keepScroll: append });
  } finally {
    state.loading = false;
  }
}

function renderHero(item) {
  if (!item) {
    els.skeleton.classList.remove('is-hidden');
    return;
  }
  const token = ++state.heroToken;
  els.hero.classList.remove('is-ready');
  els.skeleton.classList.remove('is-hidden');

  // 预览：先用缩略图快速上屏，再用原图无缝替换（避免小缩略图被拉伸发糊）
  const preview = imgProxy(item.local || item.thumb || item.full);
  const fullSrc = item.local ? preview : imgProxy(item.full || preview);
  const loader = new Image();
  loader.onload = () => {
    if (token !== state.heroToken) return;
    els.hero.src = preview;
    els.hero.classList.add('is-ready');
    els.skeleton.classList.add('is-hidden');
    els.bgBlur.src = preview;
    els.bgBlur.classList.add('is-ready');
  };
  loader.onerror = () => {
    if (token !== state.heroToken) return;
    els.hero.src = preview;
    els.hero.classList.add('is-ready');
    els.skeleton.classList.add('is-hidden');
  };
  loader.src = preview;

  if (fullSrc !== preview) {
    const hi = new Image();
    hi.onload = () => {
      if (token !== state.heroToken) return;
      els.hero.src = fullSrc;
      els.bgBlur.src = fullSrc;
    };
    hi.src = fullSrc;
  }

  els.pillTitle.textContent = item.title || '未命名';
  const parts = [sourceName(item.source)];
  if (state.fallbackFrom) parts.unshift('临时回退');
  if (item.author && item.author !== sourceName(item.source)) parts.push(item.author);
  if (item.width && item.height) parts.push(`${item.width}×${item.height}`);
  els.pillMeta.textContent = parts.join(' · ');
  els.dock.querySelector('[data-dock="fav"]').classList.toggle('is-on', isFavorite(item.id));
}

function step(delta) {
  if (!state.items.length) return;
  const next = (state.index + delta + state.items.length) % state.items.length;
  state.index = next;
  renderHero(currentItem());
}

async function applyTo(target) {
  const item = currentItem();
  if (!item) return toast('还没有可用的壁纸', 'error');
  const row = els.rows.querySelector(`[data-row="${target === 'desktop' ? 'autoDesktop' : 'autoLock'}"]`);
  row?.classList.add('row--busy');
  els.badge.textContent = '正在应用…';
  const res = await api.setWallpaper(target, item);
  row?.classList.remove('row--busy');
  if (res.ok) {
    state.config[target === 'desktop' ? 'lastDesktop' : 'lastLock'] = res.item;
    els.badge.textContent = target === 'desktop' ? '已设为桌面' : '已设为锁屏';
  } else {
    els.badge.textContent = '浏览';
  }
}

async function triggerRotate(target) {
  const row = els.rows.querySelector('[data-row="rotate"]');
  row?.classList.add('row--busy');
  els.badge.textContent = '正在换一张…';
  toast(target === 'desktop' ? '正在为你换一张桌面壁纸…' : '正在为你换一张锁屏壁纸…');
  const res = await api.rotate(target, currentItem()?.id);
  row?.classList.remove('row--busy');
  if (res.ok) {
    state.items = [
      res.item,
      ...state.items.filter((i) => imageKey(i) !== imageKey(res.item)),
    ];
    state.index = 0;
    renderHero(currentItem());
    els.badge.textContent = target === 'desktop' ? '已设为桌面' : '已设为锁屏';
    renderRows();
  } else {
    els.badge.textContent = '浏览';
  }
}

async function toggleFav(item) {
  if (!item) return;
  const res = await api.toggleFavorite(item);
  state.config.favorites = res.favorites;
  els.dock.querySelector('[data-dock="fav"]').classList.toggle('is-on', res.added);
  toast(res.added ? '已加入收藏夹' : '已从收藏夹移除');
  renderRows();
  if (state.view === 'favorites') renderSheet();
}

async function dislikeCurrent() {
  const item = currentItem();
  if (!item) return;
  await api.dislike(item.id);
  state.items = state.items.filter((i) => i.id !== item.id);
  state.index = Math.min(state.index, Math.max(0, state.items.length - 1));
  renderHero(currentItem());
  toast('已标记为不喜欢，不会再出现');
}

/* -------------------------------- 图库浮层 -------------------------------- */

function openSheet(view) {
  state.view = view;
  els.sheet.classList.add('is-open');
  renderSheet();
}

function closeSheet() {
  els.sheet.classList.remove('is-open');
  state.view = 'browse';
}

function renderSheet({ keepScroll = false } = {}) {
  // 「全部设置」二级页：把其余设置项渲染进浮层
  if (state.view === 'settings') {
    els.sheetTitle.textContent = '全部设置';
    els.sheetSub.textContent = '壁纸样式 · 自动化 · 外观 · 图源配置 · 应用';
    els.sheetChips.innerHTML = '';
    els.sheetMore.style.display = 'none';
    const rows = [];
    buildMoreRows(state.config, rows);
    const wrap = document.createElement('div');
    wrap.className = 'settings-page';
    rows.forEach((r) => wrap.appendChild(r));
    els.sheetBody.replaceChildren(wrap);
    if (!keepScroll) els.sheetBody.scrollTop = 0;
    return;
  }
  const isFav = state.view === 'favorites';
  els.sheetTitle.textContent = isFav ? '我的收藏' : '浏览图库';
  const list = isFav ? state.config.favorites : state.items;
  els.sheetSub.textContent = isFav
    ? `${list.length} 张图片 · 点击任意一张即可预览`
    : `${sourceName(state.config.source)} · 第 ${state.page} 批 · ${list.length} 张 · 点击任意一张即可预览`;

  // 图源切换 chips
  if (isFav) {
    els.sheetChips.innerHTML = '';
  } else {
    els.sheetChips.innerHTML = '';
    state.sources.forEach((s) => {
      const chip = chipEl(s.name, () => changeSource(s.id));
      if (s.id === state.config.source) chip.classList.add('chip--accent');
      els.sheetChips.appendChild(chip);
    });
  }

  // 没有更多内容时隐藏「加载更多」；「换一批」在有多张图时始终可用
  els.sheetMore.style.display = isFav || (!state.hasMore && state.items.length < 2) ? 'none' : '';
  els.btnMore.style.display = !isFav && state.hasMore ? '' : 'none';
  els.btnShuffle.style.display = !isFav && state.items.length > 1 ? '' : 'none';
  els.btnMore.disabled = state.loading;
  els.btnShuffle.disabled = state.loading;

  if (!list.length) {
    els.sheetBody.innerHTML = `<div class="empty">${icon(isFav ? 'heart' : 'image')}<div>${
      isFav ? '收藏夹还是空的，在预览区点击爱心即可收藏' : '正在载入图片…'
    }</div></div>`;
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'grid';
  list.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <img loading="lazy" alt="" />
      <div class="card__veil"></div>
      <div class="card__meta">
        <span class="card__title"></span>
        <button class="card__act" data-act="desktop" title="设为桌面背景">${icon('monitor')}</button>
        <button class="card__act" data-act="lock" title="设为锁屏界面">${icon('lock')}</button>
        <button class="card__act" data-act="fav" title="收藏">${icon('heart')}</button>
      </div>`;
    const img = $('img', card);
    img.onload = () => img.classList.add('is-ready');
    img.src = imgProxy(item.thumb || item.full);
    $('.card__title', card).textContent = item.title || '';
    if (isFavorite(item.id)) $('[data-act="fav"]', card).classList.add('is-on');

    card.addEventListener('click', async (e) => {
      const act = e.target.closest('.card__act');
      if (act) {
        e.stopPropagation();
        if (act.dataset.act === 'fav') return toggleFav(item);
        const res = await api.setWallpaper(act.dataset.act, item);
        if (res.ok) {
          els.badge.textContent = act.dataset.act === 'desktop' ? '已设为桌面' : '已设为锁屏';
        }
        return;
      }
      // 预览
      if (isFav) {
        state.items = state.config.favorites.slice();
        state.index = idx;
      } else {
        state.index = idx;
      }
      renderHero(item);
      closeSheet();
    });

    grid.appendChild(card);
  });
  els.sheetBody.replaceChildren(grid);
  if (!keepScroll) els.sheetBody.scrollTop = 0;
}

/* -------------------------------- 上下文菜单 ------------------------------ */

function openContextMenu(x, y) {
  const c = state.config;
  const item = currentItem();
  const fav = item ? isFavorite(item.id) : false;

  els.ctx.innerHTML = `
    <div class="ctx__item" data-act="desktop">${icon('monitor')}<span>设为桌面背景</span><span class="ctx__key">Ctrl+B</span></div>
    <div class="ctx__item" data-act="lock">${icon('lock')}<span>设为锁屏界面</span><span class="ctx__key">Ctrl+L</span></div>
    <div class="ctx__item" data-act="rotate">${icon('refresh')}<span>立即换一张壁纸</span><span class="ctx__key">Ctrl+R</span></div>
    <div class="ctx__item" data-act="fav">${icon('heart')}<span>${fav ? '取消收藏' : '添加到收藏夹'}</span><span class="ctx__key">Ctrl+S</span></div>
    <div class="ctx__item" data-act="dislike">${icon('ban')}<span>标记为不喜欢</span><span class="ctx__key">Backspace</span></div>
    <div class="ctx__sep"></div>
    <div class="ctx__item" data-act="autoDesktop" data-checked="${c.autoDesktop.enabled}"><span class="ctx__check">${icon('check')}</span><span>自动更换桌面</span></div>
    <div class="ctx__item" data-act="autoLock" data-checked="${c.autoLock.enabled}"><span class="ctx__check">${icon('check')}</span><span>自动更换锁屏</span></div>
    <div class="ctx__sep"></div>
    <div class="ctx__item ctx__item--sub" data-act="source">${icon('layers')}<span>切换浏览图源</span><span class="arrow">${icon('chevronRight')}</span></div>
    <div class="ctx__item" data-act="browse">${icon('grid')}<span>打开图库</span><span class="ctx__key">Ctrl+G</span></div>
  `;

  els.ctx.classList.add('is-open');
  const pos = clampMenu(x, y, els.ctx);
  els.ctx.style.left = `${pos.left}px`;
  els.ctx.style.top = `${pos.top}px`;

  $$('.ctx__item', els.ctx).forEach((node) => {
    node.addEventListener('click', (e) => {
      const act = node.dataset.act;
      if (act === 'source') {
        openSubSourceMenu(node);
        return;
      }
      closeFloating();
      if (act === 'desktop' || act === 'lock') applyTo(act);
      if (act === 'rotate') triggerRotate('desktop');
      if (act === 'fav') toggleFav(currentItem());
      if (act === 'dislike') dislikeCurrent();
      if (act === 'autoDesktop') {
        const on = !state.config.autoDesktop.enabled;
        api.updateConfig({ autoDesktop: { enabled: on } });
        state.config.autoDesktop.enabled = on;
        renderRows();
      }
      if (act === 'autoLock') {
        const on = !state.config.autoLock.enabled;
        api.updateConfig({ autoLock: { enabled: on } });
        state.config.autoLock.enabled = on;
        renderRows();
      }
      if (act === 'browse') openSheet('browse');
    });
  });
}

function openSubSourceMenu(anchorNode) {
  const sub = document.createElement('div');
  sub.className = 'menu is-open';
  sub.innerHTML = state.sources
    .map(
      (s) => `<div class="menu__item" data-value="${s.id}" data-checked="${
        s.id === state.config.source
      }"><span class="check">${icon('check')}</span><span>${s.name}</span></div>`
    )
    .join('');
  document.body.appendChild(sub);
  const rect = anchorNode.getBoundingClientRect();
  const pos = clampMenu(rect.right + 4, rect.top - 6, sub);
  sub.style.left = `${pos.left}px`;
  sub.style.top = `${pos.top}px`;
  $$('.menu__item', sub).forEach((node) => {
    node.addEventListener('click', () => {
      sub.remove();
      closeFloating();
      changeSource(node.dataset.value);
    });
  });
  setTimeout(() => {
    const off = (e) => {
      if (!sub.contains(e.target)) {
        sub.remove();
        document.removeEventListener('mousedown', off);
      }
    };
    document.addEventListener('mousedown', off);
  }, 0);
}

/* --------------------------------- 其它面板 ------------------------------- */

function openAbout() {
  els.ctx.innerHTML = `
    <div class="menu__label">拾影壁纸 · MIT 开源</div>
    <div class="ctx__item" data-act="repo">${icon('external')}<span>GitHub 仓库</span></div>
    <div class="ctx__item" data-act="config">${icon('sliders')}<span>打开配置文件</span></div>
    <div class="ctx__item" data-act="cache">${icon('trash')}<span>清空壁纸缓存</span></div>
    <div class="ctx__sep"></div>
    <div class="ctx__item" data-act="reload">${icon('refresh')}<span>重新载入一言</span></div>
  `;
  const rect = els.rows.querySelector('[data-row="about"]').getBoundingClientRect();
  els.ctx.classList.add('is-open');
  const pos = clampMenu(rect.left, rect.top - 10, els.ctx);
  els.ctx.style.left = `${pos.left}px`;
  els.ctx.style.top = `${pos.top}px`;

  $$('.ctx__item', els.ctx).forEach((node) => {
    node.addEventListener('click', async () => {
      const act = node.dataset.act;
      closeFloating();
      if (act === 'repo') api.openExternal('https://github.com/shiying-wallpaper/shiying-wallpaper');
      if (act === 'config') api.openExternal(`file:///${(await api.init()).configPath.replace(/\\/g, '/')}`);
      if (act === 'cache') {
        await api.clearCache();
        toast('壁纸缓存已清空');
      }
      if (act === 'reload') loadQuote(true);
    });
  });
}

function askText({ title, desc, value = '', placeholder = '', onSave }) {
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `
    <div class="modal">
      <h3></h3>
      <p></p>
      <input />
      <div class="modal__actions">
        <button class="btn-ghost" data-close>取消</button>
        <button class="btn-ghost btn-ghost--primary" data-ok>保存</button>
      </div>
    </div>`;
  $('h3', mask).textContent = title;
  $('p', mask).textContent = desc || '';
  const input = $('input', mask);
  input.placeholder = placeholder;
  input.value = value;
  document.body.appendChild(mask);
  input.focus();
  input.select();

  const submit = () => {
    const text = input.value.trim();
    mask.remove();
    onSave(text);
  };

  mask.addEventListener('click', (e) => {
    if (e.target === mask || e.target.hasAttribute('data-close')) return mask.remove();
    if (e.target.hasAttribute('data-ok')) submit();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
    if (e.key === 'Escape') mask.remove();
  });
}

function askProxy() {
  askText({
    title: '网络代理',
    desc: '用于访问海外图源（如 Wallhaven）。例如 Clash 默认 http://127.0.0.1:7890、v2rayN 为 http://127.0.0.1:10809。填好即时生效，也可以点「自动检测」让应用自己找。',
    value: state.config.proxy || '',
    placeholder: 'http://127.0.0.1:7890',
    onSave: async (value) => {
      const proxy = value.trim();
      await api.updateConfig({ proxy });
      state.config.proxy = proxy;
      await api.applyProxy(proxy);
      renderRows();
      toast(proxy ? '代理已保存并即时生效' : '已清除代理');
    },
  });
}

function askNasaKey() {
  askText({
    title: 'NASA API Key',
    desc: '在 api.nasa.gov 免费申请，个人 Key 每分钟 1000 次，不会再出现「额度已用完」。留空则使用公共 DEMO_KEY。',
    value: state.config.sources.nasaKey || '',
    placeholder: '粘贴你的 NASA API Key',
    onSave: async (key) => {
      await api.updateConfig({ sources: { nasaKey: key } });
      state.config.sources.nasaKey = key;
      renderRows();
      reloadImages();
      toast(key ? 'NASA Key 已保存' : '已清空 Key，将使用 DEMO_KEY');
    },
  });
}

function askKey() {
  askText({
    title: 'Unsplash Access Key',
    desc: '在 unsplash.com/developers 创建应用后即可获取免费 Key，用于加载图片。',
    value: state.config.sources.unsplashKey || '',
    placeholder: '粘贴你的 Access Key',
    onSave: async (key) => {
      await api.updateConfig({ sources: { unsplashKey: key } });
      state.config.sources.unsplashKey = key;
      renderRows();
      if (key) reloadImages();
      toast(key ? 'Key 已保存' : '已清空 Key');
    },
  });
}

async function changeSource(id) {
  if (!id || id === state.config.source) return;
  await api.updateConfig({ source: id });
  state.config.source = id;
  renderRows();
  els.badge.textContent = '浏览';
  await reloadImages();
  toast(`已切换到 ${sourceName(id)}`);
  if (els.sheet.classList.contains('is-open')) renderSheet();
}

/* --------------------------------- 一言 ---------------------------------- */

/** 一言最多完整展示四行，超过才折叠 */
const QUOTE_MAX_LINES = 4;

function updateQuoteToggle() {
  const { quoteWrap, quoteBody } = els;
  quoteWrap.classList.remove('is-clamped', 'is-expanded');
  els.quoteToggle.title = '展开完整一言';
  requestAnimationFrame(() => {
    const lineHeight = parseFloat(getComputedStyle(quoteBody).lineHeight) || 22;
    const lines = Math.round(quoteBody.scrollHeight / lineHeight);
    quoteWrap.classList.toggle('is-clamped', lines > QUOTE_MAX_LINES);
  });
}

async function loadQuote(force = false) {
  if (!state.config.quote) {
    $('#quoteWrap').style.display = 'none';
    return;
  }
  $('#quoteWrap').style.display = '';
  els.quoteText.textContent = '正在拾取今日的一言…';
  els.quoteFrom.textContent = '';
  els.quoteBody.removeAttribute('title');
  els.quoteWrap.classList.remove('is-clamped', 'is-expanded');

  const quote = await api.getQuote(force);
  els.quoteText.textContent = quote.text;
  els.quoteFrom.textContent = quote.from ? `— ${quote.from}` : '';
  els.quoteBody.title = quote.from ? `${quote.text}\n— ${quote.from}` : quote.text;

  els.quoteBody.style.animation = 'none';
  void els.quoteBody.offsetWidth;
  els.quoteBody.style.animation = '';

  updateQuoteToggle();
}

/* --------------------------------- 事件 ---------------------------------- */

function bindEvents() {
  // 窗口控制
  $$('.win-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.win;
      if (act === 'min') api.windowMinimize();
      if (act === 'max') api.windowMaximize();
      if (act === 'close') api.windowClose();
    });
  });

  // 一言：极长时点击展开 / 收起
  els.quoteWrap.addEventListener('click', () => {
    if (!els.quoteWrap.classList.contains('is-clamped')) return;
    const expanded = els.quoteWrap.classList.toggle('is-expanded');
    els.quoteToggle.title = expanded ? '收起' : '展开完整一言';
  });

  // 锁屏助手就绪后刷新设置行文案
  api.on('lock:helper-ready', () => {
    state.lockHelper = true;
    renderRows();
  });

  // 顶部三枚按钮
  $$('.seg__btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.seg;
      if (act === 'browse') openSheet('browse');
      if (act === 'desktop') applyTo('desktop');
      if (act === 'lock') applyTo('lock');
    });
  });

  // 底部工具条
  els.dock.addEventListener('click', (e) => {
    const btn = e.target.closest('.dock__btn');
    if (!btn) return;
    const act = btn.dataset.dock;
    if (act === 'prev') step(-1);
    if (act === 'next') step(1);
    if (act === 'fav') toggleFav(currentItem());
    if (act === 'desktop' || act === 'lock') applyTo(act);
  });

  // 预览区
  const frame = $('#stageFrame');
  frame.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    openContextMenu(e.clientX, e.clientY);
  });
  frame.addEventListener('dblclick', () => applyTo('desktop'));

  // 图库
  $('#sheetClose').addEventListener('click', closeSheet);
  els.sheet.addEventListener('click', (e) => {
    if (e.target === els.sheet) closeSheet();
  });
  els.btnMore.addEventListener('click', async () => {
    state.page += 1;
    els.btnMore.disabled = true;
    await loadImages({ append: true });
    renderSheet();
  });

  // 换一批：多页图源随机跳页，单页图源打乱现有顺序
  els.btnShuffle.addEventListener('click', async () => {
    if (state.loading) return;
    const meta = state.sources.find((s) => s.id === state.config.source);
    const maxPages = meta?.pages || 1;
    els.btnShuffle.disabled = true;
    if (maxPages > 1) {
      let p = 1 + Math.floor(Math.random() * maxPages);
      if (p === state.page) p = (p % maxPages) + 1;
      await loadImages({ page: p, shuffle: true });
      renderSheet();
    } else {
      await loadImages({ page: state.page, shuffle: true });
      renderSheet();
    }
    els.btnShuffle.disabled = false;
    toast('已换一批');
  });

  // 关闭浮层
  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('.ctx') && !e.target.closest('.menu')) closeFloating();
  });
  // 只有菜单外部的滚动才关闭菜单，菜单自身滚动时保持打开
  document.addEventListener(
    'scroll',
    (e) => {
      const target = e.target;
      if (target instanceof Element && target.closest('.menu, .ctx')) return;
      closeFloating();
    },
    true
  );
  window.addEventListener('blur', closeFloating);

  // 快捷键
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape') {
      closeFloating();
      if (els.sheet.classList.contains('is-open')) closeSheet();
      return;
    }

    // 菜单打开时，上下键用来滚动菜单而不是切换壁纸
    const menuOpen = els.dropdown.classList.contains('is-open');
    const ctxOpen = els.ctx.classList.contains('is-open');
    if ((menuOpen || ctxOpen) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const box = menuOpen ? els.dropdown : els.ctx;
      box.scrollBy({ top: e.key === 'ArrowDown' ? 34 : -34, behavior: 'smooth' });
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      applyTo('desktop');
    } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      applyTo('lock');
    } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      toggleFav(currentItem());
    } else if (e.ctrlKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      triggerRotate('desktop');
    } else if (e.key === 'F5') {
      e.preventDefault();
      triggerRotate('desktop');
    } else if (e.ctrlKey && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      openSheet('browse');
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      dislikeCurrent();
    } else if (e.key === 'ArrowRight') {
      step(1);
    } else if (e.key === 'ArrowLeft') {
      step(-1);
    }
  });

  // 主进程事件
  api.on('toast', (payload) => toast(payload.message, payload.type));
  api.on('wallpaper:changed', ({ target, item }) => {
    state.config[target === 'desktop' ? 'lastDesktop' : 'lastLock'] = item;
    if (target === 'desktop') {
      state.items = [item, ...state.items.filter((i) => i.id !== item.id)];
      state.index = 0;
      renderHero(item);
      els.badge.textContent = '已设为桌面';
    }
    renderRows();
  });
  api.on('config:changed', (config) => {
    state.config = config;
  });
  api.on('window:state', ({ maximized }) => {
    document.body.classList.toggle('is-maximized', maximized);
  });
}

/* --------------------------------- 启动 ---------------------------------- */

async function bootstrap() {
  const data = await api.init();
  state.config = data.config;
  state.sources = data.sources;
  state.platform = data.platform;
  state.version = data.version;
  state.lockHelper = !!data.lockHelper;

  applyTheme();
  $('#footInfo').textContent = `拾影壁纸 v${state.version} · MIT 开源`;
  $('#btnConfigFile').addEventListener('click', () =>
    api.openExternal(`file:///${data.configPath.replace(/\\/g, '/')}`)
  );

  bindEvents();
  renderRows();
  loadQuote();

  // 优先展示上一次设置的桌面壁纸
  const last = state.config.lastDesktop;
  if (last?.thumb) {
    state.items = [last];
    state.index = 0;
    renderHero(last);
    els.badge.textContent = '上次设置';
  }

  await loadImages();
  els.badge.textContent = '浏览';
}

bootstrap().catch((err) => {
  console.error(err);
  toast(`启动失败：${err.message}`, 'error');
});
