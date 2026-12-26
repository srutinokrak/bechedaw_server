import { Router } from "express";
import { sendControllerError } from "../shared/http.js";
import { answerShoppingQuestion } from "./assistant.service.js";

const router = Router();
router.post("/chat", async (req, res) => {
  try {
    const result = await answerShoppingQuestion(req.database, req.body?.messages);
    res.json({ success: true, ...result });
  } catch (error) {
    sendControllerError(res, error, "The assistant is unavailable. Please try again.");
  }
});
export default router;
