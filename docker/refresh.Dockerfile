# The scheduled data refresh. The job itself runs from the latest main in the /state volume, so only changes to the
# worker, this file or scripts/requirements.txt need a new image.
FROM python:3.12-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 HOME=/tmp
WORKDIR /app
COPY scripts/requirements.txt ./
RUN pip install -r requirements.txt
COPY docker/refresh_worker.py docker/refresh_dashboard.py ./

# Not root. A named volume mounted at /state gets this owner.
RUN useradd --uid 10001 --no-create-home app && mkdir /state && chown app:app /state
USER app
VOLUME /state
EXPOSE 8080
CMD ["python", "refresh_worker.py"]
