import { Router } from "express";
import { bookingController } from "../controllers/booking.controller.js";

export const bookingRouter: Router = Router();

bookingRouter.post("/", bookingController.reserve);
bookingRouter.get("/", bookingController.lookupByContact);
bookingRouter.get("/:id", bookingController.getById);
bookingRouter.delete("/:id", bookingController.cancel);
