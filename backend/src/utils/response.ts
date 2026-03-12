// 统一响应格式工具函数
import { Response } from "express";

export function success<T>(res: Response, data: T, statusCode = 200): void {
  res.status(statusCode).json({ success: true, data });
}

export function fail(
  res: Response,
  code: string,
  message: string,
  statusCode = 400,
): void {
  res.status(statusCode).json({ success: false, error: { code, message } });
}
