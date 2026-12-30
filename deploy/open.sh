#!/usr/bin/env bash
# Takes the visitor password away, so everybody can see the shop. Usage (as root): store-open
set -euo pipefail
read -rp "Everybody on the internet will see the shop. Type OPEN to continue: " answer
[[ $answer == OPEN ]] || { echo "Nothing was changed."; exit 1; }
rm -f /etc/caddy/lock/lock.caddy
systemctl reload caddy
echo "The shop is open."
