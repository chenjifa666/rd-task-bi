/**
 * 写通路探测：用「写入与当前值相同的内容」验证 update-records 的格式是否正确。
 * 成功 = 写通路通了且数据没变；失败 = 格式不对，会报 Failed due to field。
 */
import { listRecords, updateRecord } from "../apps/bridge/src/kdocs";

const target = process.argv[2] ?? "Ib";
const recs = await listRecords();
const rec: any = recs.find((r) => r.id === target);
if (!rec) {
  console.error("找不到记录", target);
  process.exit(1);
}
const status = rec.fields["状态"];
console.log("目标记录:", target, "| 功能:", rec.fields["功能"], "| 状态:", status);
console.log("发送 no-op 更新（状态 = 当前值）...");
const res = await updateRecord(target, { 状态: status });
console.log("返回:", JSON.stringify(res).slice(0, 300));