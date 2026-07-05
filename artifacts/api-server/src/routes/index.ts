import { Router, type IRouter } from "express";
import healthRouter from "./health";
import webCheckRouter from "./web-check";
import aiSecurityRouter from "./ai-security";
import telegramRouter from "./telegram";

const router: IRouter = Router();

router.use(healthRouter);
router.use(webCheckRouter);
router.use(aiSecurityRouter);
router.use(telegramRouter);

export default router;
