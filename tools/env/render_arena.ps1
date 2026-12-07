param([int]$Chapter = 7,[switch]$Front,[switch]$WallsOnly)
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
$env:LEGEND_ARENA_CHAPTER = "$Chapter"
$spec = node --input-type=module -e "import { ARENA_SIZE, buildArenaMap } from './src/sim/map.ts'; import { ISO_W, ISO_H } from './src/client/sprites.ts'; import { ARENA_ART_SETTINGS } from './src/client/arena-art-data.ts'; const stage=Number(process.env.LEGEND_ARENA_CHAPTER); const art=ARENA_ART_SETTINGS[stage]; if (!art) throw Error('Missing arena settings for '+stage); console.log(JSON.stringify({art,stage,tiles:Array.from(buildArenaMap(0).tiles),size:ARENA_SIZE,width:ISO_W,height:ISO_H}));"
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$layout = Join-Path ([IO.Path]::GetTempPath()) ('legend-arena-' + [guid]::NewGuid() + '.json')
[IO.File]::WriteAllText($layout, $spec)
try {
    $mode = @()
    if ($Front -and $WallsOnly) { throw 'Choose a single render scope.' }
    if ($Front) { $mode = @('--front') }
    if ($WallsOnly) { $mode = @('--walls-only') }
    & $blender -b -t 8 --factory-startup --python-exit-code 1 --python (Join-Path $PSScriptRoot 'render_arena.py') -- @mode $layout
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    if ($Front) { return }
    $whole = [IO.Path]::ChangeExtension($layout,'.wall')
    if (Test-Path -LiteralPath $whole) {
        & python (Join-Path $PSScriptRoot 'slice_arena_walls.py') $whole
        if ($LASTEXITCODE) { exit $LASTEXITCODE }
    }
    if ($WallsOnly) { return }
    & python (Join-Path $PSScriptRoot 'bake_arena.py') $layout
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
} finally {
    Remove-Item -LiteralPath $layout -ErrorAction SilentlyContinue
}
