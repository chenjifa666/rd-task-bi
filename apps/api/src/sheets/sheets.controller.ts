import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthUser, CurrentUser } from "../common/auth.decorators";
import { canAccessExtSheets } from "../config/env";
import { ExtSheetsService } from "./sheets.service";

@ApiTags("ext-sheets")
@Controller("api/ext-sheets")
export class ExtSheetsController {
  constructor(@Inject(ExtSheetsService) private readonly extSheets: ExtSheetsService) {}

  private assertAccess(user?: AuthUser) {
    if (!canAccessExtSheets(user)) {
      throw new ForbiddenException("暂无该工作表视图访问权限");
    }
  }

  /** 工作表目录（读取本地 MySQL） */
  @Get("sheets")
  listSheets(@CurrentUser() user?: AuthUser) {
    this.assertAccess(user);
    return this.extSheets.listSheets();
  }

  /** 单个工作表数据（读取本地 MySQL） */
  @Get("sheets/:sheetId")
  getSheet(
    @Param("sheetId", ParseIntPipe) sheetId: number,
    @CurrentUser() user?: AuthUser,
  ) {
    this.assertAccess(user);
    return this.extSheets.getSheet(sheetId);
  }

  /** 扩展表同步状态 */
  @Get("sync/status")
  syncStatus(@CurrentUser() user?: AuthUser) {
    this.assertAccess(user);
    return this.extSheets.syncStatus();
  }

  /** 使用独立 WPS 凭证同步全量工作表至 MySQL */
  @Post("sync")
  @HttpCode(200)
  sync(@CurrentUser() user?: AuthUser) {
    this.assertAccess(user);
    return this.extSheets.syncAll(user?.username || "manual");
  }
}
