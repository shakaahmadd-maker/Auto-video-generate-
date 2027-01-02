# ManimStudio Hybrid Video Engine — 100% Free Self-Hosted Renderer for Dokploy VPS
# Includes: Python 3.11 + FFmpeg + Manim CE (2D/3D) + Playwright Headless Chromium (Motion HTML/CSS/JS)
#           + Edge-TTS (100+ languages) + Noto Global/RTL/CJK & Kalam Fonts
#           + Science & Coding Packs (manim-physics, RDKit, SciPy, Pygments, Pillow)

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DEBIAN_FRONTEND=noninteractive \
    MAX_CONCURRENT_RENDERS=2 \
    CLIP_TTL_SECONDS=7200 \
    DATA_DIR=/app/data \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libcairo2-dev \
    libpango1.0-dev \
    pkg-config \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    libxrender1 \
    libxext6 \
    fontconfig \
    fonts-dejavu-core \
    fonts-liberation \
    fonts-noto-core \
    fonts-noto-ui-core \
    fonts-noto-cjk \
    fonts-hosny-amiri \
    curl \
    && (apt-get install -y --no-install-recommends fonts-kalam || true) \
    && mkdir -p /usr/local/share/fonts/custom \
    && (curl -fsSL -o /usr/local/share/fonts/custom/Caveat-SemiBold.ttf "https://github.com/google/fonts/raw/main/ofl/caveat/static/Caveat-SemiBold.ttf" || true) \
    && (curl -fsSL -o /usr/local/share/fonts/custom/Caveat-Bold.ttf "https://github.com/google/fonts/raw/main/ofl/caveat/static/Caveat-Bold.ttf" || true) \
    && (curl -fsSL -o /usr/local/share/fonts/custom/PatrickHand-Regular.ttf "https://github.com/google/fonts/raw/main/ofl/patrickhand/PatrickHand-Regular.ttf" || true) \
    && (curl -fsSL -o /usr/local/share/fonts/custom/Kalam-Regular.ttf "https://github.com/google/fonts/raw/main/ofl/kalam/Kalam-Regular.ttf" || true) \
    && (curl -fsSL -o /usr/local/share/fonts/custom/Kalam-Bold.ttf "https://github.com/google/fonts/raw/main/ofl/kalam/Kalam-Bold.ttf" || true) \
    && (curl -fsSL -o /usr/local/share/fonts/custom/Fredoka-SemiBold.ttf "https://github.com/google/fonts/raw/main/ofl/fredoka/static/Fredoka-SemiBold.ttf" || true) \
    && fc-cache -f -v \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN mkdir -p /app/data

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt \
    && playwright install --with-deps chromium

COPY main.py .

VOLUME ["/app/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
