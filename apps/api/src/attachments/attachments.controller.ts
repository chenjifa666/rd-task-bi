import { Controller, Get, Inject, NotFoundException, Param, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AttachmentsService } from "./attachments.service";

interface ReplyLike {
  header(name: string, value: string): ReplyLike;
  send(payload: Buffer): unknown;
}

@ApiTags("attachments")
@Controller("api/att")
export class AttachmentsController {
  constructor(
    @Inject(AttachmentsService)
    private readonly attachmentsService: AttachmentsService,
  ) {}

  @Get(":id")
  async getAttachment(@Param("id") id: string, @Res() reply: ReplyLike) {
    try {
      const { buffer, mime } = await this.attachmentsService.getBuffer(id);
      return reply
        .header("content-type", mime)
        .header("cache-control", "public, max-age=31536000, immutable")
        .send(buffer);
    } catch (err) {
      throw new NotFoundException((err as Error)?.message ?? "附件不存在");
    }
  }
}
