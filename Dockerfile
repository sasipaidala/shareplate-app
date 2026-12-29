FROM node:24-alpine AS ui
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build
FROM python:3.13-slim
WORKDIR /service/backend
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home share && chown share /service/backend
COPY backend/*.py ./
COPY --from=ui /build/dist /service/frontend/dist
USER share
EXPOSE 5050
CMD ["sh","-c","flask --app app init-db && exec gunicorn --bind 0.0.0.0:${PORT:-5050} --workers 1 --threads 3 --timeout 60 app:app"]
