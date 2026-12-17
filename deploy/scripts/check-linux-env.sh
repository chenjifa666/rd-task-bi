#!/usr/bin/env bash
set -euo pipefail

echo "== OS =="
cat /etc/os-release | head -n 3
uname -m

echo "== Resources =="
free -m | head -n 2
df -h / | tail -n 1
nproc

echo "== Runtime =="
node -v 2>/dev/null || echo "no node"
pnpm -v 2>/dev/null || echo "no pnpm"
mysql --version 2>/dev/null || echo "no mysql"
nginx -v 2>&1 || echo "no nginx"
kdocs-cli --version 2>/dev/null || echo "no kdocs-cli"

echo "== WPS Outbound Check (Critical) =="
curl -s -o /dev/null -w "kdocs=%{http_code} " --max-time 8 https://www.kdocs.cn/ || echo -n "kdocs=FAIL "
curl -s -o /dev/null -w "wpscdn=%{http_code} " --max-time 8 https://wpsai.wpscdn.cn/ || echo -n "wpscdn=FAIL "
curl -s -o /dev/null -w "mcpc=%{http_code}\n" --max-time 8 https://mcp-center.wps.cn/ || echo "mcpc=FAIL"

echo "== Proxy =="
env | grep -i proxy || echo "no proxy env"
