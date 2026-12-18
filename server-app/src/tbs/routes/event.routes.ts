import { Router } from "express";
import { eventController } from "../controllers/event.controller.js";

export const eventRouter: Router = Router();

eventRouter.get("/", eventController.listEvents);
eventRouter.get("/:eventId/tiers", eventController.getEventTiers);
