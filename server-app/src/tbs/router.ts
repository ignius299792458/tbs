import { Router, type Express } from "express";
import { healthRouter } from "../health.js";
import { bookingRouter } from "./routes/booking.route.js";
import { eventRouter } from "./routes/event.routes.js";
import { paymentBookingRouter, paymentRouter } from "./routes/payment.route.js";

export function registerRoutes(app: Express): void {
  app.use("/health", healthRouter);

  const apiV1Router = Router();
  apiV1Router.use("/events", eventRouter);
  apiV1Router.use("/bookings", bookingRouter);
  apiV1Router.use("/paymentbookings", paymentBookingRouter);
  apiV1Router.use("/payments", paymentRouter);

  app.use("/api/v1", apiV1Router);
}
