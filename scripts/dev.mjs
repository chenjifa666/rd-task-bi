/**
 * 同时起 bridge 和 web（不引第三方并发工具，避免依赖源里没有的包）。
 * 用法：pnpm dev
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const isWin = process.platform === "win32";
const lan = process.argv.includes("--lan");   // pnpm dev:lan → 局域网可访问

const children = [];
function run(name, cwd, color, extra = []) {
  const p = spawn(isWin ? "pnpm.cmd" : "pnpm", ["-C", cwd, "dev", ...extra], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
    env: { ...process.env, FORCE_COLOR: "1" },
  });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream) =>
    stream.on("data", (b) => {
      for (const line of b.toString().split(/\r?\n/)) {
        if (line.trim()) console.log(tag + line);
      }
    });
  pipe(p.stdout);
  pipe(p.stderr);
  p.on("exit", (code) => {
    console.log(`${tag}exited with ${code}`);
    shutdown();
  });
  children.push(p);
}

function shutdown() {
  for (const c of children) {
    if (!c.killed) c.kill();
  }
}

process.on("SIGINT", () => {
  shutdown();
  process.exit(0);
});

run("bridge", "apps/bridge", "36");
run("web", "apps/web", "32", lan ? ["--", "--host", "0.0.0.0"] : []);
if (lan) {
  const nets = (await import("node:os")).networkInterfaces();
  const ips = Object.values(nets).flat().filter((n) => n && n.family === "IPv4" && !n.internal).map((n) => n.address);
  console.log(`\x1b[32m[lan]\x1b[0m 局域网访问：${ips.map((ip) => `http://${ip}:5180`).join("  ") || "(未找到网卡)"}`);
}