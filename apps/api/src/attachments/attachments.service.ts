import fs from "node:fs";
import path from "node:path";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { ENV } from "../config/env";
import { KdocsService } from "../kdocs/kdocs.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AttachmentsService {
  private readonly attDir = path.join(ENV.dataDir, "att-cache");
  private readonly inflight = new Map<string, Promise<Buffer>>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(KdocsService) private readonly kdocs: KdocsService,
  ) {}

  async mimeOf(uploadId: string): Promise<string> {
    const att = await this.prisma.attachment.findFirst({
      where: { uploadId },
      select: { mime: true },
    });
    if (att?.mime && att.mime.startsWith("image/")) return att.mime;
    return "image/png";
  }

  async getBuffer(uploadId: string): Promise<{ buffer: Buffer; mime: string }> {
    const safeId = path.basename(uploadId);
    const cached = path.join(this.attDir, safeId);
    const mime = await this.mimeOf(safeId);

    if (fs.existsSync(cached)) {
      return { buffer: fs.readFileSync(cached), mime };
    }

    let job = this.inflight.get(safeId);
    if (!job) {
      job = (async () => {
        const url = await this.kdocs.attachmentUrl(safeId);
        const res = await fetch(url);
        if (!res.ok) {
          throw new NotFoundException(`附件下载失败 HTTP ${res.status}`);
        }
        const buf = Buffer.from(await res.arrayBuffer());
        fs.mkdirSync(this.attDir, { recursive: true });
        fs.writeFileSync(cached, buf);
        return buf;
      })().finally(() => {
        this.inflight.delete(safeId);
      });
      this.inflight.set(safeId, job);
    }

    const buffer = await job;
    return { buffer, mime };
  }
}
