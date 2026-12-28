FROM ubuntu:24.04
RUN apt-get -o Acquire::Retries=2 update && \
    DEBIAN_FRONTEND=noninteractive apt-get -o Acquire::Retries=2 install -y --no-install-recommends \
      lmms rosegarden python3-mido xauth xvfb xdotool scrot fonts-dejavu-core && \
    rm -rf /var/lib/apt/lists/*
ARG TEST_UID=1000
ARG TEST_GID=1000
RUN getent passwd "$TEST_UID" >/dev/null || \
    echo "controle:x:$TEST_UID:$TEST_GID:Ensaio:/tmp/casa:/usr/sbin/nologin" >> /etc/passwd
ENV LANG=C.UTF-8 HOME=/tmp/casa XDG_RUNTIME_DIR=/tmp/sessao \
    PYTHONDONTWRITEBYTECODE=1 QT_QPA_PLATFORM=xcb QT_X11_NO_MITSHM=1 \
    LIBGL_ALWAYS_SOFTWARE=1 NO_AT_BRIDGE=1
COPY ler.py provar.py /qa/
USER $TEST_UID:$TEST_GID
WORKDIR /tmp
CMD ["sh", "-ec", "mkdir -m 700 /tmp/casa /tmp/sessao && exec xvfb-run -a -s '-screen 0 1152x800x24 -nolisten tcp' python3 -u /qa/provar.py"]
