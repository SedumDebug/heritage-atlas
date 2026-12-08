"""把「导航状态对照表.svg」导出为高清 PNG（2 倍图，适合微信分享）。"""
import pathlib
import subprocess
import time

BASE = pathlib.Path(__file__).resolve().parent.parent
SVG = BASE / "docs" / "导航状态对照表.svg"
OUT = BASE / "docs" / "导航状态对照表_微信版.png"
WRAPPER = BASE / ".tmp_nav_png_wrapper.html"
PROFILE = BASE / ".tmp_nav_png_profile"

CHROME = pathlib.Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")

# SVG 画布 1200 x 1160 CSS px，按 2 倍设备像素比输出 2400 x 2320
W_PX, H_PX = 1200, 1160
SCALE = 2

svg = SVG.read_text(encoding="utf-8")
html = f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
@page {{ size: {W_PX}px {H_PX}px; margin: 0; }}
html, body {{ margin: 0; padding: 0; }}
svg {{ display: block; width: {W_PX}px; height: {H_PX}px; }}
</style></head><body>
{svg}
</body></html>"""
WRAPPER.write_text(html, encoding="utf-8")

OUT.unlink(missing_ok=True)
cmd = [
    str(CHROME),
    "--headless",
    "--disable-gpu",
    "--no-sandbox",
    "--no-first-run",
    "--hide-scrollbars",
    f"--user-data-dir={PROFILE}",
    f"--force-device-scale-factor={SCALE}",
    f"--window-size={W_PX},{H_PX}",
    f"--screenshot={OUT}",
    WRAPPER.as_uri(),
]
result = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
print("returncode:", result.returncode)
if result.stderr.strip():
    print("stderr:", result.stderr.strip()[-800:])
for _ in range(25):
    if OUT.exists() and OUT.stat().st_size > 0:
        break
    time.sleep(0.2)
if OUT.exists() and OUT.stat().st_size > 0:
    import struct
    b = OUT.read_bytes()
    w, h = struct.unpack(">II", b[16:24])
    print("png:", OUT, f"{w}x{h}", len(b), "bytes")
else:
    print("PNG 未生成")
    raise SystemExit(1)
