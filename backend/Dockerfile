# 저장소 맨 위 폴더에서 빌드한다: docker build -f backend/Dockerfile .
FROM python:3.12-slim
WORKDIR /srv/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app app
COPY data /srv/data
# 승인과 중단 복구가 서버 한 대를 가정하므로 워커를 늘리지 않는다.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
