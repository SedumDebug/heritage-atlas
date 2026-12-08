"""把「导航状态对照表.svg」导出为单页矢量 PDF（借助 Chrome 无头打印）。"""
import pathlib
import subprocess
import time

BASE = pathlib.Path(__file__).resolve().parent.parent
SVG = BASE / "docs" / "导航状态对照表.svg"
OUT = BASE / "docs" / "导航状态对照表.pdf"
WRAPPER = BASE / ".tmp_nav_pdf_wrapper.html"
PROFILE = BASE / ".tmp_nav_pdf_profile"

CHROME = pathlib.Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")

# SVG 画布 1200 x 1160 px，按 96 dpi 换算为毫米，保持 1:1 比例
W_MM = 1200 / 96 * 25.4
H_MM = 1160 / 96 * 25.4

svg = SVG.read_text(encoding="utf-8")
html = f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
@page {{ size: {W_MM:.2f}mm {H_MM:.2f}mm; margin: 0; }}
html, body {{ margin: 0; padding: 0; }}
svg {{ display: block; width: {W_MM:.2f}mm; height: {H_MM:.2f}mm; }}
</style></head><body>
{svg}
</body></html>"""
WRAPPER.write_text(html, encoding="utf-8")

cmd = [
    str(CHROME),
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    f"--user-data-dir={PROFILE}",
    "--no-pdf-header-footer",
    f"--print-to-pdf={OUT}",
    WRAPPER.as_uri(),
]
OUT.unlink(missing_ok=True)
result = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
print("returncode:", result.returncode)
if result.stderr.strip():
    print("stderr:", result.stderr.strip()[-800:])
# Chrome 退出后文件落盘可能有短暂延迟，轮询等待
for _ in range(25):
    if OUT.exists() and OUT.stat().st_size > 0:
        break
    time.sleep(0.2)
if OUT.exists() and OUT.stat().st_size > 0:
    print("pdf:", OUT, OUT.stat().st_size, "bytes")
else:
    print("PDF 未生成")
    raise SystemExit(1)
