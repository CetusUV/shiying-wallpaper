'use strict';

/**
 * 壁纸设置模块
 * Windows：桌面走 SystemParametersInfo，锁屏走 PersonalizationCSP 注册表（需要提权）
 * macOS / Linux：提供桌面壁纸支持，锁屏不支持时返回明确提示
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app } = require('electron');

const STYLE_CODE = {
  fill: 10, // 填充
  fit: 6, // 适应
  stretch: 2, // 拉伸
  center: 0, // 居中
  tile: 0, // 平铺
  span: 22, // 跨区
};

const LOCK_KEY = 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\PersonalizationCSP';
const LOCK_TASK_NAME = 'ShiyingWallpaperLockHelper';
const LOCK_HELPER_DIR = 'C:\\ProgramData\\ShiyingWallpaper';
const LOCK_AGENT_STATUS = path.join(LOCK_HELPER_DIR, 'lock-agent-status.txt');
const LOCK_AGENT_RESULT = path.join(LOCK_HELPER_DIR, 'lock-agent-result.txt');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function run(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout: 30000, ...options }, (err, stdout, stderr) => {
      if (err) {
        err.message = `${err.message}\n${stderr || ''}`.trim();
        return reject(err);
      }
      resolve(String(stdout || '').trim());
    });
  });
}

function tmpScript(name, content, withBom = false) {
  const dir = path.join(os.tmpdir(), 'shiying-wallpaper');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  const body = Buffer.from(content, 'utf8');
  fs.writeFileSync(file, withBom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body);
  return file;
}

/* --------------------------------- Windows -------------------------------- */

const DESKTOP_SCRIPT = `
param([string]$ImagePath, [string]$StyleValue, [string]$TileValue)
$ErrorActionPreference = 'Stop'
$key = 'HKCU:\\Control Panel\\Desktop'
Set-ItemProperty -Path $key -Name 'WallpaperStyle' -Value $StyleValue -Type String -Force
Set-ItemProperty -Path $key -Name 'TileWallpaper' -Value $TileValue -Type String -Force
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class ShiyWall { [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni); }'
$result = [ShiyWall]::SystemParametersInfo(20, 0, $ImagePath, 3)
if ($result -eq 0) { throw 'SystemParametersInfo 调用失败' }
Write-Output 'ok'
`;

async function setDesktopWindows(imagePath, style = 'fill') {
  const styleValue = STYLE_CODE[style] ?? STYLE_CODE.fill;
  const script = tmpScript('set-desktop.ps1', DESKTOP_SCRIPT);
  let out = '';
  try {
    out = await run('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      script,
      imagePath,
      String(styleValue),
      style === 'tile' ? '1' : '0',
    ]);
  } catch (err) {
    console.error('[wallpaper] 设置桌面失败:', err.message);
    throw new Error('设置桌面壁纸失败，请检查系统权限或安全软件是否拦截了系统调用');
  }
  if (!/ok/i.test(out)) throw new Error('设置桌面壁纸失败，请稍后重试');
  return true;
}

/* ------------------------------- 锁屏（Windows） ------------------------------ */

const LOCK_SCRIPT = `
$ErrorActionPreference = 'Stop'
try {
  $img = '__IMG_PATH__'
  $key = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\PersonalizationCSP'
  if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
  Set-ItemProperty -Path $key -Name 'LockScreenImagePath' -Value $img -Type String -Force
  Set-ItemProperty -Path $key -Name 'LockScreenImageUrl' -Value $img -Type String -Force
  Set-ItemProperty -Path $key -Name 'LockScreenImageStatus' -Value 1 -Type DWord -Force
  exit 0
} catch {
  $_ | Out-File (Join-Path $env:TEMP 'shiying-lock-error.txt') -Encoding utf8
  exit 1
}
`;

/** 在 PowerShell 内部比对注册表值，只输出 ASCII，规避中文路径的编码问题 */
function verifyLockScript(expected) {
  return `
$ErrorActionPreference = 'Stop'
$expected = '${String(expected).replace(/'/g, "''")}'
try {
  $v = (Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\PersonalizationCSP' -Name 'LockScreenImagePath').LockScreenImagePath
} catch { $v = '' }
if ($v -eq $expected) { Write-Output 'LOCK_OK' } else { Write-Output 'LOCK_MISMATCH' }
`;
}

async function verifyLock(imagePath) {
  const verifyPath = tmpScript('verify-lock.ps1', verifyLockScript(imagePath), true);
  try {
    const out = await run('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      verifyPath,
    ]);
    return /LOCK_OK/.test(out);
  } catch (err) {
    console.error('[wallpaper] 校验执行失败:', err.message);
    return false;
  }
}

async function pollLockVerify(imagePath, attempts = 14, interval = 600) {
  for (let i = 0; i < attempts; i++) {
    if (await verifyLock(imagePath)) return true;
    await sleep(interval);
  }
  return false;
}

/** 后台提权助手是否正在运行（心跳文件 12 秒内更新视为存活） */
function hasLockAgent() {
  try {
    const st = fs.statSync(LOCK_AGENT_STATUS);
    return Date.now() - st.mtimeMs < 12000;
  } catch {
    return false;
  }
}

/** 旧版计划任务助手是否仍存在（兼容升级用户） */
async function hasLegacyTask() {
  try {
    await run('schtasks.exe', ['/Query', '/TN', LOCK_TASK_NAME]);
    return true;
  } catch {
    return false;
  }
}

/** 是否已安装免弹窗的锁屏助手（后台助手优先，旧计划任务兜底） */
async function hasLockHelper() {
  return hasLockAgent() || (await hasLegacyTask());
}

/** 写入待应用的图片路径（后台助手 / 计划任务都会读取它） */
function writePendingLock(imagePath, withToken = false) {
  const dir = path.join(os.tmpdir(), 'shiying-wallpaper');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'pending-lock.txt');
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = withToken ? `${token}|${imagePath}` : imagePath;
  fs.writeFileSync(file, '\ufeff' + payload, 'utf8');
  return { file, token };
}

/** 通过后台提权助手静默应用锁屏（无任何弹窗） */
async function setLockViaAgent(imagePath) {
  const { token } = writePendingLock(imagePath, true);
  for (let i = 0; i < 18; i++) {
    try {
      const result = fs.readFileSync(LOCK_AGENT_RESULT, 'utf8').trim();
      if (result.includes(`FAIL ${token}`)) {
        throw new Error(`锁屏助手写入失败：${result}`);
      }
      if (result.includes(`OK ${token}`) && (await verifyLock(imagePath))) {
        return true;
      }
    } catch (err) {
      if (String(err.message).startsWith('锁屏助手写入失败')) throw err;
    }
    if (await verifyLock(imagePath)) return true;
    await sleep(500);
  }
  throw new Error('锁屏助手执行超时，请稍后重试');
}

/** 兼容旧版计划任务助手 */
async function setLockViaLegacyTask(imagePath) {
  writePendingLock(imagePath, false);
  try {
    await run('schtasks.exe', ['/Run', '/TN', LOCK_TASK_NAME]);
  } catch (err) {
    console.warn('[wallpaper] 计划任务触发失败:', err.message);
  }
  const ok = await pollLockVerify(imagePath);
  if (!ok) throw new Error('锁屏助手执行超时，请稍后重试');
  return true;
}

/** 通过免弹窗助手应用锁屏（无任何弹窗） */
async function setLockViaHelper(imagePath) {
  if (hasLockAgent()) return setLockViaAgent(imagePath);
  return setLockViaLegacyTask(imagePath);
}

/** 旧路径：每次通过 UAC 弹窗提权（一次性兜底） */
async function setLockWithUAC(imagePath) {
  const script = LOCK_SCRIPT.replace('__IMG_PATH__', imagePath.replace(/'/g, "''"));
  const scriptPath = tmpScript('set-lock.ps1', script, true);
  const argList = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath]
    .map((arg) => `'${String(arg).replace(/'/g, "''")}'`)
    .join(',');
  const out = await run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `$p = Start-Process -FilePath 'powershell.exe' -ArgumentList @(${argList}) -Verb RunAs -Wait -PassThru; Write-Output ('EXIT=' + $p.ExitCode)`,
    ],
    { timeout: 150000 }
  );
  if (!/EXIT=0/.test(out)) {
    throw new Error('锁屏壁纸写入失败：管理员脚本执行出错，详情见 TEMP\\shiying-lock-error.txt');
  }
  if (!(await pollLockVerify(imagePath, 6, 400))) {
    const e = new Error('锁屏壁纸已写入但校验未通过，请在锁屏后确认实际效果');
    e.code = 'LOCK_DENIED';
    throw e;
  }
  return true;
}

/** 后台提权助手：常驻监听 pending-lock.txt，写入 HKLM 锁屏注册表 */
const LOCK_AGENT_SCRIPT = `
$ErrorActionPreference = 'Stop'
$dir = '${LOCK_HELPER_DIR}'
$status = Join-Path $dir 'lock-agent-status.txt'
$result = Join-Path $dir 'lock-agent-result.txt'
$pending = Join-Path $env:TEMP 'shiying-wallpaper\\pending-lock.txt'
$key = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\PersonalizationCSP'
$lastToken = ''
while ($true) {
  try {
    Set-Content -Path $status -Value ('ALIVE ' + (Get-Date -Format o)) -Encoding UTF8
    if (Test-Path $pending) {
      $raw = (Get-Content $pending -Raw)
      if ($raw) {
        $raw = $raw.Trim([char]0xFEFF, [char]13, [char]10, [char]32)
        $sep = $raw.IndexOf('|')
        if ($sep -gt 0) {
          $token = $raw.Substring(0, $sep)
          $img = $raw.Substring($sep + 1)
          if ($token -ne $lastToken) {
            $lastToken = $token
            if ($img -and (Test-Path $img)) {
              if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
              Set-ItemProperty -Path $key -Name 'LockScreenImagePath' -Value $img -Type String -Force
              Set-ItemProperty -Path $key -Name 'LockScreenImageUrl' -Value $img -Type String -Force
              Set-ItemProperty -Path $key -Name 'LockScreenImageStatus' -Value 1 -Type DWord -Force
              Set-Content -Path $result -Value ('OK ' + $token) -Encoding UTF8
            } else {
              Set-Content -Path $result -Value ('FAIL ' + $token + ' image-not-found') -Encoding UTF8
            }
          }
        }
      }
    }
  } catch {
    Set-Content -Path $result -Value ('FAIL ' + $lastToken + ' ' + $_.Exception.Message) -Encoding UTF8
  }
  Start-Sleep -Milliseconds 700
}
`;

/**
 * 一次性安装免弹窗锁屏助手（需要一次 UAC）。
 * 采用常驻提权进程代替计划任务：部分安全软件 / 管控策略会拦截
 * Register-ScheduledTask 与 schtasks.exe，导致助手始终创建失败。
 */
async function installLockHelper() {
  const agentTmp = tmpScript('lock-agent.ps1', LOCK_AGENT_SCRIPT, true);
  const setupScript = `
$ErrorActionPreference = 'Stop'
try {
  $dir = '${LOCK_HELPER_DIR}'
  New-Item -ItemType Directory -Path $dir -Force | Out-Null
  Copy-Item '${agentTmp.replace(/'/g, "''")}' (Join-Path $dir 'lock-agent.ps1') -Force
  Remove-Item (Join-Path $dir 'lock-agent-status.txt') -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $dir 'lock-agent-result.txt') -Force -ErrorAction SilentlyContinue
  $p = Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
    '-File', 'C:\\ProgramData\\ShiyingWallpaper\\lock-agent.ps1'
  ) -PassThru
  Write-Output ('AGENT_PID=' + $p.Id)
  Write-Output 'SETUP_OK'
  exit 0
} catch {
  $_ | Out-File (Join-Path $env:TEMP 'shiying-lock-setup-error.txt') -Encoding utf8
  Write-Output 'SETUP_FAIL'
  exit 1
}
`;
  const setupPath = tmpScript('setup-lock-helper.ps1', setupScript, true);

  const out = await run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      setupPath,
    ],
    { timeout: 150000 }
  );
  if (!/SETUP_OK/.test(out)) {
    console.error('[wallpaper] 助手安装失败:', out || '(无输出)');
    throw new Error('锁屏助手安装失败：请在 UAC 弹窗中点「是」，或以管理员身份运行应用后重试');
  }
  for (let i = 0; i < 20; i++) {
    if (hasLockAgent()) return true;
    await sleep(500);
  }
  throw new Error(
    '锁屏助手启动失败：后台进程未能就绪，请查看 TEMP\\shiying-lock-setup-error.txt'
  );
}

/* ---------------- 免提权方案：WinRT 用户级锁屏 API（拾光同款） ---------------- */

const LOCK_COPY_DIR = path.join(app.getPath('userData'), 'cache');

/** WinRT 要求每次设置用不同的文件名，所以复制成带时间戳的新文件 */
function uniqueLockCopy(imagePath) {
  fs.mkdirSync(LOCK_COPY_DIR, { recursive: true });
  const ext = path.extname(imagePath) || '.jpg';
  const dest = path.join(
    LOCK_COPY_DIR,
    `lock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`
  );
  fs.copyFileSync(imagePath, dest);
  return dest;
}

/**
 * 通过普通权限 PowerShell 调用 WinRT：
 * Windows.System.UserProfile.LockScreen.SetImageFileAsync(StorageFile)
 * 实测 Win32 进程可直接调用，无需 UAC / 计划任务 / HKLM 写入。
 */
async function setLockViaWinRT(imagePath) {
  const copy = uniqueLockCopy(imagePath);
  const script = `
$ErrorActionPreference = 'Stop'
try {
  [System.Reflection.Assembly]::LoadFrom('C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\System.Runtime.WindowsRuntime.dll') | Out-Null
  $methods = [System.WindowsRuntimeSystemExtensions].GetMethods()
  $asTaskAction = $methods | Where-Object { $_.Name -eq 'AsTask' -and -not $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
  $sfType = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $astaskGeneric = $methods | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' } | Select-Object -First 1
  $fileOp = $sfType::GetFileFromPathAsync('${copy.replace(/'/g, "''")}')
  $task = $astaskGeneric.MakeGenericMethod($sfType).Invoke($null, @($fileOp))
  $task.Wait()
  $file = $task.Result
  $lockType = [Windows.System.UserProfile.LockScreen, Windows.System.UserProfile, ContentType = WindowsRuntime]
  $task2 = $asTaskAction.Invoke($null, @($lockType::SetImageFileAsync($file)))
  $task2.Wait()
  Write-Output 'LOCK_OK'
} catch {
  $_ | Out-File (Join-Path $env:TEMP 'shiying-lock-winrt-error.txt') -Encoding utf8
  Write-Output 'LOCK_FAIL'
}
`;
  const scriptPath = tmpScript('set-lock-winrt.ps1', script, true);
  const out = await run(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    { timeout: 30000 }
  );
  if (!/LOCK_OK/.test(out)) {
    throw new Error('免提权锁屏接口调用失败，详情见 TEMP\\shiying-lock-winrt-error.txt');
  }
  return true;
}

/** 旧版本写入的 HKLM PersonalizationCSP 是设备策略，会阻止用户级 API 生效 */
async function hasCspPolicy() {
  const script = `
try {
  $v = (Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\PersonalizationCSP' -Name 'LockScreenImagePath' -ErrorAction Stop).LockScreenImagePath
  if ($v) { Write-Output 'CSP_YES' } else { Write-Output 'CSP_NO' }
} catch { Write-Output 'CSP_NO' }
`;
  const scriptPath = tmpScript('check-lock-policy.ps1', script, true);
  try {
    const out = await run('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath,
    ]);
    return /CSP_YES/.test(out);
  } catch {
    return false;
  }
}

/** 一次性 UAC 清除旧的设备策略，之后锁屏全部走免提权接口 */
async function clearCspPolicy() {
  const script = `
$ErrorActionPreference = 'Stop'
try {
  $key = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\PersonalizationCSP'
  Remove-ItemProperty -Path $key -Name 'LockScreenImagePath','LockScreenImageUrl','LockScreenImageStatus' -Force -ErrorAction SilentlyContinue
  Write-Output 'CSP_CLEARED'
  exit 0
} catch {
  $_ | Out-File (Join-Path $env:TEMP 'shiying-lock-policy-error.txt') -Encoding utf8
  Write-Output 'CSP_FAIL'
  exit 1
}
`;
  const scriptPath = tmpScript('clear-lock-policy.ps1', script, true);
  const argList = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath]
    .map((arg) => `'${String(arg).replace(/'/g, "''")}'`)
    .join(',');
  const out = await run(
    'powershell.exe',
    [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      `$p = Start-Process -FilePath 'powershell.exe' -ArgumentList @(${argList}) -Verb RunAs -Wait -PassThru; Write-Output ('EXIT=' + $p.ExitCode)`,
    ],
    { timeout: 150000 }
  );
  if (!/EXIT=0/.test(out)) {
    throw new Error('清除旧锁屏策略失败：请在 UAC 弹窗中点「是」');
  }
  if (await hasCspPolicy()) throw new Error('旧锁屏策略仍未清除，请检查安全软件');
  return true;
}

/**
 * 设置锁屏壁纸。
 * 优先：免提权 WinRT 用户级 API（拾光同款）→ 清除旧策略后重试 → 旧 UAC 兜底。
 */
async function setLockWindows(imagePath) {
  // 1) 旧版本写下的 HKLM 策略会锁死锁屏，必须先一次性清除
  if (await hasCspPolicy()) {
    const e = new Error('检测到旧版锁屏策略，需要一次性清除');
    e.code = 'LOCK_NEEDS_ELEVATION';
    e.reason = 'CSP_POLICY';
    throw e;
  }

  // 2) 与拾光相同的用户级系统接口，无需任何提权
  try {
    await setLockViaWinRT(imagePath);
    return true;
  } catch (err) {
    console.warn('[wallpaper] WinRT 锁屏接口失败:', err.message);
  }

  // 3) 最后兜底：管理员直写注册表
  try {
    const script = LOCK_SCRIPT.replace('__IMG_PATH__', imagePath.replace(/'/g, "''"));
    const scriptPath = tmpScript('set-lock.ps1', script, true);
    const out = await run('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath,
    ]);
    if (/ok/i.test(out) && (await verifyLock(imagePath))) return true;
  } catch (err) {
    console.warn('[wallpaper] 管理员直写锁屏失败:', String(err.message).split('\n')[0]);
  }

  const e = new Error('设置锁屏壁纸需要管理员权限');
  e.code = 'LOCK_NEEDS_ELEVATION';
  throw e;
}

/* ------------------------------ macOS / Linux ----------------------------- */

async function setDesktopUnix(imagePath) {
  if (process.platform === 'darwin') {
    const script = `tell application "System Events" to set picture of every desktop to POSIX file "${imagePath}"`;
    await run('osascript', ['-e', script]);
    return true;
  }
  await run('gsettings', [
    'set',
    'org.gnome.desktop.background',
    'picture-uri',
    `file://${imagePath}`,
  ]);
  try {
    await run('gsettings', [
      'set',
      'org.gnome.desktop.background',
      'picture-uri-dark',
      `file://${imagePath}`,
    ]);
  } catch {
    /* 老版本 GNOME 没有该键 */
  }
  return true;
}

/* --------------------------------- 对外接口 -------------------------------- */

async function setDesktop(imagePath, style = 'fill') {
  if (!fs.existsSync(imagePath)) throw new Error('壁纸文件不存在');
  if (process.platform === 'win32') return setDesktopWindows(imagePath, style);
  return setDesktopUnix(imagePath);
}

async function setLock(imagePath) {
  if (!fs.existsSync(imagePath)) throw new Error('壁纸文件不存在');
  if (process.platform !== 'win32') {
    const err = new Error('当前系统暂不支持自动更换锁屏壁纸');
    err.code = 'UNSUPPORTED';
    throw err;
  }
  return setLockWindows(imagePath);
}

module.exports = {
  setDesktop,
  setLock,
  setLockWithUAC,
  installLockHelper,
  hasLockHelper,
  clearCspPolicy,
  STYLE_CODE,
};
