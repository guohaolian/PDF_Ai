// 论文路由
import { Router } from "express";
import { upload, handleUploadError } from "../middlewares/upload.middleware";
import {
  uploadPaper,
  listPapers,
  compareTwoPapers,
  getKeywordHighlights,
  getPaperSummary,
  chatWithPaper,
  getPaperInfo,
  deletePaper,
} from "../controllers/paper.controller";

const router = Router();

router.post("/upload", upload.single("file"), handleUploadError, uploadPaper);
router.get("/", listPapers);
router.post("/compare", compareTwoPapers);
router.get("/:id/highlights", getKeywordHighlights);
router.get("/:id", getPaperInfo);
router.post("/:id/summary", getPaperSummary);
router.post("/:id/chat", chatWithPaper);
router.delete("/:id", deletePaper);

export default router;
