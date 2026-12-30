#!/usr/bin/env bash
# Prepares a new Ubuntu 24.04 server for the store. Safe to run again: it keeps passwords, data and settings.
# Usage (as root): bash setup.sh shop.example.com          puts the database on this server too
#                  bash setup.sh shop.example.com atlas    uses an online database, for example MongoDB Atlas
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n== %s\n' "$*"; }
stop() { echo "Stopped: $*" >&2; exit 1; }

domain="${1:-}"
database="${2:-here}"
[[ $EUID -eq 0 ]] || stop "run this as root."
[[ $domain =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || stop "write the web address without https, for example shop.example.com"
[[ $database == here || $database == atlas ]] || stop "after the web address, write nothing or the word atlas."
. /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]] || stop "this setup is made for Ubuntu 24.04. This server has $PRETTY_NAME."

export DEBIAN_FRONTEND=noninteractive
say "Installing programs"
apt-get update -q
apt-get install -yq ca-certificates curl gnupg openssl unattended-upgrades caddy restic
if [[ ! -f /etc/apt/sources.list.d/nodesource.list ]]; then
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource.gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/nodesource.gpg
  echo "deb [signed-by=/usr/share/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" >/etc/apt/sources.list.d/nodesource.list
  apt-get update -q
fi
apt-get install -yq nodejs
if [[ $database == here ]]; then
  [[ $(uname -m) != x86_64 ]] || grep -qw avx /proc/cpuinfo || stop "MongoDB does not run on this processor (no AVX). Take another server, or use the word atlas."
  if [[ ! -f /etc/apt/sources.list.d/mongodb-org-8.0.list ]]; then
    curl -fsSL https://pgp.mongodb.com/server-8.0.asc | gpg --dearmor --yes -o /usr/share/keyrings/mongodb-server-8.0.gpg
    echo "deb [arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse" >/etc/apt/sources.list.d/mongodb-org-8.0.list
    apt-get update -q
  fi
  apt-get install -yq mongodb-org
fi
systemctl enable --now unattended-upgrades

if [[ -z $(swapon --show --noheadings) && ! -e /swapfile ]]; then
  say "Adding 2 GB of extra memory on the disk, for building the store"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

say "Making the store's user, folders and database"
id store &>/dev/null || useradd --system --home-dir /srv/store --shell /usr/sbin/nologin store
install -d -o store -g store -m 750 /srv/store /srv/store/releases
install -d -o root -g root -m 700 /etc/store /var/backups/store

if [[ ! -f /etc/store/store.env ]]; then
  (umask 077; sed "s|@DOMAIN@|$domain|" files/store.env >/etc/store/store.env)
fi
sed -i "s|^SITE_URL=.*|SITE_URL=https://$domain|" /etc/store/store.env

if [[ $database == here ]]; then
  # MongoDB answers only programs on this server, and only with a password. The store needs a "replica set", here with one member.
  if [[ ! -f /etc/store/mongo.key ]]; then (umask 077; openssl rand -base64 500 | tr -d '\n' >/etc/store/mongo.key); fi
  install -o mongodb -g mongodb -m 400 /etc/store/mongo.key /etc/mongod-store.key
  install -m 644 files/mongod.conf /etc/mongod.conf
  systemctl enable mongod
  systemctl restart mongod
  for ((i = 0; ; i++)); do
    mongosh --quiet --norc --eval 'db.hello().ok' &>/dev/null && break
    ((i < 60)) || stop "MongoDB does not start. Look at: journalctl -u mongod and /var/log/mongodb/mongod.log"
    sleep 1
  done
  if ! grep -q '^MONGODB_URI=.*mongodb' /etc/store/store.env; then
    [[ -f /etc/store/mongo.password ]] || (umask 077; openssl rand -hex 24 >/etc/store/mongo.password)
    # The file is read by mongosh itself, so the password never shows in the list of running programs.
    mongosh --quiet --norc files/first-user.js
    (umask 077; sed "s|^MONGODB_URI=.*|MONGODB_URI='mongodb://store:$(cat /etc/store/mongo.password)@127.0.0.1:27017/store?replicaSet=store\&authSource=admin'|" /etc/store/store.env >/etc/store/store.env.new)
    mv /etc/store/store.env.new /etc/store/store.env
    rm -f /etc/store/mongo.password
  fi
fi
if [[ ! -f /etc/store/backup.env ]]; then
  (umask 077; sed "s|@PASSWORD@|$(openssl rand -hex 24)|" files/backup.env >/etc/store/backup.env)
fi

say "Setting up the web address, https and the firewall"
visitor_password=""
if [[ ! -d /etc/caddy/lock ]]; then
  # Until the shop opens, visitors need a password. "store-open" takes the lock away.
  visitor_password=$(openssl rand -hex 6)
  mkdir /etc/caddy/lock
  printf 'basicauth {\n\tguest %s\n}\n' "$(caddy hash-password --plaintext "$visitor_password")" >/etc/caddy/lock/lock.caddy
  echo "Login for visitors until you open the shop: guest / $visitor_password"
fi
sed "s|@DOMAIN@|$domain|g" files/Caddyfile >/etc/caddy/Caddyfile
if getent hosts "www.$domain" >/dev/null; then
  printf '\nwww.%s {\n\tredir https://%s{uri} permanent\n}\n' "$domain" "$domain" >>/etc/caddy/Caddyfile
fi
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable --now caddy
systemctl reload caddy

# SSH is allowed first, on the port it really uses, so nobody is locked out.
mkdir -p /run/sshd
ssh_ports=$(sshd -T | awk '$1 == "port" { print $2 }')
[[ -n $ssh_ports ]] || stop "the SSH port was not found, so the firewall was not turned on."
if [[ -f /etc/iptables/rules.v4 ]] && grep -q REJECT /etc/iptables/rules.v4; then
  # Oracle Cloud servers come with their own firewall rules, which also protect the server's disk. Only the web ports are added.
  for port in 80 443; do
    iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport "$port" -j ACCEPT
  done
  iptables-save >/etc/iptables/rules.v4
else
  apt-get install -yq ufw
  for port in 22 $ssh_ports 80 443; do ufw allow "$port/tcp" >/dev/null; done
  ufw --force enable
fi

say "Setting up automatic start and the daily backup"
for name in update backup restore open; do install -m 755 "$name.sh" "/usr/local/sbin/store-$name"; done
install -m 644 files/*.service files/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable store.service
systemctl enable --now store-backup.timer

if grep -q '^MONGODB_URI=.*mongodb' /etc/store/store.env; then
  say "The server is ready. Now send the store to it."
else
  say "Almost ready. Write the link of your online database in /etc/store/store.env (MONGODB_URI). Then send the store."
fi
if [[ -n $visitor_password ]]; then
  echo "Until you open the shop, visitors need this login. Write it down, it shows only once:"
  echo "  name: guest    password: $visitor_password"
fi
