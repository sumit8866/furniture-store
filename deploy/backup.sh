#!/usr/bin/env bash
# Saves the database. The photos are inside it. Runs every night at 2:30 (India time).
# Usage (as root): store-backup          saves here and in the other place
#                  store-backup --local  saves the database only on this server
set -euo pipefail

home="${STORE_HOME:-/srv/store}"
etc="${STORE_ETC:-/etc/store}"
folder="${STORE_BACKUPS:-/var/backups/store}"
stop() { echo "BACKUP PROBLEM: $*" >&2; exit 1; }

exec 8>"$etc/backup.lock"
flock -w 600 8 || stop "another backup is still running."
umask 077
cd /

stamp=$(date -u +%Y%m%d-%H%M%S)
part="$folder/part.gz"
store() { (cd "$home/current" && set -a && . "$etc/store.env" && set +a && HOME="$home" runuser -u store -- node_modules/.bin/tsx scripts/copy.ts "$@"); }
work=$(mktemp -d "$home/backup.XXXXXX")
trap 'rm -rf -- "$part" "$work"' EXIT
chown store:store "$work"
# The file gets its name only when it is complete.
store save "$work/db.gz" || stop "the database could not be saved."
cp "$work/db.gz" "$part"
gzip -t "$part" || stop "the saved database is broken."
mv "$part" "$folder/db-$stamp.jsonl.gz"
find "$folder" -maxdepth 1 -name 'db-*.jsonl.gz' -mtime +7 -delete
echo "Database saved on this server: $folder/db-$stamp.jsonl.gz"
[[ ${1:-} != --local ]] || exit 0

set -a; . "$etc/backup.env"; set +a
[[ -n ${RESTIC_REPOSITORY:-} ]] || stop "there is no second place yet, so this backup is only on this server. Fill in $etc/backup.env"
export RESTIC_CACHE_DIR="$folder/cache"

# Makes the storage ready the first time. It refuses when a backup is already there, so it cannot overwrite one.
restic cat config >/dev/null 2>&1 || restic init || stop "the second place did not open. Check the address, the keys and the password in $etc/backup.env"
cp "$folder/db-$stamp.jsonl.gz" "$folder/store.jsonl.gz"
restic backup --tag store "$folder/store.jsonl.gz" || stop "the copy to the second place failed."
rm -f -- "$folder/store.jsonl.gz"
restic forget --tag store --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune
[[ $(date +%u) != 7 ]] || restic check

date -u +%FT%TZ >"$folder/last-good"
[[ -z ${BACKUP_PING_URL:-} ]] || curl -fsS -o /dev/null --max-time 20 --retry 3 "$BACKUP_PING_URL" || echo "The backup is good, but the ping address did not answer."
echo "The database, with the photos, is saved in the second place."
