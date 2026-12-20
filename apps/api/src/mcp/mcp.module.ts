import { Module } from "@nestjs/common";
import { TasksModule } from "../tasks/tasks.module";
import { McpController } from "./mcp.controller";
import { McpService } from "./mcp.service";

@Module({
  imports: [TasksModule],
  controllers: [McpController],
  providers: [McpService],
})
export class McpModule {}
