FROM node:22-alpine AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --no-audit
COPY frontend/index.html frontend/vite.config.js frontend/workspace.test.js frontend/studio.test.js ./
COPY frontend/src ./src
COPY frontend/public ./public
RUN node --test workspace.test.js studio.test.js && VITE_DEVINTEL_API=true npm run build

FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DEVINTEL_UI=/ui DEVINTEL_DB=/data/devintel.sqlite3 HOST=0.0.0.0
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/* && useradd -m -u 10001 appuser && mkdir /data && chown appuser /data
COPY backend/requirements-full.txt ./requirements.txt
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/start.sh backend/test_api.py ./
COPY --from=ui /ui/dist /ui
USER appuser
RUN python -m unittest -q test_api
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/api/health',timeout=3)"
CMD ["sh","start.sh"]
