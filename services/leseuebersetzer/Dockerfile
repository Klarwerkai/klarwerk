FROM python:3.11-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1 AS assets
WORKDIR /build
COPY prepare_models.py models.json ./
RUN python prepare_models.py /models

FROM python:3.11-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/translation
COPY requirements.txt ./
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt
COPY --from=assets /models /opt/translation/models
COPY server.py healthcheck.py ./
USER 65532:65532
ENV TRANSLATOR_SOCKET=/run/klarwerk-translation/socket/reader.sock \
    KLARWERK_LESEUEBERSETZER_TOKEN_FILE=/run/klarwerk-translation/service.token \
    TRANSLATOR_MODELS=/opt/translation/models PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
HEALTHCHECK --interval=30s --timeout=3s CMD ["python", "healthcheck.py"]
CMD ["python", "server.py"]
