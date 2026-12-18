import type { Request, Response } from "express";
import { eventIdParamSchema } from "../tbs/schema/booking.schema.js";
import { eventService } from "../tbs/services/event.service.js";
import { AppError } from "../utils/errors.js";

export const eventController = {
  async listEvents(_req: Request, res: Response): Promise<void> {
    const events = await eventService.listEvents();
    res.status(200).json({ events });
  },

  async getEventTiers(req: Request, res: Response): Promise<void> {
    const params = eventIdParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "INVALID_EVENT_ID",
        "Invalid eventId parameter",
        params.error.issues,
      );
    }

    const data = await eventService.getEventTiers(params.data.eventId);
    res.status(200).json(data);
  },
};
