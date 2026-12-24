"""Exercise the built explorer at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import sys
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from build import build


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.set_default_timeout(5000)
                base = f"http://127.0.0.1:{server.server_port}/example-tool/"
                page.goto(base+"#month=2026-12&a=P2936&b=P3083&unit=count")
                page.wait_for_selector("#app")
                assert page.locator("#aggregate").inner_text()=="65"
                assert "970 MW" in page.locator("#left").inner_text()
                assert "230 MW" in page.locator("#right").inner_text()
                assert "Date under review" in page.locator("#right").inner_text()
                page.screenshot(path=str(screenshots/"desktop.png"))
                page.click("#load")
                assert "27,804.79" in page.locator("#aggregate").inner_text()
                page.select_option("#month","2026-08")
                assert "2028" in page.locator("#right").inner_text()
                page.click("#cancel")
                assert "P3153" in page.locator("#list").inner_text()
                page.fill("#search","<img onerror=alert(1)>")
                assert page.locator("#list").inner_text()==""
                page.click("#clear")
                page.fill("#search","Greenlight")
                assert page.locator("#list").inner_text()
                with page.expect_download() as info:
                    page.click("#csv")
                assert "P2936" in info.value.path().read_text()
                for width in (390,320,768,900):
                    page.set_viewport_size({"width":width, "height":844})
                    page.goto(base+"#month=2026-12&a=P2936&b=P3083&unit=count")
                    page.reload()
                    page.wait_for_selector("#app")
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),width
                    if width==390:
                        page.screenshot(path=str(screenshots/"mobile.png"))
                        page.locator("#compare").scroll_into_view_if_needed()
                        page.screenshot(path=str(screenshots/"cards.png"))
                    page.click("#turn")
                    assert page.locator("#month").input_value()=="2025-10"
                    page.click("#turn")
                    assert page.locator("#month").input_value()=="2025-11"
                    page.click("#cancel")
                    page.fill("#search","P3153")
                    page.get_by_role("button",name="Set P3153 as comparison A").click()
                    assert "Recently Cancelled" in page.locator("#left").inner_text()
                assert not errors,errors
                browser.close()
            print("Browser checks passed")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
