#!/bin/bash
# Opt-in. Protect the production branch and restrict who can push to it first.
set -eu
install -m 0755 "$(dirname "$0")/upgrade.sh" /usr/local/sbin/studydeck-release
cat >/etc/systemd/system/studydeck-release.service <<'UNIT'
[Unit]
Description=Install StudyDeck production release
After=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/studydeck-release --auto
UNIT
cat >/etc/systemd/system/studydeck-release.timer <<'UNIT'
[Unit]
Description=Check StudyDeck production branch for changes
[Timer]
OnBootSec=5min
OnUnitActiveSec=30min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now studydeck-release.timer
