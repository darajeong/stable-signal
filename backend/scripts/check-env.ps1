<#
.SYNOPSIS  백엔드 환경 점검. Python, 패키지, .env, 환경변수 이름을 확인한다.
.NOTES     키 값은 화면에 보이지 않고 '있음/없음'만 표시한다. 외부 API는 부르지 않는다(비용 없음).
           FAIL 줄이 하나라도 있으면 마지막 줄이 'CHECK-ENV: FAIL'이고 종료 코드가 1이다.
.EXAMPLE   cd C:\dev\stable-signal\backend; .\scripts\check-env.ps1
#>
$Backend = Split-Path $PSScriptRoot -Parent
$Py = Join-Path $Backend '.venv\Scripts\python.exe'
if (-not (Test-Path $Py)) {
    Write-Host 'FAIL  가상환경이 없습니다. 먼저 .\scripts\setup.ps1 을 실행하세요.' -ForegroundColor Red
    Write-Host 'CHECK-ENV: FAIL'
    exit 1
}
$env:PYTHONIOENCODING = 'utf-8'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
& $Py (Join-Path $PSScriptRoot 'check_env.py')
exit $LASTEXITCODE
