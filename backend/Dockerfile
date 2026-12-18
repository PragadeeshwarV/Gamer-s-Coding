FROM node:22-alpine AS frontend-builder

WORKDIR /repo
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm ci

COPY frontend ./frontend
COPY shared ./shared
COPY animation-engine ./animation-engine
RUN cd frontend && npm run build


FROM python:3.13-slim

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    nodejs \
    tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend ./backend
COPY execution-engine ./execution-engine
COPY database ./database
COPY shared ./shared
COPY animation-engine ./animation-engine
COPY --from=frontend-builder /repo/frontend/dist ./frontend/dist

RUN mkdir -p /app/database && chmod -R a+rX /app/frontend/dist

WORKDIR /app/backend
ENV PYTHONPATH=/app/backend
ENV GAMERS_CODING_FRONTEND_DIST=/app/frontend/dist
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips=*"]
