FROM rust:1.83-slim-bookworm AS builder

RUN apt-get update && apt-get install -y pkg-config libssl-dev && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY Cargo.toml ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates libssl3 && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/ariaplay
COPY --from=builder /app/target/release/ariaplay-server /usr/local/bin/ariaplay-server
RUN mkdir -p /opt/ariaplay/data/games /opt/ariaplay/data/covers

EXPOSE 8080
CMD ["ariaplay-server"]
