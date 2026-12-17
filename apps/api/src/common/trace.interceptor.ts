import crypto from "node:crypto";
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, tap } from "rxjs";

@Injectable()
export class TraceInterceptor implements NestInterceptor {
  private readonly logger = new Logger("HTTP");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const reply = context.switchToHttp().getResponse();
    const incoming = req.headers?.["x-trace-id"];
    const traceId =
      typeof incoming === "string" && incoming ? incoming : crypto.randomUUID();
    req.traceId = traceId;
    reply.header("x-trace-id", traceId);

    const started = Date.now();
    return next.handle().pipe(
      tap(() => {
        const ms = Date.now() - started;
        if (ms > 300) {
          this.logger.log(`${req.method} ${req.url} ${ms}ms [${traceId}]`);
        }
      }),
    );
  }
}
