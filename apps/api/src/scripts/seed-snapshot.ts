import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { SyncService } from "../sync/sync.service";

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["log", "warn", "error"],
  });
  try {
    const syncService = app.get(SyncService);
    const res = await syncService.importSnapshot();
    console.log("快照导入完成:", JSON.stringify(res, null, 2));
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error("快照导入失败:", err);
  process.exit(1);
});
