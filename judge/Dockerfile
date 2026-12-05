FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends g++ python3 && rm -rf /var/lib/apt/lists/*
COPY testlib.h /usr/local/include/testlib.h
RUN mkdir -m 700 /secret
COPY runner.py /runner.py
ENTRYPOINT ["python3", "/runner.py"]
