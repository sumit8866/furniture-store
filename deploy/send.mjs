/* Runs on your computer and talks to the server with SSH.
     npm run server:setup -- root@SERVER shop.example.com   prepares a new server with its own database
     npm run server:setup -- root@SERVER shop.example.com atlas   the same, for an online database
     npm run server:send -- root@SERVER                     sends the store, also for every later change
   Only the code is sent. Your local data (.data) and secret files (.env) stay here. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [job, server, domain = "", database = "here"] = process.argv.slice(2);
const goodServer = /^[a-z_][a-z0-9_-]*@[a-z0-9][a-z0-9.:-]*$/i.test(server ?? "");
const goodDomain = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain);
if (!["setup", "send", "pack"].includes(job) || (job !== "pack" && !goodServer) || (job === "setup" && !(goodDomain && ["here", "atlas"].includes(database)))) {
  console.error("Write it like this:\n  npm run server:setup -- root@SERVER shop.example.com\n  npm run server:send -- root@SERVER");
  process.exit(1);
}

const code = ["deploy", "src", "public", "scripts", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json"];
const root = fileURLToPath(new URL("..", import.meta.url));
const files = (job === "setup" ? ["deploy"] : code).filter((name) => existsSync(root + name));
const admin = 'if [ "$(id -u)" = 0 ]; then run=""; else run=sudo; fi';
const remote =
  job === "setup"
    ? `set -e; ${admin}; d=$(mktemp -d); tar -xzf - -C "$d"; $run bash "$d/deploy/setup.sh" ${domain} ${database}`
    : `set -e; ${admin}; f=$(mktemp); trap 'rm -f "$f"' EXIT; cat > "$f"; $run store-update "$f"`;

const pack = spawn("tar", ["-czf", "-", ...files], { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
const ended = (child, name) =>
  new Promise((resolve) => {
    child.on("error", (error) => (console.error(`${name} could not start: ${error.message}`), resolve(1)));
    child.on("close", (exit) => resolve(exit ?? 1));
  });

if (job === "pack") {
  // For a look at what would be sent: node deploy/send.mjs pack > store.tgz
  pack.stdout.pipe(process.stdout);
  process.exitCode = await ended(pack, "tar");
} else {
  const ssh = spawn("ssh", ["-o", "ServerAliveInterval=30", server, remote], { stdio: ["pipe", "inherit", "inherit"] });
  ssh.stdin.on("error", () => {}); // The connection closed early. SSH says why.
  pack.stdout.pipe(ssh.stdin);
  const [packed, sent] = await Promise.all([ended(pack, "tar"), ended(ssh, "ssh")]);
  process.exitCode = packed || sent;
}
