$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..\..')
$blender = $env:LEGEND_BLENDER
if (-not $blender) {
    $roots = @("$env:LOCALAPPDATA\Programs\Blender Foundation", "$env:ProgramFiles\Blender Foundation", ([Environment]::GetFolderPath('ProgramFilesX86') + '\Steam\steamapps\common\Blender'))
    $blender = Get-Command blender -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1
    if (-not $blender) {
        $blender = Get-ChildItem -LiteralPath $roots -Filter blender.exe -Recurse -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName -First 1
    }
}
if (-not $blender -or -not (Test-Path -LiteralPath $blender -PathType Leaf)) {
    throw 'Set LEGEND_BLENDER to the full path of blender.exe.'
}
Write-Output "Blender: $blender"
$env:PYTHONDONTWRITEBYTECODE = '1'
$spec = node --input-type=module -e "import { ARENA_SIZE, buildArenaMap } from './src/sim/map.ts'; import { ISO_W, ISO_H } from './src/client/sprites.ts'; console.log(JSON.stringify({tiles:Array.from(buildArenaMap(0).tiles),size:ARENA_SIZE,width:ISO_W,height:ISO_H}));"
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$layout = Join-Path ([IO.Path]::GetTempPath()) ('legend-cave7-' + [guid]::NewGuid() + '.json')
[IO.File]::WriteAllText($layout, $spec)
try {
    & $blender -b -t 8 --factory-startup --python-exit-code 1 --python (Join-Path $PSScriptRoot 'render_cave7.py') -- $layout
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    & python (Join-Path $PSScriptRoot 'bake_cave7.py') $layout
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
} finally {
    Remove-Item -LiteralPath $layout -ErrorAction SilentlyContinue
}