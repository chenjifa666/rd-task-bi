import { Global, Module } from "@nestjs/common";
import { KdocsService } from "./kdocs.service";

@Global()
@Module({
  providers: [KdocsService],
  exports: [KdocsService],
})
export class KdocsModule {}
