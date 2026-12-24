import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import type { OwnerRole, UserRole } from "@prisma/client";

export const IS_PUBLIC_KEY = "isPublic";
export const ROLES_KEY = "roles";

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  wpsOwnerName: string | null;
  wpsAccount: string | null;
  defaultOwnerRole: OwnerRole | null;
  companyIds: number[];
  companyNames: string[];
  authType?: "jwt" | "api_key" | "anonymous";
  canViewExtSheets?: boolean;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
    const req = ctx.switchToHttp().getRequest();
    return req.user;
  },
);
