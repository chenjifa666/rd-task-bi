import crypto from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { OwnerRole, UserRole } from "@prisma/client";
import {
  AdminCreateUserSchema,
  AdminResetPasswordSchema,
  AdminUpdateUserSchema,
  ChangePasswordBodySchema,
  CreateApiKeySchema,
  LoginBodySchema,
  TasksViewConfigSchema,
  UpdateProfileBodySchema,
  ViewConfigPageKeySchema,
} from "@immp/shared";
import type { AuthUser } from "../common/auth.decorators";
import { canAccessExtSheets, ENV } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwtService: JwtService,
  ) {}

  private toAuthUser(dbUser: {
    id: number;
    username: string;
    displayName: string;
    role: UserRole;
    wpsOwnerName: string | null;
    wpsAccount: string | null;
    defaultOwnerRole: OwnerRole | null;
    companies: Array<{ companyId: number; company: { name: string } }>;
  }): AuthUser {
    return {
      id: dbUser.id,
      username: dbUser.username,
      displayName: dbUser.displayName,
      role: dbUser.role,
      wpsOwnerName: dbUser.wpsOwnerName,
      wpsAccount: dbUser.wpsAccount,
      defaultOwnerRole: dbUser.defaultOwnerRole,
      companyIds: dbUser.companies.map((c) => c.companyId),
      companyNames: dbUser.companies.map((c) => c.company.name),
      canViewExtSheets: canAccessExtSheets(dbUser),
    };
  }

  private toAdminUserDto(u: {
    id: number;
    username: string;
    displayName: string;
    role: UserRole;
    wpsOwnerName: string | null;
    wpsAccount: string | null;
    defaultOwnerRole: OwnerRole | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      isAdmin: u.role === "ADMIN",
      wpsOwnerName: u.wpsOwnerName,
      wpsAccount: u.wpsAccount,
      defaultOwnerRole: u.defaultOwnerRole,
      isActive: u.isActive,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    };
  }

  async login(rawBody: unknown) {
    const parsed = LoginBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { username: parsed.data.username },
      include: {
        companies: { include: { company: { select: { name: true } } } },
      },
    });
    if (!user || !user.isActive || !verifyPassword(parsed.data.password, user.passwordHash)) {
      throw new UnauthorizedException("用户名或密码错误");
    }

    const token = await this.jwtService.signAsync(
      { sub: user.id, role: user.role },
      { secret: ENV.jwtSecret, expiresIn: "7d" },
    );

    return {
      token,
      user: this.toAuthUser(user),
    };
  }

  async updateProfile(userId: number, rawBody: unknown) {
    if (!userId) {
      throw new BadRequestException("当前为本地免密模式，请先登录具体账号后再保存个人资料");
    }
    const parsed = UpdateProfileBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const data: {
      displayName?: string;
      wpsOwnerName?: string | null;
      wpsAccount?: string | null;
      defaultOwnerRole?: OwnerRole | null;
    } = {};
    if (parsed.data.displayName !== undefined) {
      data.displayName = parsed.data.displayName;
    }
    if (parsed.data.wpsOwnerName !== undefined) {
      data.wpsOwnerName = parsed.data.wpsOwnerName || null;
    }
    if (parsed.data.wpsAccount !== undefined) {
      data.wpsAccount = parsed.data.wpsAccount || null;
    }
    if (parsed.data.defaultOwnerRole !== undefined) {
      data.defaultOwnerRole = parsed.data.defaultOwnerRole ?? null;
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: {
        companies: { include: { company: { select: { name: true } } } },
      },
    });
    return this.toAuthUser(updated);
  }

  async changePassword(userId: number, rawBody: unknown) {
    if (!userId) {
      throw new BadRequestException("当前为本地免密模式，请先登录具体账号后再修改密码");
    }
    const parsed = ChangePasswordBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("账号不存在或已停用");
    }
    if (!verifyPassword(parsed.data.oldPassword, user.passwordHash)) {
      throw new BadRequestException("当前密码不正确");
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(parsed.data.newPassword) },
    });
    return { ok: true };
  }

  async listUsers() {
    const rows = await this.prisma.user.findMany({
      orderBy: [{ role: "asc" }, { id: "asc" }],
    });
    return { items: rows.map((u) => this.toAdminUserDto(u)) };
  }

  async createUserByAdmin(rawBody: unknown) {
    const parsed = AdminCreateUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const d = parsed.data;
    const exists = await this.prisma.user.findUnique({
      where: { username: d.username },
      select: { id: true },
    });
    if (exists) {
      throw new ConflictException(`账号「${d.username}」已存在`);
    }

    const created = await this.prisma.user.create({
      data: {
        username: d.username,
        displayName: d.displayName,
        passwordHash: hashPassword(d.password),
        role: d.isAdmin ? "ADMIN" : "DEV",
        wpsOwnerName: d.wpsOwnerName || null,
        wpsAccount: d.wpsAccount || null,
        defaultOwnerRole: d.defaultOwnerRole ?? null,
        isActive: true,
      },
    });
    return { user: this.toAdminUserDto(created) };
  }

  async updateUserByAdmin(
    targetId: number,
    rawBody: unknown,
    operatorId: number,
  ) {
    const parsed = AdminUpdateUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const existing = await this.prisma.user.findUnique({
      where: { id: targetId },
    });
    if (!existing) throw new NotFoundException("用户不存在");

    const d = parsed.data;
    if (operatorId > 0 && targetId === operatorId) {
      if (d.isActive === false) {
        throw new BadRequestException("不能停用当前正在登录的管理员账号");
      }
      if (d.isAdmin === false) {
        throw new BadRequestException("不能取消当前正在登录账号的管理员权限");
      }
    }

    if (
      existing.role === "ADMIN" &&
      (d.isAdmin === false || d.isActive === false)
    ) {
      const otherAdmins = await this.prisma.user.count({
        where: { role: "ADMIN", isActive: true, id: { not: targetId } },
      });
      if (otherAdmins === 0) {
        throw new BadRequestException("系统至少需要保留一个启用的管理员账号");
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: {
        ...(d.displayName !== undefined ? { displayName: d.displayName } : {}),
        ...(d.isAdmin !== undefined ? { role: d.isAdmin ? "ADMIN" : "DEV" } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(d.wpsOwnerName !== undefined ? { wpsOwnerName: d.wpsOwnerName || null } : {}),
        ...(d.wpsAccount !== undefined ? { wpsAccount: d.wpsAccount || null } : {}),
        ...(d.defaultOwnerRole !== undefined ? { defaultOwnerRole: d.defaultOwnerRole ?? null } : {}),
      },
    });
    return { user: this.toAdminUserDto(updated) };
  }

  async resetPasswordByAdmin(targetId: number, rawBody: unknown) {
    const parsed = AdminResetPasswordSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const existing = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException("用户不存在");

    await this.prisma.user.update({
      where: { id: targetId },
      data: { passwordHash: hashPassword(parsed.data.newPassword) },
    });
    return { ok: true };
  }

  async deleteUserByAdmin(targetId: number, operatorId: number) {
    if (operatorId > 0 && targetId === operatorId) {
      throw new BadRequestException("不能删除当前正在登录的管理员账号");
    }
    const existing = await this.prisma.user.findUnique({
      where: { id: targetId },
    });
    if (!existing) throw new NotFoundException("用户不存在");
    if (existing.role === "ADMIN") {
      const otherAdmins = await this.prisma.user.count({
        where: { role: "ADMIN", isActive: true, id: { not: targetId } },
      });
      if (otherAdmins === 0) {
        throw new BadRequestException("不能删除最后一个管理员账号");
      }
    }
    await this.prisma.user.delete({ where: { id: targetId } });
    return { ok: true, deletedId: targetId };
  }

  async ensureUser(
    username: string,
    password: string,
    displayName: string,
    role: UserRole = "ADMIN",
  ) {
    const passwordHash = hashPassword(password);
    return this.prisma.user.upsert({
      where: { username },
      create: { username, displayName, passwordHash, role, isActive: true },
      update: { displayName, passwordHash, role, isActive: true },
    });
  }

  async listMyApiKeys(userId: number) {
    if (!userId) {
      throw new BadRequestException("当前为本地免密模式，请先登录具体账号后再管理 MCP Key");
    }
    const items = await this.prisma.apiKey.findMany({
      where: { userId },
      orderBy: [{ revokedAt: "asc" }, { id: "desc" }],
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
    return { items };
  }

  async createMyApiKey(userId: number, rawBody: unknown) {
    if (!userId) {
      throw new BadRequestException("当前为本地免密模式，请先登录具体账号后再创建 MCP Key");
    }
    const parsed = CreateApiKeySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }

    const plainKey = `immp_k_${crypto.randomBytes(24).toString("base64url")}`;
    const keyPrefix = plainKey.slice(0, 14);
    const keyHash = crypto.createHash("sha256").update(plainKey).digest("hex");

    const created = await this.prisma.apiKey.create({
      data: {
        userId,
        name: parsed.data.name,
        keyPrefix,
        keyHash,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return { apiKey: created, plainKey };
  }

  async revokeMyApiKey(userId: number, keyId: number) {
    if (!userId) {
      throw new BadRequestException("当前为本地免密模式，请先登录具体账号");
    }
    const existing = await this.prisma.apiKey.findUnique({
      where: { id: keyId },
      select: { id: true, userId: true, revokedAt: true },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException("API Key 不存在");
    }
    if (!existing.revokedAt) {
      await this.prisma.apiKey.update({
        where: { id: keyId },
        data: { revokedAt: new Date() },
      });
    }
    return { ok: true, id: keyId };
  }

  async getViewConfig(userId: number, rawPageKey: string) {
    const keyParsed = ViewConfigPageKeySchema.safeParse(rawPageKey);
    if (!keyParsed.success) {
      throw new BadRequestException("不支持的页面配置标识");
    }
    const pageKey = keyParsed.data;
    if (!userId) {
      return { pageKey, config: null, updatedAt: null, persisted: false };
    }
    const row = await this.prisma.userViewConfig.findUnique({
      where: { userId_pageKey: { userId, pageKey } },
    });
    if (!row) {
      return { pageKey, config: null, updatedAt: null, persisted: true };
    }
    const parsed = TasksViewConfigSchema.safeParse(row.configJson);
    return {
      pageKey,
      config: parsed.success ? parsed.data : null,
      updatedAt: row.updatedAt,
      persisted: true,
    };
  }

  async saveViewConfig(userId: number, rawPageKey: string, rawBody: unknown) {
    const keyParsed = ViewConfigPageKeySchema.safeParse(rawPageKey);
    if (!keyParsed.success) {
      throw new BadRequestException("不支持的页面配置标识");
    }
    const pageKey = keyParsed.data;
    const candidate =
      rawBody && typeof rawBody === "object" && "config" in rawBody
        ? (rawBody as { config: unknown }).config
        : rawBody;
    const parsed = TasksViewConfigSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const config = parsed.data;
    if (!userId) {
      return { pageKey, config, updatedAt: null, persisted: false };
    }
    const saved = await this.prisma.userViewConfig.upsert({
      where: { userId_pageKey: { userId, pageKey } },
      create: {
        userId,
        pageKey,
        configJson: config,
      },
      update: {
        configJson: config,
      },
    });
    return {
      pageKey,
      config,
      updatedAt: saved.updatedAt,
      persisted: true,
    };
  }

  async deleteViewConfig(userId: number, rawPageKey: string) {
    const keyParsed = ViewConfigPageKeySchema.safeParse(rawPageKey);
    if (!keyParsed.success) {
      throw new BadRequestException("不支持的页面配置标识");
    }
    const pageKey = keyParsed.data;
    if (!userId) {
      return { ok: true, pageKey, persisted: false };
    }
    await this.prisma.userViewConfig.deleteMany({
      where: { userId, pageKey },
    });
    return { ok: true, pageKey, persisted: true };
  }

  async listAudit(params: { taskId?: string; actor?: string; page?: number; size?: number }) {
    const take = Math.min(Math.max(params.size ?? 50, 1), 200);
    const skip = (Math.max(params.page ?? 1, 1) - 1) * take;
    const where: any = {};
    if (params.actor) where.actor = params.actor;
    if (params.taskId) where.task = { wpsRecordId: params.taskId };

    const [items, total] = await Promise.all([
      this.prisma.taskChange.findMany({
        where,
        include: {
          task: { select: { wpsRecordId: true, feature: true } },
        },
        orderBy: { id: "desc" },
        take,
        skip,
      }),
      this.prisma.taskChange.count({ where }),
    ]);

    return {
      total,
      page: params.page ?? 1,
      size: take,
      items: items.map((i) => ({
        id: i.id,
        taskId: i.task.wpsRecordId,
        feature: i.task.feature,
        field: i.field,
        before: i.before,
        after: i.after,
        actor: i.actor,
        source: i.source,
        createdAt: i.createdAt,
      })),
    };
  }
}
