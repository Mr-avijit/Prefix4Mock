import { Router } from "express";
import { SchoolsController } from "../controllers/schools.controller";
import { requireAuth } from "../middleware/auth.middleware";

export const schoolsRouter = Router();

// Location-aware school search over 73,377 recognized records in PostgreSQL
schoolsRouter.get("/search", requireAuth, SchoolsController.searchSchools);
schoolsRouter.get("/:id", requireAuth, SchoolsController.getSchoolById);

