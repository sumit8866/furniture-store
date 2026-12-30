#!/usr/bin/env bash
# Installs a new version of the store. The old version keeps running until the new one is built.
# If the new one does not open, the old one comes back. Usage (as root): store-update store.tgz
set -euo pipefail

home="${STORE_HOME:-/srv/store}"
etc="${STORE_ETC:-/etc/store}"
commands="${STORE_COMMANDS:-/usr/local/sbin}"
wait="${STORE_WAIT:-90}"
stop() { echo "Stopped: $*" >&2; exit 1; }

file="${1:-}"
[[ -f $file ]] || stop "the file with the store was not found."
exec 9>"$etc/update.lock"
flock -n 9 || stop "another update is running."

new="$home/releases/$(date -u +%Y%m%d-%H%M%S)"
old=$(readlink "$home/current" || true)
trap 'code=$?; if [[ $code -ne 0 && $(readlink "$home/current" || true) != "$new" ]]; then rm -rf -- "$new"; fi' EXIT

set -a; . "$etc/store.env"; set +a
[[ -n ${MONGODB_URI:-} ]] || stop "write the link of your database in $etc/store.env first (MONGODB_URI), between the quotes."
export HOME="$home" NEXT_TELEMETRY_DISABLED=1
as_store() { (cd "$new" && runuser -u store -- "$@"); }

echo "== Unpacking"
install -d -o store -g store -m 750 "$new"
tar -xzf "$file" -C "$new" --no-same-owner
chown -R store:store "$new"

echo "== Installing and building. This takes a few minutes."
as_store npm ci --no-audit --no-fund
as_store npm run build

if [[ -n $old ]]; then
  echo "== Saving the database first"
  "$commands/store-backup" --local
else
  echo "== First time: preparing the database, with the sample products if it is empty"
  as_store node_modules/.bin/tsx scripts/prepare.ts --samples
fi

opens() {
  for ((i = 0; i < wait; i++)); do
    curl -fsS -o /dev/null --max-time 10 "http://127.0.0.1:${PORT:-3000}/" 2>/dev/null && return 0
    sleep 1
  done
  return 1
}
use() { ln -sfn "$1" "$home/current.new" && mv -T "$home/current.new" "$home/current" && systemctl restart store; }

echo "== Starting the new version"
if ! { use "$new" && opens; }; then
  journalctl -u store -n 40 --no-pager || true
  if [[ -z $old ]]; then
    systemctl stop store
    rm -f "$home/current"
    stop "the store does not open. The lines above say why."
  fi
  echo "The new version does not open. Going back to the old one."
  use "$old" && opens || stop "the old version does not open either. Look at: journalctl -u store"
  stop "the old version is running again. Nothing changed for customers."
fi

for name in update backup restore open; do install -m 755 "$new/deploy/$name.sh" "$commands/store-$name"; done
# Keeps the 3 newest versions.
find "$home/releases" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +4 | while read -r dir; do
  [[ $dir == "$new" || $dir == "$old" ]] || rm -rf -- "$dir"
done
echo "Done. The new version is running at $SITE_URL"
