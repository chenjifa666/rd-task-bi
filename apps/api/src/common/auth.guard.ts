import crypto from "node:crypto";
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { UserRole } from "@prisma/client";
import { canAccessExtSheets, ENV } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { AuthUser, IS_PUBLIC_KEY, ROLES_KEY } from "./auth.decorators";

const API_KEY_PREFIX = "immp_k_";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  private toAuthUser(
    dbUser: {
      id: number;
      username: string;
      displayName: string;
      role: UserRole;
      wpsOwnerName: string | null;
      wpsAccount: string | null;
      defaultOwnerRole: AuthUser["defaultOwnerRole"];
      companies: Array<{ companyId: number; company: { name: string } }>;
    },
    authType: "jwt" | "api_key",
  ): AuthUser {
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
      authType,
      canViewExtSheets: canAccessExtSheets(dbUser),
    };
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const token = this.extractToken(req);

    let user: AuthUser | null = null;
    if (token?.startsWith(API_KEY_PREFIX)) {
      const keyHash = crypto.createHash("sha256").update(token).digest("hex");
      const apiKey = await this.prisma.apiKey.findUnique({
        where: { keyHash },
        include: {
          user: {
            include: {
              companies: {
                include: { company: { select: { id: true, name: true } } },
              },
            },
          },
        },
      });
      const notExpired = !apiKey?.expiresAt || apiKey.expiresAt > new Date();
      if (apiKey && !apiKey.revokedAt && notExpired && apiKey.user.isActive) {
        user = this.toAuthUser(apiKey.user, "api_key");
        this.prisma.apiKey
          .update({
            where: { id: apiKey.id },
            data: { lastUsedAt: new Date() },
          })
          .catch(() => undefined);
      }
    } else if (token) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sub: number }>(token, {
          secret: ENV.jwtSecret,
        });
        const dbUser = await this.prisma.user.findUnique({
          where: { id: payload.sub },
          include: {
            companies: {
              include: { company: { select: { id: true, name: true } } },
            },
          },
        });
        if (dbUser && dbUser.isActive) {
          user = this.toAuthUser(dbUser, "jwt");
        }
      } catch {
        user = null;
      }
    }

    if (!user) {
      if (!ENV.authRequired) {
        user = {
          id: 0,
          username: "local:dev",
          displayName: "本地开发",
          role: "ADMIN",
          wpsOwnerName: null,
          wpsAccount: null,
          defaultOwnerRole: null,
          companyIds: [],
          companyNames: [],
          authType: "anonymous",
          canViewExtSheets: canAccessExtSheets(null),
        };
      } else {
        throw new UnauthorizedException("未登录或登录已过期");
      }
    }

    req.user = user;

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRoles?.length && !requiredRoles.includes(user.role)) {
      throw new ForbiddenException("无权执行该操作");
    }

    return true;
  }

  private extractToken(req: any): string | null {
    const cookieToken = req.cookies?.immp_token;
    if (typeof cookieToken === "string" && cookieToken) return cookieToken;
    const auth = req.headers?.authorization;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      return auth.slice(7).trim();
    }
    return null;
  }
}
