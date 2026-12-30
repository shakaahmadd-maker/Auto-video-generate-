import rawDockerfile from "../../renderer/Dockerfile?raw";
import rawRequirements from "../../renderer/requirements.txt?raw";
import rawMainPy from "../../renderer/main.py?raw";

export const FASTAPI_REQUIREMENTS_TXT = rawRequirements;

export const DOKPLOY_DOCKERFILE = rawDockerfile;

export const DOKPLOY_COMPOSE_YML = `services:
  manimstudio-renderer:
    build:
      context: .
      dockerfile: Dockerfile
    restart: unless-stopped
    ports:
      - "8000:8000"
    environment:
      - MAX_CONCURRENT_RENDERS=2
      - CLIP_TTL_SECONDS=7200
      - CORS_ORIGINS=*
    # Keep temp video clips clean in container tmpfs or volume
    volumes:
      - manim_clips:/tmp/manimstudio_clips
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 25s

volumes:
  manim_clips:
`;

export const FASTAPI_MAIN_PY = rawMainPy;
