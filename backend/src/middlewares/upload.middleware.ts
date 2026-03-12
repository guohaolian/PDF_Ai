// multer 文件上传中间件配置
import multer from "multer";
import path from "path";
import { Request } from "express";
import { fail } from "../utils/response";

const MAX_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB) || 20;

const storage = multer.diskStorage({
  destination: path.join(__dirname, "../../uploads"),
  filename(_req, file, cb) {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
) {
  if (file.mimetype === "application/pdf") {
    cb(null, true);
  } else {
    cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "file"));
  }
}

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024 },
});

// 处理 multer 错误，转为统一格式
import { Request as Req, Response as Res, NextFunction as Next } from "express";

export function handleUploadError(
  err: unknown,
  _req: Req,
  res: Res,
  next: Next,
): void {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      fail(
        res,
        "FILE_TOO_LARGE",
        `文件大小超过限制（最大 ${MAX_SIZE_MB}MB）`,
        400,
      );
      return;
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      fail(res, "INVALID_FILE_TYPE", "只支持 PDF 文件", 400);
      return;
    }
  }
  next(err);
}
