$ErrorActionPreference = 'Stop'

$pluginDir = Split-Path -Parent $PSCommandPath
& node (Join-Path $pluginDir 'scripts\sync-kernel-recurrence.js')
if ($LASTEXITCODE -ne 0) { throw 'Kernel recurrence bundle generation failed' }
$output = Join-Path $pluginDir 'package.zip'
$pluginJson = Join-Path $pluginDir 'plugin.json'
$pluginName = (Get-Content -Raw -Encoding UTF8 -LiteralPath $pluginJson | ConvertFrom-Json).name
if ([string]::IsNullOrWhiteSpace($pluginName)) { throw 'plugin.json name missing' }

$tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ('plugin_build_' + [System.Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempDir | Out-Null

function Resolve-TaskHorizonManifestScriptPaths {
    param(
        [Parameter(Mandatory = $true)][string]$ManifestPath,
        [Parameter(Mandatory = $true)][string]$SourceRoot
    )

    $manifest = Get-Content -Raw -Encoding UTF8 -LiteralPath $ManifestPath | ConvertFrom-Json
    $scripts = @($manifest.scripts)
    if (-not $scripts.Count) {
        throw 'src/task-horizon/manifest.main.json scripts missing'
    }

    $resolvedRoot = (Resolve-Path -LiteralPath $SourceRoot).Path
    $resolvedFiles = New-Object System.Collections.Generic.List[string]
    foreach ($item in $scripts) {
        $raw = [string]$item
        if ([string]::IsNullOrWhiteSpace($raw)) { continue }
        $normalized = ($raw -replace '\\', '/').Trim()
        if ([string]::IsNullOrWhiteSpace($normalized)) { continue }
        $segments = $normalized.Split('/', [System.StringSplitOptions]::RemoveEmptyEntries)
        if (-not $segments.Length) { continue }
        if ($segments -contains '.' -or $segments -contains '..') {
            throw "Invalid src/task-horizon manifest script path: $raw"
        }
        $candidate = Join-Path $SourceRoot ($segments -join [System.IO.Path]::DirectorySeparatorChar)
        if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
            throw "Missing src/task-horizon manifest script: $raw"
        }
        $resolvedCandidate = (Resolve-Path -LiteralPath $candidate).Path
        if (-not $resolvedCandidate.StartsWith($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "Manifest script escaped src/task-horizon root: $raw"
        }
        $resolvedFiles.Add($resolvedCandidate)
    }

    if (-not $resolvedFiles.Count) {
        throw 'src/task-horizon/manifest.main.json scripts empty after normalization'
    }

    return $resolvedFiles
}

function Build-TaskHorizonMainFromManifest {
    param(
        [Parameter(Mandatory = $true)][string]$TempPluginDir
    )

    $sourceRoot = Join-Path $TempPluginDir 'src\task-horizon'
    $manifestPath = Join-Path $sourceRoot 'manifest.main.json'
    if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
        return
    }

    $builder = New-Object System.Text.StringBuilder
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $scriptPaths = Resolve-TaskHorizonManifestScriptPaths -ManifestPath $manifestPath -SourceRoot $sourceRoot
    $resolvedRoot = (Resolve-Path -LiteralPath $sourceRoot).Path.TrimEnd('\', '/')
    foreach ($scriptPath in $scriptPaths) {
        $relativePath = $scriptPath.Substring($resolvedRoot.Length).TrimStart('\', '/').Replace('\', '/')
        $null = $builder.AppendLine("/* task-horizon build: begin $relativePath */")
        $null = $builder.AppendLine((Get-Content -Raw -Encoding UTF8 -LiteralPath $scriptPath))
        $null = $builder.AppendLine()
        $null = $builder.AppendLine("/* task-horizon build: end $relativePath */")
        $null = $builder.AppendLine()
    }

    $code = $builder.ToString()
    $exportKeys = @([regex]::Matches($code, '(?:window|globalThis)\.([A-Za-z0-9_]+)\s*=(?!=)') |
        ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
    $exportsJson = ConvertTo-Json -InputObject $exportKeys -Compress
    [System.IO.File]::WriteAllText((Join-Path $TempPluginDir 'task.js'), "globalThis.__taskHorizonExplicitWindowExportKeys = $exportsJson;`n$code", $utf8NoBom)

    $resolvedSource = (Resolve-Path -LiteralPath $sourceRoot).Path
    $expectedSource = Join-Path (Resolve-Path -LiteralPath $TempPluginDir).Path 'src\task-horizon'
    if ($resolvedSource -ne $expectedSource) { throw "Unexpected build source directory: $resolvedSource" }
    Remove-Item -LiteralPath $resolvedSource -Recurse -Force
}

try {
    $excludePaths = @(
        '.git',
        '.gitignore',
        '.impeccable.md',
        '.codex-tmp',
        '.github',
        '.history',
        '.idea',
        '.vscode',
        '.playwright-cli',
        'output',
        'scripts',
        '.DS_Store',
        'node_modules',
        'docs',
        'GUIDE_zh_CN.md',
        'REPRO_SYNC.md',
        'PRODUCT.md',
        'CHANGELOG.md',
        'LICENSE',
        'package.zip',
        'build.sh',
        'build.bat',
        'build.ps1',
        '.hotreload'
    )

    Get-ChildItem -Path $pluginDir -Exclude $excludePaths | Copy-Item -Destination $tempDir -Recurse -Force
    Build-TaskHorizonMainFromManifest -TempPluginDir $tempDir
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $xlsxPath = Join-Path $tempDir 'src\vendor\xlsx.full.min.js'
    $zipPath = Join-Path $tempDir 'src\vendor\jszip.min.js'
    $xlsx = [System.IO.File]::ReadAllText($xlsxPath)
    $zip = [System.IO.File]::ReadAllText($zipPath)
    # Keep browser exports private without adding or renaming package entries.
    [System.IO.File]::WriteAllText($xlsxPath, "((exports, module, require, window) => {`n$xlsx`nglobalThis.__taskHorizonXlsxRuntime = exports;`n})({});`n", $utf8NoBom)
    [System.IO.File]::WriteAllText($zipPath, "((module) => {`nconst exports = module.exports;`n$zip`nglobalThis.__taskHorizonZipRuntime = module.exports;`n})({ exports: {} });`n", $utf8NoBom)

    Get-ChildItem -Path $tempDir -Filter '*.zip' -File -ErrorAction SilentlyContinue | ForEach-Object {
        try { Remove-Item -LiteralPath $_.FullName -Force } catch {}
    }

    # ZIP 时间戳不含时区；使用 Kind=Unspecified 的中国本地时间，避免 LastWriteTime 再做一次 UTC+8 转换。
    $chinaTime = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(8)).DateTime
    Get-ChildItem -Path $tempDir -Recurse -File | ForEach-Object {
        try { $_.LastWriteTime = $chinaTime } catch {}
        try { $_.CreationTime = $chinaTime } catch {}
    }

    if (Test-Path -LiteralPath $output) {
        Remove-Item -LiteralPath $output -Force
    }

    # Use Python's ZIP writer so every archive entry uses the ZIP-required `/`
    # separator. Windows PowerShell/.NET Framework can emit `\` here.
    $python = Get-Command python -ErrorAction SilentlyContinue
    if (-not $python) { $python = Get-Command python3 -ErrorAction SilentlyContinue }
    if (-not $python) { throw 'Python 3 is required to build package.zip with POSIX entry paths' }
    $zipScript = @'
import os
import sys
import zipfile

source, output = sys.argv[1:]
with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for root, directories, files in os.walk(source):
        directories.sort()
        files.sort()
        for name in files:
            path = os.path.join(root, name)
            relative = os.path.relpath(path, source).replace(os.sep, '/')
            archive.write(path, relative)
'@
    & $python.Source -c $zipScript $tempDir $output
    if ($LASTEXITCODE -ne 0) { throw 'Python ZIP packaging failed' }

    Write-Host ("Pack success: {0}" -f $output)
} finally {
    if (Test-Path -LiteralPath $tempDir) {
        $resolvedTempDir = (Resolve-Path -LiteralPath $tempDir).Path
        $expectedTempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd('\', '/')
        if ([System.IO.Path]::GetDirectoryName($resolvedTempDir) -ne $expectedTempRoot) {
            throw "Unexpected build staging directory: $resolvedTempDir"
        }
        Remove-Item -LiteralPath $resolvedTempDir -Recurse -Force
    }
}
