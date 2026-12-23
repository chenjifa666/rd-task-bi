import { Controller, Get, Inject, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthUser, CurrentUser } from "../common/auth.decorators";
import { StatsService } from "./stats.service";

@ApiTags("stats")
@Controller("api/stats")
export class StatsController {
  constructor(@Inject(StatsService) private readonly statsService: StatsService) {}

  @Get("overview")
  overview(@Query() q: Record<string, unknown>, @CurrentUser() user?: AuthUser) {
    return this.statsService.overview(user, q);
  }

  @Get("people")
  people(@CurrentUser() user?: AuthUser) {
    return this.statsService.people(user);
  }

  @Get("uat-dates")
  uatDates(@CurrentUser() user?: AuthUser) {
    return this.statsService.uatDates(user);
  }

  @Get("company")
  company(@CurrentUser() user?: AuthUser) {
    return this.statsService.byCompany(user);
  }
}
