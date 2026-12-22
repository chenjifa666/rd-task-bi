import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ScheduleModule } from "@nestjs/schedule";
import { AttachmentsModule } from "./attachments/attachments.module";
import { AuthModule } from "./auth/auth.module";
import { AuthGuard } from "./common/auth.guard";
import { HttpExceptionFilter } from "./common/http-exception.filter";
import { TraceInterceptor } from "./common/trace.interceptor";
import { ENV } from "./config/env";
import { KdocsModule } from "./kdocs/kdocs.module";
import { McpModule } from "./mcp/mcp.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ExtSheetsModule } from "./sheets/sheets.module";
import { StatsModule } from "./stats/stats.module";
import { SyncModule } from "./sync/sync.module";
import { TasksModule } from "./tasks/tasks.module";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    JwtModule.register({ global: true, secret: ENV.jwtSecret }),
    PrismaModule,
    KdocsModule,
    SyncModule,
    TasksModule,
    StatsModule,
    AttachmentsModule,
    AuthModule,
    McpModule,
    ExtSheetsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TraceInterceptor },
  ],
})
export class AppModule {}
