$ErrorActionPreference = 'Continue'
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

$root = Split-Path -Parent $PSScriptRoot
$clips = Join-Path $root 'public\clips'
$textures = Join-Path $root 'public\textures'
$scratch = 'C:\Users\Administrator\.gemini\antigravity\brain\5597632d-7760-4f76-bfbc-bfe60b80522d\scratch'
New-Item -ItemType Directory -Force $clips, $textures, $scratch | Out-Null

# 1. Remove ALL previously self-recorded v2_* assets
Remove-Item -Path (Join-Path $clips 'v2_*.mp4') -Force -ErrorAction SilentlyContinue
Remove-Item -Path (Join-Path $textures 'v2_*.jpg') -Force -ErrorAction SilentlyContinue
Write-Host "[cleanup] Removed old v2_*.mp4 and v2_*.jpg assets."

$dpSrc = Join-Path $root '2026-12-09 12-01-10.mkv'
$prSrc = Join-Path $root '2026-12-09 12-03-10.mkv'

function Encode-Clip($src, $ss, $t, $vf, $out) {
  & ffmpeg -y -ss $ss -t $t -i $src -vf $vf -c:v libx264 -crf 15 -preset medium -pix_fmt yuv420p -an -movflags +faststart $out 2>$null
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed for $out" }
}

function Save-Still($src, $ss, $out) {
  & ffmpeg -y -ss $ss -i $src -frames:v 1 -vf "scale=1920:1080:flags=lanczos" -q:v 2 $out 2>$null
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg still failed for $out" }
}

# 2. Focus 1: User DataPack recording (2026-12-09 12-01-10.mkv)
$dpJobs = @(
  @{ name = 'real_dp_1'; ss = 14.2; t = 3.6; still = 16.0 },
  @{ name = 'real_dp_2'; ss = 19.8; t = 4.2; still = 22.0 },
  @{ name = 'real_dp_3'; ss = 26.2; t = 3.2; still = 27.6 },
  @{ name = 'real_dp_4'; ss = 30.2; t = 3.0; still = 31.2 },
  @{ name = 'real_dp_5'; ss = 34.0; t = 3.2; still = 35.4 },
  @{ name = 'real_dp_6'; ss = 38.0; t = 2.8; still = 39.2 }
)
foreach ($j in $dpJobs) {
  Encode-Clip $dpSrc $j.ss $j.t "fps=30,scale=1920:1080:flags=lanczos" (Join-Path $clips "$($j.name).mp4")
  Save-Still $dpSrc $j.still (Join-Path $textures "$($j.name).jpg")
}

# Full 6-phase DataPack cycle + Native-2K bottom-bar zoom + Native-2K bar strip
Encode-Clip $dpSrc 14.2 26.6 "setpts=PTS/2.6,fps=30,scale=1920:1080:flags=lanczos" (Join-Path $clips "real_dp_cycle.mp4")
Encode-Clip $dpSrc 14.2 26.6 "setpts=PTS/2.6,fps=30,crop=1060:440:860:940,scale=1272:528:flags=lanczos" (Join-Path $clips "real_dp_zoom.mp4")
Encode-Clip $dpSrc 14.2 26.6 "setpts=PTS/2.6,fps=30,crop=1020:170:880:1215,scale=1530:256:flags=lanczos" (Join-Path $clips "real_dp_bar.mp4")

# 3. Focus 2: User Obsidian Prism standalone recording (2026-12-09 12-03-10.mkv)
$prJobs = @(
  @{ name = 'real_prism_1'; ss = 12.5; t = 3.2; pts = 1.0;  still = 14.5 },
  @{ name = 'real_prism_2'; ss = 16.2; t = 2.4; pts = 1.35; still = 17.2 },
  @{ name = 'real_prism_3'; ss = 19.8; t = 1.4; pts = 2.0;  still = 20.6 },
  @{ name = 'real_prism_4'; ss = 21.6; t = 1.2; pts = 2.0;  still = 22.2 },
  @{ name = 'real_prism_5'; ss = 23.0; t = 1.2; pts = 2.0;  still = 23.5 },
  @{ name = 'real_prism_6'; ss = 24.5; t = 1.3; pts = 2.0;  still = 25.0 }
)
foreach ($j in $prJobs) {
  $vf = if ($j.pts -eq 1.0) { "fps=30,scale=1920:1080:flags=lanczos" } else { "setpts=$($j.pts)*PTS,fps=30,scale=1920:1080:flags=lanczos" }
  Encode-Clip $prSrc $j.ss $j.t $vf (Join-Path $clips "$($j.name).mp4")
  Save-Still $prSrc $j.still (Join-Path $textures "$($j.name).jpg")
}

Save-Still $prSrc 54.0 (Join-Path $textures "real_prism_dock.jpg")
Save-Still $prSrc 8.0  (Join-Path $textures "real_prism_picker.jpg")

# 3-part seamless Obsidian Prism cycle clip (Periodic Picker -> Right Prism Dock -> 6-Phase Home Studio)
$fc = "[0:v]trim=start=6.6:duration=3.3,setpts=(PTS-STARTPTS)/1.5,fps=30,scale=1920:1080:flags=lanczos[v0];" +
      "[0:v]trim=start=51.0:duration=6.0,setpts=(PTS-STARTPTS)/2.0,fps=30,scale=1920:1080:flags=lanczos[v1];" +
      "[0:v]trim=start=14.8:duration=11.0,setpts=(PTS-STARTPTS)/2.2,fps=30,scale=1920:1080:flags=lanczos[v2];" +
      "[v0][v1][v2]concat=n=3:v=1:a=0[outv]"
& ffmpeg -y -i $prSrc -filter_complex $fc -map "[outv]" -c:v libx264 -crf 15 -preset medium -pix_fmt yuv420p -an -movflags +faststart (Join-Path $clips "real_prism_cycle.mp4") 2>$null
if ($LASTEXITCODE -ne 0) { throw "ffmpeg concat failed for real_prism_cycle.mp4" }

# 4. Probe exact frame counts of all real_*.mp4 clips
Write-Host "=== EXTRACTED CLIP COUNTS ==="
foreach ($f in (Get-ChildItem $clips -Filter 'real_*.mp4' | Sort-Object Name)) {
  $meta = & ffprobe -v error -select_streams v:0 -show_entries stream=width,height,nb_frames,duration -of csv=p=0 $f.FullName
  Write-Host ("{0,-22} {1}" -f $f.Name, $meta)
}

# 5. Extract verification spot frames of zoom crops
& ffmpeg -y -ss 3.0 -i (Join-Path $clips "real_dp_zoom.mp4") -frames:v 1 -q:v 2 (Join-Path $scratch "spot_dp_zoom.jpg") 2>$null
& ffmpeg -y -ss 3.0 -i (Join-Path $clips "real_dp_bar.mp4")  -frames:v 1 -q:v 2 (Join-Path $scratch "spot_dp_bar.jpg") 2>$null
Write-Host "[done] All user footage extracted."
