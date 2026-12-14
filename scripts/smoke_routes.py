import sys, asyncio
from playwright.async_api import async_playwright
ROUTES = sys.argv[1].split(",")
width = int(sys.argv[2]); dark = sys.argv[3] == "dark"; tag = sys.argv[4]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": width, "height": 900})
        if dark: await ctx.add_init_script("localStorage.setItem('ss-ui', JSON.stringify({state:{theme:'dark',sidebarCollapsed:false},version:0}))")
        pg = await ctx.new_page()
        errs = {}
        cur = {"r": ""}
        pg.on("console", lambda m: errs.setdefault(cur["r"], []).append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.setdefault(cur["r"], []).append("PAGEERROR " + str(e)[:300]))
        for r in ROUTES:
            cur["r"] = r
            try:
                await pg.goto("http://localhost:3100" + r, wait_until="networkidle", timeout=45000)
                await pg.wait_for_timeout(1200)
                name = tag + "_" + (r.strip("/").replace("/", "_").replace("?", "_").replace("=", "-").replace("&","_") or "home")
                await pg.screenshot(path=f"/tmp/shots/{name}.png", full_page=False)
            except Exception as e:
                errs.setdefault(r, []).append("NAV " + str(e)[:200])
        for k, v in errs.items():
            v = [x for x in v if "accounts.google" not in x and "Failed to load resource" not in x]
            if v: print(k, v[:4])
        print("done", len(ROUTES))
        await b.close()
asyncio.run(main())
