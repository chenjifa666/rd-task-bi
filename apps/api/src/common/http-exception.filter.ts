import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse();
    const req = ctx.getRequest();
    const traceId = (req.traceId as string | undefined) || "";

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "服务器内部错误";
    let code = "INTERNAL_ERROR";
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "string") {
        message = body;
      } else if (body && typeof body === "object") {
        const obj = body as Record<string, unknown>;
        const rawMsg = obj.message ?? obj.error ?? message;
        message = Array.isArray(rawMsg) ? rawMsg.join("; ") : String(rawMsg);
        code = typeof obj.code === "string" ? obj.code : `HTTP_${status}`;
        details = obj.details;
      }
    } else if (exception instanceof Error) {
      message = exception.message || message;
      this.logger.error(`[${traceId}] ${exception.stack || exception.message}`);
    }

    reply.code(status).send({
      error: message,
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      traceId,
    });
  }
}
