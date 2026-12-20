import { Body, Controller, Inject, Post, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthUser, CurrentUser } from "../common/auth.decorators";
import { McpService } from "./mcp.service";

interface FastifyReplyLike {
  code(statusCode: number): FastifyReplyLike;
  send(payload?: unknown): void;
}

@ApiTags("mcp")
@Controller("mcp")
export class McpController {
  constructor(@Inject(McpService) private readonly mcpService: McpService) {}

  @Post()
  async handle(
    @Body() body: unknown,
    @CurrentUser() user: AuthUser | undefined,
    @Res() reply: FastifyReplyLike,
  ) {
    const out = await this.mcpService.handleRpc(body, user);
    if (out.payload === null) {
      reply.code(out.status).send();
      return;
    }
    reply.code(out.status).send(out.payload);
  }
}
