import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthUser, CurrentUser, Public, Roles } from "../common/auth.decorators";
import { ENV } from "../config/env";
import { AuthService } from "./auth.service";

interface CookieReplyLike {
  setCookie(name: string, value: string, opts: Record<string, unknown>): void;
  clearCookie(name: string, opts: Record<string, unknown>): void;
}

@ApiTags("auth")
@Controller("api")
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Public()
  @Post("auth/login")
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: CookieReplyLike,
  ) {
    const { token, user } = await this.authService.login(body);
    reply.setCookie("immp_token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
      ...(ENV.cookieDomain ? { domain: ENV.cookieDomain } : {}),
    });
    return { user, token };
  }

  @Public()
  @Post("auth/logout")
  @HttpCode(200)
  logout(@Res({ passthrough: true }) reply: CookieReplyLike) {
    reply.clearCookie("immp_token", { path: "/" });
    return { ok: true };
  }

  @Get("auth/me")
  me(@CurrentUser() user?: AuthUser) {
    return { user, authRequired: ENV.authRequired };
  }

  @Patch("auth/profile")
  async updateProfile(@Body() body: unknown, @CurrentUser() user?: AuthUser) {
    const updated = await this.authService.updateProfile(user?.id ?? 0, body);
    return { user: updated };
  }

  @Post("auth/change-password")
  @HttpCode(200)
  changePassword(@Body() body: unknown, @CurrentUser() user?: AuthUser) {
    return this.authService.changePassword(user?.id ?? 0, body);
  }

  @Get("auth/api-keys")
  listMyApiKeys(@CurrentUser() user?: AuthUser) {
    return this.authService.listMyApiKeys(user?.id ?? 0);
  }

  @Post("auth/api-keys")
  createMyApiKey(@Body() body: unknown, @CurrentUser() user?: AuthUser) {
    return this.authService.createMyApiKey(user?.id ?? 0, body);
  }

  @Delete("auth/api-keys/:id")
  revokeMyApiKey(
    @Param("id", ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.authService.revokeMyApiKey(user?.id ?? 0, id);
  }

  @Get("preferences/:pageKey")
  getViewConfig(
    @Param("pageKey") pageKey: string,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.authService.getViewConfig(user?.id ?? 0, pageKey);
  }

  @Put("preferences/:pageKey")
  @HttpCode(200)
  saveViewConfig(
    @Param("pageKey") pageKey: string,
    @Body() body: unknown,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.authService.saveViewConfig(user?.id ?? 0, pageKey, body);
  }

  @Delete("preferences/:pageKey")
  deleteViewConfig(
    @Param("pageKey") pageKey: string,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.authService.deleteViewConfig(user?.id ?? 0, pageKey);
  }

  @Get("audit")
  @Roles("ADMIN", "PM")
  audit(
    @Query("taskId") taskId?: string,
    @Query("actor") actor?: string,
    @Query("page") page?: string,
    @Query("size") size?: string,
  ) {
    return this.authService.listAudit({
      taskId,
      actor,
      page: Number(page) || 1,
      size: Number(size) || 50,
    });
  }

  @Get("admin/users")
  @Roles("ADMIN")
  listUsers() {
    return this.authService.listUsers();
  }

  @Post("admin/users")
  @Roles("ADMIN")
  createUser(@Body() body: unknown) {
    return this.authService.createUserByAdmin(body);
  }

  @Patch("admin/users/:id")
  @Roles("ADMIN")
  updateUser(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.authService.updateUserByAdmin(id, body, user?.id ?? 0);
  }

  @Post("admin/users/:id/reset-password")
  @Roles("ADMIN")
  @HttpCode(200)
  resetUserPassword(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: unknown,
  ) {
    return this.authService.resetPasswordByAdmin(id, body);
  }

  @Delete("admin/users/:id")
  @Roles("ADMIN")
  deleteUser(
    @Param("id", ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.authService.deleteUserByAdmin(id, user?.id ?? 0);
  }
}
