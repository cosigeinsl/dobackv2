FROM pgvector/pgvector:pg17

# Install PostGIS on top of pgvector base (ARM64 compatible)
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       postgresql-17-postgis-3 \
       postgresql-17-postgis-3-scripts \
    && rm -rf /var/lib/apt/lists/*
