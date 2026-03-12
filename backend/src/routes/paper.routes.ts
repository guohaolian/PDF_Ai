// 论文路由
import { Router } from "express";
import { upload, handleUploadError } from "../middlewares/upload.middleware";
import {
  uploadPaper,
  getPaperSummary,
  chatWithPaper,
  getPaperInfo,
  deletePaper,
} from "../controllers/paper.controller";

const router = Router();

router.post("/upload", upload.single("file"), handleUploadError, uploadPaper);
router.get("/:id", getPaperInfo);
router.post("/:id/summary", getPaperSummary);
router.post("/:id/chat", chatWithPaper);
router.delete("/:id", deletePaper);

export default router;
