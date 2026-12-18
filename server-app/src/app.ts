import express, { type Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { registerSecurityMiddleware } from "./middleware/security.js";
import { registerRoutes } from "./tbs/router.js";

export const app: Express = express();

registerSecurityMiddleware(app);
registerRoutes(app);
app.use(notFoundHandler);
app.use(errorHandler);
