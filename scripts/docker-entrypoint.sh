#!/bin/sh
set -e

# Volumes are usually mounted owned by root. When we start as root, hand the
# upload folder to the unprivileged app user, then drop to that user.
if [ "$(id -u)" = "0" ]; then
  if [ -n "$UPLOAD_DIR" ]; then
    mkdir -p "$UPLOAD_DIR"
    chown app:app "$UPLOAD_DIR"
  fi
  exec su-exec app "$@"
fi

exec "$@"
