import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { AuthService } from "../auth/auth.service";

async function main() {
  const username = process.env.SEED_ADMIN_USER || "admin";
  const password = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (!password) {
    throw new Error("请通过环境变量 SEED_ADMIN_PASSWORD 指定管理员初始密码");
  }
  const displayName = process.env.SEED_ADMIN_NAME || "系统管理员";

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["warn", "error"],
  });
  try {
    const authService = app.get(AuthService);
    const user = await authService.ensureUser(username, password, displayName, "ADMIN");
    console.log(`管理员账号已就绪: username=${user.username}, role=${user.role}`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error("初始化管理员失败:", err);
  process.exit(1);
});
