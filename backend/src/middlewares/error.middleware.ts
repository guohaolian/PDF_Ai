// 全局错误处理中间件
import { Request, Response, NextFunction } from "express";
import { fail } from "../utils/response";

export function errorMiddleware(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error("[Error]", err.message);
  fail(res, "INTERNAL_ERROR", "服务器内部错误，请稍后重试", 500);
}
