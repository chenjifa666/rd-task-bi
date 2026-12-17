import {
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Roles } from "../common/auth.decorators";
import { SyncService } from "./sync.service";

@ApiTags("sync")
@Controller("api")
export class SyncController {
  constructor(@Inject(SyncService) private readonly syncService: SyncService) {}

  @Post("sync")
  @Roles("ADMIN", "PM")
  @HttpCode(200)
  async triggerSync(@Query("async") isAsync?: string) {
    if (isAsync === "true") {
      return this.syncService.startLiveSyncAsync();
    }
    return this.syncService.runLiveSync("MANUAL");
  }

  @Get("sync/status")
  async getStatus() {
    return this.syncService.getStatus();
  }

  @Get("sync/runs")
  async listRuns(
    @Query("page") page?: string,
    @Query("size") size?: string,
  ) {
    return this.syncService.listRuns(Number(page) || 1, Number(size) || 20);
  }

  @Get("sync/runs/:id")
  async getRun(@Param("id", ParseIntPipe) id: number) {
    const run = await this.syncService.getRun(id);
    if (!run) throw new NotFoundException("同步记录不存在");
    return run;
  }

  @Post("sync/reprocess")
  @Roles("ADMIN")
  async reprocess() {
    return this.syncService.reprocessFromOds();
  }
}
