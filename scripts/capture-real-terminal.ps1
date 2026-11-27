$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Cap {
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Auto)] public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int w, int h, bool repaint);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
public struct RECT { public int Left, Top, Right, Bottom; }
"@

$project = "D:\Qoder\fund-insight"
$outDir = "D:\Qoder\evidence\screenshots"

function Capture-Terminal {
  param([string]$Title, [string]$Command, [string]$Output)

  $done = Join-Path $env:TEMP ("fund-insight-done-" + [guid]::NewGuid().ToString() + ".txt")
  $bat = Join-Path $env:TEMP ("fund-insight-term-" + [guid]::NewGuid().ToString() + ".cmd")
  $content = @(
    "@echo off",
    "title $Title",
    "cd /d $project",
    "call $Command",
    "echo done>$done",
    "pause >nul"
  )
  Set-Content -Path $bat -Value $content -Encoding ASCII

  $process = Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$bat`"" -PassThru
  $deadline = (Get-Date).AddSeconds(180)
  while (-not (Test-Path $done) -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
  }
  if (-not (Test-Path $done)) { throw "command timed out: $Command" }
  Start-Sleep -Seconds 1

  $handle = [IntPtr]::Zero
  $terminal = Get-Process -Name WindowsTerminal -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } |
    Select-Object -First 1
  if ($terminal) { $handle = $terminal.MainWindowHandle }
  if ($handle -eq [IntPtr]::Zero) { $handle = [Win32Cap]::FindWindow($null, $Title) }
  if ($handle -eq [IntPtr]::Zero) {
    $process.Refresh()
    $handle = $process.MainWindowHandle
  }
  if ($handle -eq [IntPtr]::Zero) { throw "window not found: $Title" }

  [Win32Cap]::ShowWindow($handle, 9) | Out-Null
  [Win32Cap]::MoveWindow($handle, 30, 30, 1180, 870, $true) | Out-Null
  [Win32Cap]::SetForegroundWindow($handle) | Out-Null
  Start-Sleep -Seconds 1

  $rect = New-Object RECT
  [Win32Cap]::GetWindowRect($handle, [ref]$rect) | Out-Null
  $width = $rect.Right - $rect.Left
  $height = $rect.Bottom - $rect.Top
  $bitmap = New-Object System.Drawing.Bitmap($width, $height)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.CopyFromScreen($rect.Left, $rect.Top, 0, 0, $bitmap.Size)
  $graphics.Dispose()
  $bitmap.Save($Output, [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()

  Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  Remove-Item $bat, $done -Force -ErrorAction SilentlyContinue
  Write-Host "captured $Output"
}

Capture-Terminal -Title "fund-insight - npm test" -Command "npm test" -Output (Join-Path $outDir "20261107_terminal_npm_test.png")
Capture-Terminal -Title "fund-insight - npm run build" -Command "npm run build" -Output (Join-Path $outDir "20261107_terminal_npm_build.png")

# Combine both real terminal windows into one evidence image.
$top = [System.Drawing.Image]::FromFile((Join-Path $outDir "20261107_terminal_npm_test.png"))
$bottom = [System.Drawing.Image]::FromFile((Join-Path $outDir "20261107_terminal_npm_build.png"))
$gap = 12
$rect1 = New-Object System.Drawing.Rectangle(30, 30, [int]($top.Width - 30), [int]($top.Height - 30))
$rect2 = New-Object System.Drawing.Rectangle(30, 30, [int]($bottom.Width - 30), [int]($bottom.Height - 30))
$cropTop = $top.Clone($rect1, $top.PixelFormat)
$cropBottom = $bottom.Clone($rect2, $bottom.PixelFormat)
$width = [int][Math]::Max($cropTop.Width, $cropBottom.Width)
$height = [int]($cropTop.Height + $cropBottom.Height + $gap)
$canvas = New-Object System.Drawing.Bitmap -ArgumentList $width, $height
$g = [System.Drawing.Graphics]::FromImage($canvas)
$g.Clear([System.Drawing.Color]::FromArgb(20, 20, 22))
$g.DrawImage($cropTop, 0, 0)
$g.DrawImage($cropBottom, 0, [int]$cropTop.Height + $gap)
$cropTop.Dispose()
$cropBottom.Dispose()
$g.Dispose()
$canvas.Save((Join-Path $outDir "20261107_terminal_test_build.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$canvas.Dispose()
$top.Dispose()
$bottom.Dispose()
Write-Host "combined evidence saved"
