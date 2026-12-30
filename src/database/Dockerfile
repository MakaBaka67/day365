# Any PostgreSQL, MySQL or MariaDB image, with a clock that Day365 can move.
ARG IMAGE
FROM ubuntu:22.04 AS clock
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev
COPY clock.c /
RUN mkdir /day365 \
 && gcc -O2 -shared -fPIC -o /day365/clock.so /clock.c -ldl -pthread \
 && gcc -O2 -static -DSERVER -o /day365/clock /clock.c

FROM ${IMAGE}
COPY --from=clock /day365 /day365
RUN if ls /lib/ld-musl-* >/dev/null 2>&1; then echo "Day365 cannot move the clock of an Alpine image. Use the same image without -alpine." >&2; exit 1; fi
