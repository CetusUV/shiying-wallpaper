# 启用 Windows 聚焦（锁屏幻灯片）并触发系统推送
# 用法：右键 → 使用 PowerShell 运行（普通权限即可，无需管理员）
$ErrorActionPreference = 'Stop'

$cdm = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'

Write-Host '=== 修复前 ==='
Get-ItemProperty -Path $cdm |
  Select-Object RotatingLockScreenEnabled, SlideshowEnabled, 'SubscribedContent-338389Enabled' |
  Format-List

# 打开聚焦/幻灯片相关开关
$values = @{
  'RotatingLockScreenEnabled'         = 1
  'RotatingLockScreenOverlayEnabled'  = 1
  'SlideshowEnabled'                  = 1
  'SubscribedContent-338389Enabled'   = 1
  'SubscribedContent-338387Enabled'   = 1
  'SubscribedContent-338388Enabled'   = 1
}
foreach ($name in $values.Keys) {
  New-ItemProperty -Path $cdm -Name $name -Value $values[$name] -PropertyType DWord -Force | Out-Null
}

# 如果锁屏被策略固定成某张图，清掉让它回到聚焦
$csp = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\PersonalizationCSP'
if (Test-Path $csp) {
  Remove-ItemProperty -Path $csp -Name 'LockScreenImagePath','LockScreenImageUrl','LockScreenImageStatus' -Force -ErrorAction SilentlyContinue
  Write-Host '已清除旧锁屏策略（如提示拒绝访问，请先在应用中完成一次性授权）'
}

# 触发聚焦内容刷新
try {
  Start-Process 'ms-settings:personalization-lock-screen'
} catch {
  Write-Host '请手动打开：设置 → 个性化 → 锁屏界面 → 背景选「Windows 聚焦」'
}

Write-Host '=== 修复后 ==='
Get-ItemProperty -Path $cdm |
  Select-Object RotatingLockScreenEnabled, SlideshowEnabled, 'SubscribedContent-338389Enabled' |
  Format-List
Write-Host ''
Write-Host '完成。聚焦图片由微软服务器按网络推送，通常几分钟到几小时内会出现；'
Write-Host '可锁屏/解锁几次或连接网络后等待。之后在拾影壁纸里点「Windows 聚焦」即可读到图。'
