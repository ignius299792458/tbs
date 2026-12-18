import { Router } from "express";
import { paymentController } from "../controllers/payment.controller.js";

// Keeps POST /api/v1/bookings/:id/pay owned by the payment module
export const paymentBookingRouter: Router = Router();
paymentBookingRouter.post("/:id/pay", paymentController.payBooking);

// Mounted under /api/v1/payments
export const paymentRouter: Router = Router();
paymentRouter.get(
  "/bookings/:bookingId",
  paymentController.getPaymentsByBooking,
);
