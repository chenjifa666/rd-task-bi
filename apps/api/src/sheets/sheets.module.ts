import { Module } from "@nestjs/common";
import { ExtSheetsController } from "./sheets.controller";
import { ExtSheetsService } from "./sheets.service";

@Module({
  controllers: [ExtSheetsController],
  providers: [ExtSheetsService],
})
export class ExtSheetsModule {}
