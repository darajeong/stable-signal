import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":1440,"height":900}, accept_downloads=True)
        pg = await ctx.new_page(); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type=="error" and "Failed to load" not in m.text else None)
        B="http://localhost:3100"
        await pg.goto(B+"/dashboard", wait_until="networkidle"); await pg.wait_for_timeout(1000)
        # approve LG twice
        await pg.goto(B+"/approvals", wait_until="networkidle"); await pg.wait_for_timeout(800)
        btn = pg.get_by_role("button", name="승인").first
        await btn.click(); await pg.wait_for_timeout(400)
        cnt = await pg.evaluate("JSON.parse(localStorage.getItem('ss-data-v1')).state.byUser.dara.outbox.length")
        print("outbox after approve:", cnt)
        # studio: apply all + commit
        await pg.goto(B+"/studio/resume?mode=compare", wait_until="networkidle"); await pg.wait_for_timeout(1200)
        await pg.get_by_role("button", name="전체 적용").click(); await pg.get_by_role("button", name="문서에 반영").click(); await pg.wait_for_timeout(600)
        v = await pg.evaluate("JSON.parse(localStorage.getItem('ss-data-v1')).state.byUser.dara.resumes[1].versions.length")
        print("resume versions:", v)
        # downloads
        await pg.get_by_role("button", name="내보내기").click()
        async with pg.expect_download() as dl: await pg.get_by_role("menuitem", name="Word (.docx) 다운로드").click()
        d = await dl.value; print("docx:", d.suggested_filename)
        await pg.get_by_role("button", name="내보내기").click()
        async with pg.expect_download(timeout=30000) as dl2: await pg.get_by_role("menuitem", name="PDF 다운로드").click()
        d2 = await dl2.value; path = await d2.path(); import os; print("pdf:", d2.suggested_filename, os.path.getsize(path))
        # edit mode renders
        await pg.goto(B+"/studio/resume?mode=edit", wait_until="networkidle"); await pg.wait_for_timeout(1500)
        print("editor:", await pg.locator(".ss-prose").count())
        # fortune
        await pg.goto(B+"/my/fortune", wait_until="networkidle"); await pg.wait_for_timeout(800)
        await pg.get_by_label("카드 2 선택").click(); await pg.wait_for_timeout(1500)
        await pg.screenshot(path="/tmp/shots/fortune_done.png")
        # kanban move via select in list view
        await pg.goto(B+"/applications", wait_until="networkidle"); await pg.wait_for_timeout(800)
        await pg.get_by_role("tab", name="리스트").click(); await pg.wait_for_timeout(300)
        sel = pg.get_by_label("단계 변경").nth(4)
        await sel.select_option("처우 협의"); await pg.wait_for_timeout(800)
        n = await pg.evaluate("JSON.parse(localStorage.getItem('ss-data-v1')).state.byUser.dara.approvals.filter(a=>a.status==='대기').length")
        print("pending after stage change:", n)
        # analyze custom JD
        await pg.goto(B+"/jobs/analyze", wait_until="networkidle"); await pg.wait_for_timeout(500)
        await pg.get_by_label("채용공고 URL 또는 JD").fill("[테스트사] CRM 마케터\n주요 업무\n- CRM 캠페인 운영과 리텐션 개선\n자격 요건\n- SQL 활용 데이터 분석 2년 이상\n- 세그먼트 기반 캠페인 경험\n우대 사항\n- A/B 테스트 경험")
        await pg.get_by_role("button", name="무료로 분석하기").click(); await pg.wait_for_timeout(9000)
        print("analysis title:", await pg.locator("h1").first.inner_text())
        # AI panel chat
        await pg.get_by_role("button", name="AI 매니저").first.click(); await pg.wait_for_timeout(300)
        await pg.get_by_label("메시지 입력").fill("부족한 역량은 뭐야?"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(1800)
        await pg.screenshot(path="/tmp/shots/aipanel.png")
        print("errors:", errs[:6])
        await b.close()
asyncio.run(main())
