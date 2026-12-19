import crypto from "node:crypto";
import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { UserRole } from "@prisma/client";
import {
  ChangePasswordBodySchema,
  LoginBodySchema,
  UpdateProfileBodySchema,
} from "@immp/shared";
import type { AuthUser } from "../common/auth.decorators";
import { ENV } from "../config/env";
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
    companies: Array<{ companyId: number; company: { name: string } }>;
  }): AuthUser {
    return {
      id: dbUser.id,
      username: dbUser.username,
      displayName: dbUser.displayName,
      role: dbUser.role,
      wpsOwnerName: dbUser.wpsOwnerName,
      wpsAccount: dbUser.wpsAccount,
      companyIds: dbUser.companies.map((c) => c.companyId),
      companyNames: dbUser.companies.map((c) => c.company.name),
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
