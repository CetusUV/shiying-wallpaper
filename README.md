# 拾影壁纸 · ShiYing Wallpaper

一款**开源、免费、无广告**的桌面壁纸应用。内置多个优质图源，每天换一张赏心悦目的壁纸，顺便读一句「拾影一言」。

界面取意于「拾光」：左侧玻璃质感的设置面板，右侧整幅壁纸预览，深色、克制、留白充足。

![主界面](docs/screenshot-main.png)

## 功能特性

- **多图源**：必应每日一图、Bing 精选、GitHub 精选图库、Windows 聚焦、NASA 地球、NASA APOD、
  Simple Desktops、Lorem Picsum、Wallhaven、Unsplash（自备 Key）、本地图库
- **一键设置**：设为桌面背景 / 设为锁屏界面，右键菜单 + 快捷键，操作与「拾光」一致
- **自动更换**：桌面与锁屏可分别开启，周期从 15 分钟到每天任选
- **每日一言**：标题下方展示一句诗词或短句（来自「一言」接口，内置离线兜底）；
  默认完整展开，只有超过四行的极长句子才折叠，点右侧箭头可展开全文
- **图库浏览**：瀑布流缩略图，一键收藏、标记不喜欢（不喜欢的图不再出现）
- **铺满方式**：填充 / 适应 / 拉伸 / 居中 / 平铺 / 跨区
- **每日推送**：更换壁纸时推送系统通知
- **界面主题**：跟随系统 / 深色 / 浅色，点击「界面主题」行可在三者间循环切换
- **系统托盘**：关闭窗口后仍可按时更换，托盘可立即换图
- **开机自启**：静默启动，按周期自动更换
- 配置以 JSON 明文保存，随时可改、可备份

## 截图

| 图库浏览 | 右键菜单 |
| --- | --- |
| ![图库](docs/screenshot-gallery.png) | ![菜单](docs/screenshot-menu.png) |

## 快速开始

```bash
# 环境：Node.js 18+，Windows 10/11
npm install
npm start
```

打包成安装包（需 electron-builder）：

```bash
npm run dist
```

> 若打包时报 `winCodeSign` 解压失败（提示无法创建符号链接），
> 请在「设置 → 隐私和安全性 → 开发者选项」中开启「开发人员模式」，或以管理员身份运行。
> 生成物在 `release/` 目录。

## 下载安装

到 [Releases](https://github.com/CetusUV/shiying-wallpaper/releases) 下载最新的
`ShiYing-Wallpaper-Setup-<版本>.exe`（约 79 MB，Windows 10/11 x64）。

安装包未做代码签名，首次运行时 Windows 可能提示「Windows 已保护你的电脑」，
点「更多信息 → 仍要运行」即可。

生成的应用图标由脚本绘制，可自行修改配色后重新生成：

```bash
npm run icon
```

## 使用说明

| 操作 | 快捷键 |
| --- | --- |
| 设为桌面背景 | `Ctrl + B` |
| 设为锁屏界面 | `Ctrl + L` |
| 立即换一张壁纸 | `Ctrl + R` / `F5` |
| 收藏 / 取消收藏 | `Ctrl + S` |
| 打开图库 | `Ctrl + G` |
| 标记为不喜欢 | `Backspace` |
| 上一张 / 下一张 | `←` / `→` |
| 关闭浮层 | `Esc` |

双击预览区也可直接设为桌面壁纸。

### 关于锁屏壁纸

应用使用 Windows 用户级个性化接口
`Windows.System.UserProfile.LockScreen.SetImageFileAsync`（与「拾光」同类方案），
**无需管理员权限、不会弹出 UAC**，桌面壁纸仍走 `SystemParametersInfo`。

如果本机曾安装旧版拾影壁纸并写入过
`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\PersonalizationCSP` 策略，
首次换锁屏会提示一次性授权以清除该策略；清除后所有后续更换都免提权。
部分精简版系统或安装了第三方锁屏策略的电脑可能不支持该接口。

## 图源说明

所有图源（本地图库除外）都会**按天轮换**：同一天内顺序固定，跨天自动换成新一批。
小图池会自动缩小每天的批次，让一个周期至少覆盖 5 天，尽量不重样；大图库（精选图库、
Bing 历史库）按 8 张一批推进，一个周期内完全不重复。

| 图源 | 说明 | 备注 |
| --- | --- | --- |
| Bing 每日 | 必应每日一图，近两周约 15 张 | 默认图源，稳定 |
| Bing 精选 | 必应壁纸库（官方归档 + ROW 市场）| 按壁纸去重，约 15-30 张 |
| Bing 历史库 | 内置 97 张往期 4K 壁纸（源自 niumoo/bing-wallpaper 归档）| 图片走 cn.bing.com 直链，国内可达 |
| 精选图库 | GitHub 开源项目 SumanCH8514/Wallpaper-Collection-Project，337 张人工精选 4K 壁纸 | 免 Key、国内可达、每批 48 张 |
| Windows 聚焦 | 读取系统锁屏推送的美图 | 支持系统聚焦 / Dynamic Theme |
| NASA 地球 | DSCOVR 卫星拍摄的地球全景 | 2048×2048 方形 |
| NASA APOD | 天文每日一图 | 三级兜底：API → 磁盘缓存 → 官网抓取 |
| Simple Desktops | 极简风格壁纸 | 数量少但耐看 |
| Picsum | Lorem Picsum 摄影集 | 随机摄影作品 |
| Wallhaven | 高分壁纸社区精选榜单 | 需代理/科学上网 |
| Unsplash | Cuto 同款图源：官方精选流 + 壁纸向检索 | 需免费 Access Key（unsplash.com/developers 申请） |
| 本地图库 | 扫描指定文件夹（含子目录） | 支持 jpg/png/webp/bmp/gif/avif |

「精选图库」来自 GitHub 开源项目（MIT），337 张壁纸按 48 张分页，可点「换一批」逐批浏览；
原图经官方 CDN 分发，实测为 3840×2160。项目地址：
`github.com/SumanCH8514/Wallpaper-Collection-Project`

若当前图源不可用，应用会自动临时回退到「Bing 每日」，预览左下角会标注「临时回退」。

### 图源排障

| 现象 | 原因与处理 |
| --- | --- |
| NASA APOD 加载慢 / 只有 1 张 | DEMO_KEY 是公共共享额度，按 IP 每小时限流。到 api.nasa.gov 免费申请 Key 填进「NASA API Key」即可拉取 12 张；填 Key 前会走「官网今日图 → 磁盘缓存」兜底，不会空白 |
| Wallhaven 加载失败 | 海外站点被墙。点设置里「网络代理 → 自动检测」，应用会探测系统代理和常见本地端口（Clash 7890、v2rayN 10809 等），找到即自动启用；也可手动填写 |
| Windows 聚焦没有图片 | 需在「设置 → 个性化 → 锁屏界面」把背景设为「Windows 聚焦」；若轮换开关未开，运行项目里的 `scripts/fix-spotlight.ps1`（普通权限即可）。聚焦图由微软联网推送，通常几分钟到几小时后才会出现在缓存里 |
| Unsplash 无法加载 | 需在设置里填写 Access Key |

设置面板里出现的图源专属选项：NASA APOD 显示「NASA API Key」，
Unsplash 显示「Access Key」，本地图库显示目录选择。

## 目录结构

```
shiying-wallpaper/
├─ electron/
│  ├─ main.js            主进程：窗口、IPC、定时任务、托盘
│  ├─ preload.js         安全的渲染进程桥接
│  └─ lib/
│     ├─ config.js       配置读写（userData/config.json）
│     ├─ sources.js      各图源接入与统一数据结构
│     ├─ daily-rotate.js 按天确定性轮换（同日稳定、跨天换批）
│     ├─ wallpaper.js    桌面 / 锁屏壁纸写入
│     └─ data/           内置数据（Bing 历史壁纸库）
├─ renderer/
│  ├─ index.html         页面结构
│  ├─ styles.css         暗色玻璃质感样式
│  └─ app.js             交互逻辑
├─ assets/               应用图标
├─ docs/                 截图与技术文档
└─ scripts/              图标生成、构建打包、安装包归档
```

壁纸缓存位于 `%APPDATA%/拾影壁纸/cache`，自动保留最近 120 张；配置文件为同目录下的
`config.json`，可用编辑器直接修改。

## 技术要点

- **无边框窗口**：自绘标题栏与窗口按钮，`-webkit-app-region` 控制拖拽区域
- **安全隔离**：`contextIsolation: true` + `nodeIntegration: false`，仅通过 preload 暴露白名单 IPC
- **本地图片预览**：注册 `media://` 协议读取任意路径图片，`img://` 协议由主进程带
  UA/Referer 代理远程缩略图（解决 http 混合内容、防盗链与 CSP 限制）
- **壁纸写入**：`SystemParametersInfo(SPI_SETDESKWALLPAPER)` 设置桌面；WinRT 用户级接口设置锁屏（免提权）
- **定时更换**：主进程 `setInterval`，并记录上次更换时间，重启后自动补齐周期

## 已知限制

- 锁屏更换仅支持 Windows；macOS / Linux 仅支持桌面壁纸
- Wallhaven、NASA 等海外图源在部分网络环境下不可达，属网络原因
- 若系统装有安全软件限制了 PowerShell 调用，壁纸写入可能失败

## 开源协议

[MIT](LICENSE) © ShiYing Contributors

壁纸版权归各图源与原作者所有，本应用仅作聚合展示，请勿用于商业用途。
