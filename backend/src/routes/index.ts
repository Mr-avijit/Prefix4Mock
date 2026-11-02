import { Router } from "express";
import { healthRouter } from "./health.routes";
import { authRouter } from "./auth.routes";
import { studentRouter } from "./student.routes";
import { aspirantRouter } from "./aspirant.routes";
import { expertRouter } from "./expert.routes";
import { adminRouter } from "./admin.routes";
import { subscriptionRouter } from "./subscription.routes";
import { webhookRouter } from "./webhook.routes";
import { profileRouter } from "./profile.routes";
import { cronRouter } from "./cron.routes";
import { taxonomyRouter } from "./taxonomy.routes";
import { schoolsRouter } from "./schools.routes";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/student", studentRouter);
apiRouter.use("/aspirant", aspirantRouter);
apiRouter.use("/expert", expertRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/subscription", subscriptionRouter);
apiRouter.use("/webhooks", webhookRouter);
apiRouter.use("/profile", profileRouter);
apiRouter.use("/cron", cronRouter);
apiRouter.use("/taxonomy", taxonomyRouter);
apiRouter.use("/schools", schoolsRouter);
