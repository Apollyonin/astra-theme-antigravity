$ErrorActionPreference = 'Continue'
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

$root = Split-Path -Parent $PSScriptRoot
$clips = Join-Path $root 'public\clips'
$textures = Join-Path $root 'public\textures'
$scratch = 'C:\Users\Administrator\.gemini\antigravity\brain\5597632d-7760-4f76-bfbc-bfe60b80522d\scratch'
New-Item -ItemType Directory -Force $clips, $textures, $scratch | Out-Null

$dpSrc = Join-Path $root '2026-12-09 12-01-10.mkv'
$prSrc = Join-Path $root '2026-12-09 12-03-10.mkv'

function Encode-Clip($src, $ss, $t, $vf, $out) {
  & ffmpeg -y -ss $ss -t $t -i $src -vf $vf -c:v libx264 -crf 8 -preset medium -pix_fmt yuv420p -an -movflags +faststart $out 2>$null
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed for $out" }
}

function Save-Still($src, $ss, $vf, $out) {
  & ffmpeg -y -ss $ss -i $src -frames:v 1 -vf $vf -q:v 1 $out 2>$null
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg still failed for $out" }
}

# 1. Focus 1: Tight native-2K crops around composer + unified bottom tray + popovers (zero downscale blur)
$dpJobs = @(
  @{ name = 'real_dp_1'; ss = 14.2; t = 3.6; still = 16.0 },
  @{ name = 'real_dp_2'; ss = 19.8; t = 4.2; still = 22.0 },
  @{ name = 'real_dp_3'; ss = 26.2; t = 3.2; still = 27.6 },
  @{ name = 'real_dp_4'; ss = 30.2; t = 3.0; still = 31.2 },
  @{ name = 'real_dp_5'; ss = 34.0; t = 3.2; still = 35.4 },
  @{ name = 'real_dp_6'; ss = 38.0; t = 2.8; still = 39.2 }
)
foreach ($j in $dpJobs) {
  Encode-Clip $dpSrc $j.ss $j.t "fps=30,crop=1280:720:740:690" (Join-Path $clips "$($j.name).mp4")
  Save-Still $dpSrc $j.still "crop=1280:720:740:690" (Join-Path $textures "$($j.name).jpg")
}

# Full-res 2560x1440 cycle + 1:1 native-pixel zoom crops (ZERO upscaling/downscaling loss)
Encode-Clip $dpSrc 14.2 26.6 "setpts=PTS/2.6,fps=30" (Join-Path $clips "real_dp_cycle.mp4")
Encode-Clip $dpSrc 14.2 26.6 "setpts=PTS/2.6,fps=30,crop=1060:440:860:940" (Join-Path $clips "real_dp_zoom.mp4")
Encode-Clip $dpSrc 14.2 26.6 "setpts=PTS/2.6,fps=30,crop=980:160:900:1218" (Join-Path $clips "real_dp_bar.mp4")

# 2. Focus 2: Obsidian Prism (2112x1188 native-2K tight crop keeping full Home Studio + composer + pets unclipped)
$prJobs = @(
  @{ name = 'real_prism_1'; ss = 12.5; t = 3.2; pts = 1.0;  still = 14.5 },
  @{ name = 'real_prism_2'; ss = 16.2; t = 2.4; pts = 1.35; still = 17.2 },
  @{ name = 'real_prism_3'; ss = 19.8; t = 1.4; pts = 2.0;  still = 20.6 },
  @{ name = 'real_prism_4'; ss = 21.6; t = 1.2; pts = 2.0;  still = 22.2 },
  @{ name = 'real_prism_5'; ss = 23.0; t = 1.2; pts = 2.0;  still = 23.5 },
  @{ name = 'real_prism_6'; ss = 24.5; t = 1.3; pts = 2.0;  still = 25.0 }
)
foreach ($j in $prJobs) {
  $vf = if ($j.pts -eq 1.0) { "fps=30,crop=2112:1188:340:182" } else { "setpts=$($j.pts)*PTS,fps=30,crop=2112:1188:340:182" }
  Encode-Clip $prSrc $j.ss $j.t $vf (Join-Path $clips "$($j.name).mp4")
  Save-Still $prSrc $j.still "crop=2112:1188:340:182" (Join-Path $textures "$($j.name).jpg")
}

Save-Still $prSrc 54.0 "crop=2112:1188:448:180" (Join-Path $textures "real_prism_dock.jpg")
Save-Still $prSrc 8.0  "crop=1600:900:540:530" (Join-Path $textures "real_prism_picker.jpg")

# Full native 2560x1440 Obsidian Prism cycle (Periodic Picker -> Prism Dock -> 6-Phase Home Studio)
$fc = "[0:v]trim=start=6.6:duration=3.3,setpts=(PTS-STARTPTS)/1.5,fps=30[v0];" +
      "[0:v]trim=start=51.0:duration=6.0,setpts=(PTS-STARTPTS)/2.0,fps=30[v1];" +
      "[0:v]trim=start=14.8:duration=11.0,setpts=(PTS-STARTPTS)/2.2,fps=30[v2];" +
      "[v0][v1][v2]concat=n=3:v=1:a=0[outv]"
& ffmpeg -y -i $prSrc -filter_complex $fc -map "[outv]" -c:v libx264 -crf 8 -preset medium -pix_fmt yuv420p -an -movflags +faststart (Join-Path $clips "real_prism_cycle.mp4") 2>$null
if ($LASTEXITCODE -ne 0) { throw "ffmpeg concat failed for real_prism_cycle.mp4" }

Write-Host "=== EXTRACTED NATIVE-2K CLIP COUNTS ==="
foreach ($f in (Get-ChildItem $clips -Filter 'real_*.mp4' | Sort-Object Name)) {
  $meta = & ffprobe -v error -select_streams v:0 -show_entries stream=width,height,nb_frames,duration -of csv=p=0 $f.FullName
  Write-Host ("{0,-22} {1}" -f $f.Name, $meta)
}

& ffmpeg -y -ss 3.0 -i (Join-Path $clips "real_dp_zoom.mp4") -frames:v 1 -q:v 1 (Join-Path $scratch "spot_dp_zoom_2k.jpg") 2>$null
& ffmpeg -y -ss 3.0 -i (Join-Path $clips "real_dp_bar.mp4")  -frames:v 1 -q:v 1 (Join-Path $scratch "spot_dp_bar_2k.jpg") 2>$null
Write-Host "[done] All native-2K clips & stills extracted."
