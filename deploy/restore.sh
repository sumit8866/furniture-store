#!/usr/bin/env bash
# Brings a backup back. Usage (as root):
#   store-restore --test          tries the newest backup in a separate database. The shop is not touched.
#   store-restore --list          shows the backups in the second place
#   store-restore latest          brings back the newest one (or write a number from --list)
#   store-restore /path/db.jsonl.gz   brings back a database file from this server
set -euo pipefail

home="${STORE_HOME:-/srv/store}"
etc="${STORE_ETC:-/etc/store}"
folder="${STORE_BACKUPS:-/var/backups/store}"
commands="${STORE_COMMANDS:-/usr/local/sbin}"
stop() { echo "Stopped: $*" >&2; exit 1; }
store() { (cd "$home/current" && set -a && . "$etc/store.env" && set +a && HOME="$home" runuser -u store -- node_modules/.bin/tsx scripts/copy.ts "$@"); }

what="${1:-}"
[[ -n $what ]] || { sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 1; }
umask 077
[[ ! -f $what ]] || what=$(realpath "$what")
cd /
set -a; . "$etc/backup.env"; set +a
export RESTIC_CACHE_DIR="$folder/cache"
[[ $what != --list ]] || exec restic snapshots --tag store

stamp=$(date -u +%Y%m%d%H%M%S)
fresh="store_new_$stamp"
work=$(mktemp -d "$home/restore.XXXXXX")
trap 'rm -rf -- "$work"; store drop "$fresh" || true' EXIT

if [[ -f $what ]]; then
  dump="$what"
else
  [[ -n ${RESTIC_REPOSITORY:-} ]] || stop "fill in $etc/backup.env first."
  snapshot="$what"; [[ $what != --test ]] || snapshot=latest
  restic restore "$snapshot" --tag store --target "$work"
  dump="$work$folder/store.jsonl.gz"
  [[ -f $dump ]] || stop "this backup is not complete."
fi

# The backup goes into a new database first. The shop's database is not touched.
cp "$dump" "$work/db.gz"
chown store:store "$work" "$work/db.gz"
store load "$work/db.gz" --into "$fresh" || stop "this backup could not be read. The shop was not touched."
if [[ $what == --test ]]; then echo "The test is good: this backup can be brought back. The shop was not touched."; exit 0; fi

echo "This replaces the shop's database. Orders made after this backup will not be in the shop."
read -rp "Type RESTORE to continue: " answer
[[ $answer == RESTORE ]] || stop "nothing was changed."

"$commands/store-backup" --local
systemctl stop store
# The shop now opens the new database. The old one stays as it is, under its old name.
cp -p "$etc/store.env" "$etc/store.env.before-$stamp"
trap 'code=$?; rm -rf -- "$work"; [[ $code -eq 0 ]] || echo "RESTORE PROBLEM. Nothing is lost: the old settings are in $etc/store.env.before-$stamp. Start the shop with: systemctl start store" >&2' EXIT
sed -i -E "s#^(MONGODB_URI=[\"']?mongodb(\+srv)?://[^/?]+)(/[^?\"']*)?#\1/$fresh#" "$etc/store.env"
grep -q "^MONGODB_URI=.*/$fresh" "$etc/store.env" || { cp -p "$etc/store.env.before-$stamp" "$etc/store.env"; systemctl start store; stop "the link in $etc/store.env could not be changed. The shop runs as before."; }
systemctl start store
echo "Done. The shop now uses the database $fresh. The old data is still there, and its link is in $etc/store.env.before-$stamp."
