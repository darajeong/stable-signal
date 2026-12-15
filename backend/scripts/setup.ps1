<#
.SYNOPSIS  백엔드 처음 설치: Python 3.12 가상환경(backend\.venv) + requirements.txt(버전 고정) + pip check + .env 만들기.
.NOTES     이미 있는 .env는 덮어쓰지 않는다. 새 .env는 .env.example을 그대로 복사한 것이라 키가 비어 있다. 본인 키만 넣고 커밋하지 않는다.
           실행이 막히면: powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
.EXAMPLE   cd C:\dev\stable-signal\backend; .\scripts\setup.ps1
#>
$ErrorActionPreference = 'Stop'
$Backend = Split-Path $PSScriptRoot -Parent
$Venv = Join-Path $Backend '.venv'
$Py = Join-Path $Venv 'Scripts\python.exe'

Write-Host '1/3 Python 3.12 가상환경 (backend\.venv)' -ForegroundColor Cyan
if (-not (Test-Path $Py)) {
    if (Get-Command py -ErrorAction SilentlyContinue) { py -3.12 -m venv $Venv } else { python -m venv $Venv }
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Py)) { throw 'Python 3.12가 필요합니다. py -3.12 --version 으로 확인하세요.' }
}
$ver = & $Py -c "import sys; print('%d.%d' % sys.version_info[:2])"
if ($ver -ne '3.12') { throw "가상환경 Python이 $ver 입니다. backend\.venv 폴더를 지우고 다시 실행하세요." }
Write-Host "    OK $(& $Py --version)"

Write-Host '2/3 패키지 설치 (requirements.txt) - 처음에는 2~4분' -ForegroundColor Cyan
& $Py -m pip install --disable-pip-version-check -q -r (Join-Path $Backend 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'pip install 실패. 네트워크를 확인하고 다시 실행하세요.' }
& $Py -m pip check
if ($LASTEXITCODE -ne 0) { throw 'pip check 실패(패키지 버전 충돌). backend\.venv 폴더를 지우고 다시 실행해 보세요.' }

Write-Host '3/3 로컬 설정 파일 (backend\.env)' -ForegroundColor Cyan
$envFile = Join-Path $Backend '.env'
if (Test-Path $envFile) {
    Write-Host '    .env가 이미 있습니다(덮어쓰지 않음).'
} else {
    Copy-Item (Join-Path $Backend '.env.example') $envFile
    Write-Host '    .env를 만들었습니다(키는 비어 있음). 모델이나 LangSmith를 쓸 때 본인 키만 넣으세요.'
}

Write-Host ''
Write-Host '다음: .\scripts\check-env.ps1  (점검)' -ForegroundColor Cyan
Write-Host '      .venv\Scripts\python -m uvicorn app.main:app --port 8000  (서버 실행)' -ForegroundColor Cyan
Write-Host 'SETUP: PASS' -ForegroundColor Green
