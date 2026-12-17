import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthUser, CurrentUser, Public, Roles } from "../common/auth.decorators";
import { TasksService } from "./tasks.service";

@ApiTags("tasks")
@Controller("api")
export class TasksController {
  constructor(@Inject(TasksService) private readonly tasksService: TasksService) {}

  @Public()
  @Get("health")
  health() {
    return this.tasksService.health();
  }

  @Get("meta")
  meta(@CurrentUser() user?: AuthUser) {
    return this.tasksService.meta(user);
  }

  @Get("tasks")
  list(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.tasksService.query(query, user);
  }

  @Get("tasks/:id")
  detail(@Param("id") id: string, @CurrentUser() user?: AuthUser) {
    return this.tasksService.getById(id, user);
  }

  @Get("tasks/:id/history")
  history(@Param("id") id: string, @CurrentUser() user?: AuthUser) {
    return this.tasksService.getHistory(id, user);
  }

  @Patch("tasks/:id")
  @Roles("ADMIN", "PM", "DEV")
  patch(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.tasksService.patchTask(id, body, user);
  }

  @Post("tasks")
  @Roles("ADMIN", "PM")
  create(@Body() body: unknown, @CurrentUser() user?: AuthUser) {
    return this.tasksService.createTask(body, user);
  }

  @Delete("tasks/:id")
  @Roles("ADMIN", "PM")
  suspend(@Param("id") id: string, @CurrentUser() user?: AuthUser) {
    return this.tasksService.suspendTask(id, user);
  }
}
