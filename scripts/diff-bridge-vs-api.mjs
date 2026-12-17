/**
 * 新旧接口契约同构对比脚本（默认对比旧桥 :8788 与新 API :8789）
 * 用法：node scripts/diff-bridge-vs-api.mjs
 */
const OLD = process.env.OLD_API || "http://127.0.0.1:8788";
const NEW = process.env.NEW_API || "http://127.0.0.1:8789";

const CASES = [
  "/api/health",
  "/api/meta",
  "/api/stats/overview",
  "/api/stats/people",
  "/api/stats/uat-dates",
  "/api/tasks?page=1&size=20&sort=uatPlan&order=asc",
  "/api/tasks?page=1&size=20&sort=uatPlan&order=desc",
  "/api/tasks?overdue=true&page=1&size=10",
  "/api/tasks?status=%E5%BC%80%E5%8F%91%E4%B8%AD&page=1&size=10",
  "/api/tasks?q=%E4%BC%98%E5%8C%96&page=1&size=10",
];

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json();
  return { status: res.status, body };
}

function stripVolatile(obj) {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(stripVolatile);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (["lastSyncAt", "fetchedAt", "rev", "hasNext"].includes(k)) continue;
    out[k] = stripVolatile(v);
  }
  return out;
}

let failed = 0;
for (const path of CASES) {
  const [a, b] = await Promise.all([getJson(OLD + path), getJson(NEW + path)]);
  if (a.status !== b.status) {
    console.error(`[FAIL] ${path}: status ${a.status} vs ${b.status}`);
    failed++;
    continue;
  }
  const sa = JSON.stringify(stripVolatile(a.body));
  const sb = JSON.stringify(stripVolatile(b.body));
  if (sa !== sb) {
    console.warn(`[DIFF] ${path}:`);
    console.warn("  OLD keys/len:", Object.keys(a.body), sa.length);
    console.warn("  NEW keys/len:", Object.keys(b.body), sb.length);
  } else {
    console.log(`[PASS] ${path}`);
  }
}

if (failed > 0) process.exit(1);
