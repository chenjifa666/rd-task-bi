import "reflect-metadata";
import cookie from "@fastify/cookie";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { ENV } from "./config/env";

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
  );

  await app.register(cookie as any);
  app.enableCors({
    origin: ENV.corsOrigin,
    credentials: true,
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle("产研任务 BI API")
    .setDescription("NestJS + Fastify + Prisma + MySQL 8 正式后端")
    .setVersion("0.1.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("docs", app, document);

  app.enableShutdownHooks();

  await app.listen(ENV.port, ENV.host);
  Logger.log(
    `[api] http://${ENV.host === "0.0.0.0" ? "127.0.0.1" : ENV.host}:${ENV.port}  (Swagger: /docs, AUTH_REQUIRED=${ENV.authRequired}, SYNC_ENABLED=${ENV.syncEnabled}, SYNC_CRON=${ENV.syncCron})`,
    "Bootstrap",
  );
}

bootstrap();
