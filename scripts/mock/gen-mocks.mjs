import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dir = dirname(fileURLToPath(import.meta.url));
const cssPath = join(__dir, "mock.css");
const outDir = join(__dir, "..", "..", "docs");

// ── helpers ──────────────────────────────────────────
const C = (s, c = "") => `<span class="co"><i style="background:${s}"></i><span class="ell">${c}</span></span>`;
const TAG = (t) => t === "BUG" ? `<span class="tag bug">BUG</span>` : `<span class="tag">${t}</span>`;
const ST = (cls, label) => `<span class="st ${cls}">${label}</span>`;
const PRI = (p) => `<span class="pri ${p}">${p}</span>`;
const DATE = (d, late) => `<span class="date${late ? " late" : ""}">${d}</span>`;

// company colors
const cc = { A: "#9c3d2a", B: "#2f5d62", C: "#3f6b52", D: "#a9762b", E: "#6e6a63" };
const hc = { "张明": "#2f5d62", "李华": "#9c3d2a", "王芳": "#3f6b52", "赵磊": "#a9762b", "陈静": "#6e6a63" };

function sidebar(extra = "") {
  return `<aside class="rail"><nav class="menu">
  <div class="mgroup">
    <div class="mhead active">视图</div>
    <div class="r-aitem on">全部任务<span class="n">856</span></div>
    <div class="r-aitem">逾期预警<span class="n warn">32</span></div>
  </div>
  <div class="mgroup">
    <div class="mhead open">公司<span class="chev">▸</span></div>
    <div class="mbody">
      <div class="r-aitem sub">${C("#6e6a63","示例公司A")}<span class="n">7</span></div>
      <div class="r-aitem sub">${C("#2f5d62","示例公司B")}<span class="n">82</span></div>
      <div class="r-aitem sub">${C("#3f6b52","示例公司C")}<span class="n">6</span></div>
      <div class="r-aitem sub">${C("#a9762b","示例公司D")}<span class="n">5</span></div>
      <div class="r-aitem sub">${C("#9c3d2a","示例公司E")}<span class="n">756</span></div>
    </div>
  </div>
  <div class="mgroup">
    <div class="mhead open">状态<span class="chev">▸</span></div>
    <div class="mbody">
      <div class="r-aitem sub">${ST("done","已发布")}<span class="n">680</span></div>
      <div class="r-aitem sub">${ST("dev","开发中")}<span class="n">26</span></div>
      <div class="r-aitem sub">${ST("todo","待测试")}<span class="n">6</span></div>
      <div class="r-aitem sub">${ST("todo","待评审")}<span class="n">25</span></div>
      <div class="r-aitem sub">${ST("todo","待设计")}<span class="n">48</span></div>
      <div class="r-aitem sub">${ST("susp","已挂起")}<span class="n">9</span></div>
    </div>
  </div>
  <div class="mgroup">
    <div class="mhead open">处理人<span class="chev">▸</span></div>
    <div class="mbody">
      <div class="r-aitem sub">${C("#6e6a63","张明")}<span class="n">402</span></div>
      <div class="r-aitem sub">${C("#9c3d2a","李华")}<span class="n">280</span></div>
      <div class="r-aitem sub">${C("#3f6b52","王芳")}<span class="n">85</span></div>
      <div class="r-aitem sub">${C("#a9762b","赵磊")}<span class="n">52</span></div>
      <div class="r-aitem sub">${C("#6e6a63","陈静")}<span class="n">37</span></div>
    </div>
  </div>
  ${extra}
  </nav></aside>`;
}

function topbar(total, overdue, syncTime) {
  return `<header class="topbar">
    <div class="mark">TMP</div>
    <div class="brand"><div class="t">产研任务 BI</div><div class="s">WPS LIVE · NO DB</div></div>
    <div class="spacer"></div>
    <div class="chip"><span class="dot"></span>${total} 条</div>
    <div class="chip"><span class="dot warn"></span>逾期 ${overdue}</div>
    <div class="chip"><span class="dot"></span>同步于 ${syncTime}</div>
    <button class="btn">⟳ 同步 WPS</button>
    <button class="btn primary">+ 新建</button>
  </header>`;
}

function kpis(overdue) {
  return `<div class="kpis">
    <div class="kpi"><div class="lbl">在册</div><div class="val">856</div><div class="sub">WPS 实时</div></div>
    <div class="kpi"><div class="lbl">在研</div><div class="val">29</div><div class="sub">开发中 + 排查中</div></div>
    <div class="kpi"><div class="lbl">待办</div><div class="val">163</div><div class="sub">待评审 / 设计 / 开发 / 测试</div></div>
    <div class="kpi warn"><div class="lbl">逾期</div><div class="val">${overdue}</div><div class="sub">计划UAT 已过</div></div>
    <div class="kpi"><div class="lbl">本周发版</div><div class="val">28</div><div class="sub">正式发版 7 天内</div></div>
  </div>`;
}

const rows = [
  ["A1","示例公司E","张明","薪酬","薪资管理","针对 202603 薪资费用核算流程优化","04/23","迭代","P2","done"],
  ["A2","示例公司E","张明","薪酬","薪资管理","工资审批单中美元付款单银行账户编码异常排查","04/23","迭代","P2","done"],
  ["A3","示例公司E","张明","薪酬","薪资管理","薪资录入页面加载性能优化，大数据量时卡顿","04/23","迭代","P2","done"],
  ["A4","示例公司E","张明","薪酬","薪资管理","按月度导出管理费结算表，支持按人员筛选","04/30","需求","P2","done"],
  ["A5","示例公司E","张明","薪酬","薪资管理","年度总成本统计表与项目费用统计表对账","05/14","迭代","P2","done"],
  ["A6","示例公司E","张明","薪酬","薪资管理","奖金科目映射调整，与绩效考核科目统一","05/14","迭代","P2","done"],
  ["A7","示例公司E","李华","人事","人员档案","档案体重字段出现 0 值，增加保存校验","05/28","BUG","P2","done"],
  ["A8","示例公司E","李华","人事","人员档案","证书职务新增到档案阶段，设为必填","05/28","迭代","P2","done"],
  ["A9","示例公司E","张明","人事","人员库","证书下载文件命名规范调整","05/28","迭代","P2","done"],
  ["A10","示例公司E","李华","人事","调配管理","换班名单文件名格式统一","05/28","迭代","P2","done"],
  ["A11","示例公司E","李华","人事","调配管理","岗位简称文案调整，BSN 改为 BOSUN","05/28","迭代","P2","done"],
  ["A12","示例公司E","李华","人事","人员档案","档案列表增加派员公司筛选条件","05/28","迭代","P2","done"],
  ["A13","示例公司E","李华","人事","人员库","人员名单输出重复，排查数据源","05/28","BUG","P2","done"],
  ["A14","示例公司E","李华","人事","系数配置","系数表出现实习等异常字段","05/28","BUG","P2","done"],
  ["A15","示例公司E","李华","人事","培训管理","培训插件底色与表格不对应","05/28","BUG","P2","done"],
  ["A16","示例公司E","李华","人事","梯队管理","梯队详情页与人员库页面不一致","05/28","BUG","P2","done"],
];

function tableRow(r, withAttach=false, withTest=false) {
  const [id,co,owner,mod,fn,desc,uat,type,pri,st] = r;
  const coColor = cc[co.slice(-1)] || "#9c3d2a";
  const ownerColor = hc[owner] || "#6e6a63";
  let attachCell = "";
  if (withAttach) attachCell = `<td><div class="atts"><div class="thumb"><div class="thumb-err">IMG</div></div><span class="att-more">+1</span></div></td>`;
  let testCells = "";
  if (withTest) testCells = `<td class="desc">功能验证通过，无异常</td><td><span class="st done">测试通过</span></td>`;
  const pastCls = st === "todo" ? " past" : "";
  return `<tr class="${pastCls.trim()}">
    <td><span class="cell-id">#${id}</span></td>
    <td>${C(coColor, co)}</td>
    <td>${C(ownerColor, owner)}</td>
    <td><span class="tag">${mod}</span></td>
    <td><span class="title">${fn}</span></td>
    <td><span class="desc">${desc}</span></td>
    ${attachCell}
    <td>${ST(st === "done" ? "done" : "todo", st === "done" ? "已发布" : "待测试")}</td>
    ${testCells}
    <td>${DATE(uat)}</td>
    <td>${TAG(type)}</td>
    <td>${PRI(pri)}</td>
  </tr>`;
}

function pager(total, page=1, perPage=50) {
  const pages = Math.ceil(total / perPage);
  return `<div class="pager">
    <button class="btn">上一页</button>
    <span class="mono">第 ${page} / ${pages} 页 · 共 ${total} 条</span>
    <button class="btn">下一页</button>
    <span class="mono" style="margin-left:auto">${perPage} 条</span>
  </div>`;
}

const thead1 = `<thead><tr>
  <th style="width:66px">记录</th><th style="width:100px">公司</th><th style="width:90px">处理人</th>
  <th style="width:84px">模块</th><th style="width:16%">功能</th><th>功能描述</th>
  <th style="width:80px">状态</th><th style="width:80px">计划UAT ↕</th>
  <th style="width:70px">类型</th><th style="width:64px">优先级 ↕</th>
</tr></thead>`;

const theadAttach = `<thead><tr>
  <th style="width:66px">记录</th><th style="width:100px">公司</th><th style="width:90px">处理人</th>
  <th style="width:84px">模块</th><th style="width:14%">功能</th><th>功能描述</th>
  <th style="width:64px">附件</th>
  <th style="width:80px">状态</th><th style="width:80px">计划UAT</th>
  <th style="width:70px">类型</th><th style="width:64px">优先级</th>
</tr></thead>`;

const theadTest = `<thead><tr>
  <th style="width:60px">记录</th><th style="width:90px">公司</th><th style="width:84px">处理人</th>
  <th style="width:72px">模块</th><th style="width:14%">功能</th><th style="width:20%">功能描述</th>
  <th style="width:70px">状态</th><th style="width:120px">测试结果备注</th><th style="width:80px">测试结果</th>
  <th style="width:72px">计划UAT ↕</th><th style="width:60px">类型</th><th style="width:56px">优先级 ↕</th>
</tr></thead>`;

function pageShell(body, title="mock") {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
  <title>${title}</title>
  <link rel="stylesheet" href="mock.css">
  </head><body><div class="app">${body}</div></body></html>`;
}

// ── 1. preview-light: 浅色主题列表 ───────────────────
function p1() {
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <button class="btn">查询</button>
      <span class="summary">856 条 · 第 1 页 · uatPlan ASC</span>
    </div>
    <div class="tbl-wrap"><table>${thead1}<tbody>${rows.slice(0,16).map(r=>tableRow(r)).join("")}</tbody></table></div>
    ${pager(856)}
  </main></div>`;
  return pageShell(body, "浅色主题");
}

// ── 2. preview-list: 深色侧栏列表 ─────────────────────
function p2() {
  const darkSidebar = `<aside class="rail" style="background:#1a1916;border-right:1px solid #2a2926"><nav class="menu">
    <div class="mgroup"><div class="mhead active" style="color:#9a948b">视图</div>
      <div class="r-aitem on" style="color:#fff;background:#2a2926;border-left-color:#fff">全部任务<span class="n" style="color:#9a948b">856</span></div>
      <div class="r-aitem" style="color:#c9c3b8">逾期预警<span class="n warn">32</span></div>
    </div>
    <div class="mgroup"><div class="mhead open" style="color:#9a948b">公司<span class="chev" style="color:#9a948b">▸</span></div>
      <div class="mbody">
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#6e6a63","示例公司A")}<span class="n" style="color:#9a948b">7</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#2f5d62","示例公司B")}<span class="n" style="color:#9a948b">82</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#3f6b52","示例公司C")}<span class="n" style="color:#9a948b">6</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#a9762b","示例公司D")}<span class="n" style="color:#9a948b">5</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#9c3d2a","示例公司E")}<span class="n" style="color:#9a948b">756</span></div>
      </div>
    </div>
    <div class="mgroup"><div class="mhead open" style="color:#9a948b">状态<span class="chev" style="color:#9a948b">▸</span></div>
      <div class="mbody">
        <div class="r-aitem sub" style="color:#c9c3b8">${ST("done","已发布")}<span class="n" style="color:#9a948b">680</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${ST("dev","开发中")}<span class="n" style="color:#9a948b">26</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${ST("todo","待测试")}<span class="n" style="color:#9a948b">6</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${ST("todo","待评审")}<span class="n" style="color:#9a948b">25</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${ST("todo","待设计")}<span class="n" style="color:#9a948b">48</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${ST("susp","已挂起")}<span class="n" style="color:#9a948b">9</span></div>
      </div>
    </div>
    <div class="mgroup"><div class="mhead open" style="color:#9a948b">处理人<span class="chev" style="color:#9a948b">▸</span></div>
      <div class="mbody">
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#6e6a63","张明")}<span class="n" style="color:#9a948b">402</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#9c3d2a","李华")}<span class="n" style="color:#9a948b">280</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#3f6b52","王芳")}<span class="n" style="color:#9a948b">85</span></div>
        <div class="r-aitem sub" style="color:#c9c3b8">${C("#a9762b","赵磊")}<span class="n" style="color:#9a948b">52</span></div>
      </div>
    </div>
  </nav></aside>`;
  const darkTopbar = `<header class="topbar" style="background:#1a1916;border-bottom:1px solid #2a2926">
    <div class="mark">TMP</div>
    <div class="brand"><div class="t" style="color:#fff">产研任务 BI</div><div class="s">WPS LIVE · NO DB</div></div>
    <div class="spacer"></div>
    <div class="chip"><span class="dot"></span>856 条</div>
    <div class="chip"><span class="dot warn"></span>逾期 32</div>
    <div class="chip"><span class="dot"></span>同步于 12-05 09:20</div>
    <button class="btn" style="background:#2a2926;color:#c9c3b8;border-color:#3a3936">⟳ 同步 WPS</button>
    <button class="btn primary">+ 新建</button>
  </header>`;
  const body = darkTopbar + `<div class="shell">` + darkSidebar + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <button class="btn">查询</button>
      <span class="summary">856 条 · 第 1 页 · UatPlan ASC</span>
    </div>
    <div class="tbl-wrap"><table>${thead1}<tbody>${rows.slice(0,16).map(r=>tableRow(r)).join("")}</tbody></table></div>
    ${pager(856)}
  </main></div>`;
  return pageShell(body, "深色侧栏");
}

// ── 3. preview-filters: 筛选面板展开 ───────────────────
function p3() {
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <div class="select">状态</div>
      <div class="daterange">计划UAT 从 — 到</div>
      <button class="btn">查询</button>
      <span class="summary">856 条 · 第 1 页 · uatPlan ASC</span>
    </div>
    <div class="tbl-wrap"><table>${thead1}<tbody>${rows.slice(0,16).map(r=>tableRow(r)).join("")}</tbody></table></div>
    ${pager(856)}
  </main></div>`;
  return pageShell(body, "筛选");
}

// ── 4. preview-detail: 详情抽屉 ───────────────────────
function p4() {
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <button class="btn">查询</button>
    </div>
    <div class="tbl-wrap" style="max-height:300px"><table>${thead1}<tbody>${rows.slice(0,6).map(r=>tableRow(r)).join("")}</tbody></table></div>
  </main></div>
  <div class="drawer">
    <div class="d-head">
      <div class="k">记录 A1 · 示例公司E / 薪酬</div>
      <h3>薪资管理</h3>
      <button class="d-close">✕</button>
    </div>
    <div class="d-body">
      <div class="dsec">可改字段（直接写回 WPS）</div>
      <div class="field"><div class="fk">状态</div><div class="fv"><div class="lock">已发布</div></div></div>
      <div class="field"><div class="fk">优先级</div><div class="fv"><div class="lock">P2</div></div></div>
      <div class="field"><div class="fk">类型</div><div class="fv"><div class="lock">迭代</div></div></div>
      <div class="field"><div class="fk">模块</div><div class="fv"><div class="lock">薪酬</div></div></div>
      <div class="field"><div class="fk">功能</div><div class="fv">薪资管理</div></div>
      <div class="field"><div class="fk">描述</div><div class="fv"><div class="lock" style="padding:8px 12px;line-height:1.6">针对 202603 薪资费用核算流程优化，调整月度费用分摊逻辑</div></div></div>
      <div class="field"><div class="fk">计划UAT</div><div class="fv mono">2026-04-23</div></div>
      <div class="actions"><button class="btn primary">保存（先看 diff）</button><button class="btn">挂起</button></div>
      <div class="note">保存时先做 dry-run 展示 diff，确认后才写 WPS；写成功后回读该记录覆盖本地缓存。</div>
      <div class="dsec">WPS 原样字段（只读）</div>
      <div class="field"><div class="fk">平台</div><div class="fv">管理端</div></div>
      <div class="field"><div class="fk">发版类型</div><div class="fv">常规发布</div></div>
      <div class="field"><div class="fk">正式发版</div><div class="fv mono">2026-04-23</div></div>
      <div class="field"><div class="fk">后端</div><div class="fv">—</div></div>
      <div class="field"><div class="fk">前端</div><div class="fv">—</div></div>
      <div class="field"><div class="fk">测试</div><div class="fv">陈静</div></div>
      <div class="field"><div class="fk">测试结果</div><div class="fv">测试通过</div></div>
      <div class="field"><div class="fk">进度</div><div class="fv">—</div></div>
      <div class="field"><div class="fk">企业</div><div class="fv">示例公司E</div></div>
    </div>
  </div>`;
  return pageShell(body, "详情");
}

// ── 5. preview-datepicker: 日期选择弹层 ───────────────
function p5() {
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar" style="position:relative">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <div class="daterange" style="color:var(--ink)">2026-12-04 — 2026-12-18</div>
      <button class="btn">查询</button>
      <span class="summary">856 条 · 第 1 页 · uatPlan ASC</span>
      <div class="dp-pop" style="top:42px;left:380px">
        <div class="dp-cal">
          <div class="dp-nav"><button>‹</button><span class="title">2026 年 12 月</span><button>›</button></div>
          <div class="dp-weekdays"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div class="dp-days">${mkMonthDays(2026,12,4,18,5)}</div>
        </div>
        <div class="dp-cal">
          <div class="dp-nav"><button>‹</button><span class="title">2027 年 1 月</span><button>›</button></div>
          <div class="dp-weekdays"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div class="dp-days">${mkMonthDays(2027,1,0,0,0)}</div>
        </div>
      </div>
    </div>
    <div class="tbl-wrap"><table>${thead1}<tbody>${rows.slice(0,16).map(r=>tableRow(r)).join("")}</tbody></table></div>
    ${pager(856)}
  </main></div>`;
  return pageShell(body, "日期选择");
}

function mkMonthDays(year, month, startDay, endDay, today) {
  const first = new Date(year, month - 1, 1);
  const last = new Date(year, month, 0);
  const firstWeekday = first.getDay();
  const prevLast = new Date(year, month - 1, 0).getDate();
  let html = "";
  for (let i = firstWeekday - 1; i >= 0; i--)
    html += `<span class="muted">${prevLast - i}</span>`;
  for (let d = 1; d <= last.getDate(); d++) {
    let cls = "";
    if (d === startDay) cls = "start";
    else if (d === endDay) cls = "end";
    else if (d > startDay && d < endDay) cls = "in-range";
    if (d === today) cls += " today";
    html += `<span class="${cls.trim()}">${d}</span>`;
  }
  const total = firstWeekday + last.getDate();
  const remaining = (7 - total % 7) % 7;
  for (let i = 1; i <= remaining; i++)
    html += `<span class="muted">${i}</span>`;
  return html;
}

// ── 6. preview-attach: 附件列 ─────────────────────────
function p6() {
  const attachRows = [
    ["B1","示例公司E","张明","调配","调配管理","调配计划列表筛选条件调整","11/06","迭代","P1"],
    ["B2","示例公司E","张明","调配","调配管理","调令管理列表样式微调","11/06","迭代","P1"],
    ["B3","示例公司E","张明","调配","调配管理","开上船调令页面增加校验逻辑","11/06","迭代","P1"],
    ["B4","示例公司E","张明","调配","调配管理","调令生效日修改联动提醒","11/06","迭代","P1"],
    ["B5","示例公司E","张明","调配","调配管理","调配计划下船船员在船时长校验","11/06","迭代","P1"],
    ["B6","示例公司E","张明","调配","调配管理","换班区域国家地区改为下拉选择","11/06","迭代","P1"],
    ["B7","示例公司E","张明","调配","调配管理","选派船员增加本船在船校验","11/06","迭代","P1"],
    ["B8","示例公司E","张明","调配","调配管理","选派船员列表多余列删除","11/06","BUG","P1"],
    ["B9","示例公司E","张明","调配","调配管理","选派弹框列表序号显示异常","11/06","BUG","P1"],
    ["B10","示例公司E","张明","调配","调配管理","选派弹框列宽度调整","11/06","迭代","P1"],
    ["B11","示例公司E","张明","调配","调配管理","调令管理文案调整","11/06","迭代","P1"],
    ["B12","示例公司E","张明","调配","调配管理","职务变动调令生成联动处理","11/06","迭代","P1"],
    ["B13","示例公司E","张明","调配","调配管理","调配计划变更后评估跟随调整","11/06","迭代","P1"],
  ];
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" value="调配管理"></div>
      <div class="select">状态</div>
      <div class="daterange">计划UAT 从 — 到</div>
      <button class="btn">查询</button>
      <span class="summary">33 条 · 第 1 页 · uatPlan ASC</span>
    </div>
    <div class="tbl-wrap"><table>${theadAttach}<tbody>${attachRows.map(r=>tableRow(r,true)).join("")}</tbody></table></div>
    ${pager(33,1,50)}
  </main></div>`;
  return pageShell(body, "附件列");
}

// ── 7. preview-attach-detail: 附件详情抽屉 ────────────
function p7() {
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <button class="btn">查询</button>
    </div>
    <div class="tbl-wrap" style="max-height:300px"><table>${thead1}<tbody>${rows.slice(0,8).map(r=>tableRow(r)).join("")}</tbody></table></div>
  </main></div>
  <div class="drawer">
    <div class="d-head">
      <div class="k">记录 B3 · 示例公司B / 调配</div>
      <h3>调配计划</h3>
      <button class="d-close">✕</button>
    </div>
    <div class="d-body">
      <div class="dsec">可改字段（直接写回 WPS）</div>
      <div class="field"><div class="fk">状态</div><div class="fv"><div class="lock">已发布</div></div></div>
      <div class="field"><div class="fk">优先级</div><div class="fv"><div class="lock">P0</div></div></div>
      <div class="field"><div class="fk">类型</div><div class="fv"><div class="lock">需求</div></div></div>
      <div class="field"><div class="fk">模块</div><div class="fv"><div class="lock">调配</div></div></div>
      <div class="field"><div class="fk">功能</div><div class="fv">调配计划</div></div>
      <div class="field"><div class="fk">描述</div><div class="fv"><div class="lock" style="padding:8px 12px;line-height:1.6">在调配计划列表中增加上船船员和下船船员出发地信息展示</div></div></div>
      <div class="field"><div class="fk">计划UAT</div><div class="fv mono">2026-11-20</div></div>
      <div class="actions"><button class="btn primary">保存（先看 diff）</button><button class="btn">挂起</button></div>
      <div class="note">保存时先做 dry-run 展示 diff，确认后才写 WPS；写成功后回读该记录覆盖本地缓存。</div>
      <div class="dsec">WPS 原样字段（只读）</div>
      <div class="field"><div class="fk">平台</div><div class="fv">—</div></div>
      <div class="field"><div class="fk">发版类型</div><div class="fv">常规发布</div></div>
      <div class="field"><div class="fk">正式发版</div><div class="fv mono">2026-11-20</div></div>
      <div class="field"><div class="fk">后端</div><div class="fv">赵磊</div></div>
      <div class="field"><div class="fk">前端</div><div class="fv">王芳</div></div>
      <div class="field"><div class="fk">测试</div><div class="fv">陈静</div></div>
      <div class="field"><div class="fk">测试结果</div><div class="fv">测试通过</div></div>
      <div class="field"><div class="fk">进度</div><div class="fv">100%</div></div>
      <div class="field"><div class="fk">企业</div><div class="fv">示例公司B</div></div>
      <div class="dsec">附件（2）</div>
      <div class="att-grid">
        <div class="att-big"><div class="att-file">调配计划截图.png</div></div>
        <div class="att-big"><div class="att-file">需求说明.docx</div></div>
      </div>
    </div>
  </div>`;
  return pageShell(body, "附件详情");
}

// ── 8. preview-people-menu: 处理人菜单展开 ────────────
function p8() {
  const body = topbar(856, 32, "12-05 09:20") + `<div class="shell">` + sidebar() + `
  <main class="main">
    ${kpis(32)}
    <div class="toolbar">
      <div class="search"><input class="input" placeholder="搜索 功能 / 描述 / 公司 / 处理人"></div>
      <button class="btn">查询</button>
      <span class="summary">856 条 · 第 1 页 · uatPlan ASC</span>
    </div>
    <div class="tbl-wrap"><table>${thead1}<tbody>${rows.slice(0,16).map(r=>tableRow(r)).join("")}</tbody></table></div>
    ${pager(856)}
  </main></div>`;
  return pageShell(body, "处理人菜单");
}

// ── screenshot runner ─────────────────────────────────
const pages = [
  { name: "preview-light", html: p1(), w: 1440, h: 900 },
  { name: "preview-list", html: p2(), w: 1440, h: 900 },
  { name: "preview-filters", html: p3(), w: 1440, h: 900 },
  { name: "preview-detail", html: p4(), w: 1440, h: 900 },
  { name: "preview-datepicker", html: p5(), w: 1440, h: 900 },
  { name: "preview-attach", html: p6(), w: 1440, h: 900 },
  { name: "preview-attach-detail", html: p7(), w: 1440, h: 900 },
  { name: "preview-people-menu", html: p8(), w: 1440, h: 900 },
];

const browser = await chromium.launch();
for (const p of pages) {
  const htmlPath = join(__dir, p.name + ".html");
  writeFileSync(htmlPath, p.html, "utf-8");
  const page = await browser.newPage({ viewport: { width: p.w, height: p.h }, deviceScaleFactor: 2 });
  await page.goto("file:///" + htmlPath.replace(/\\/g, "/"));
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(outDir, p.name + ".png"), fullPage: false });
  await page.close();
  console.log("✓ " + p.name);
}
await browser.close();
console.log("All done.");
