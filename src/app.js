import express from "express";
import cookieParser from "cookie-parser";
import logger from "morgan";
import cors from "cors";
import swaggerUi from "swagger-ui-express";

import errorMiddleware from "./shared/middlewares/error.middleware.js";
import { requireDb, dbErrorMiddleware, healthHandler } from "./shared/middlewares/dbAvailability.middleware.js";
import swaggerSpec from "./shared/config/swagger.js";
import { CORS_ORIGIN, FRONTEND_URL, TRUST_PROXY } from "./shared/config/index.js";
import authRouter from "./modules/Authentication/index.js";
import teamARouter from "./modules/Team_A/index.js";
import teamBRouter from "./modules/Team_B/index.js";
import teamCRouter from "./modules/Team_C/index.js";
import teamDRouter from "./modules/Team_D/index.js";

import "./validators/validators.registry.js";

// ── Pattern Observer (Membre 5) ──
import EventBus from "./events/EventBus.js";
import { EmailNotificationObserver } from "./events/observers/EmailNotificationObserver.js";
import { LogObserver } from "./events/observers/LogObserver.js";
import { SMSObserver } from "./events/observers/SMSObserver.js";

const emailObserver = new EmailNotificationObserver();
const logObserver = new LogObserver();
const smsObserver = new SMSObserver();

EventBus.subscribe("USER_REGISTERED", emailObserver);
EventBus.subscribe("USER_REGISTERED", logObserver);
EventBus.subscribe("USER_REGISTERED", smsObserver);
EventBus.subscribe("PASSWORD_RESET_REQUESTED", emailObserver);
EventBus.subscribe("PASSWORD_RESET_REQUESTED", logObserver);
EventBus.subscribe("EMAIL_VERIFICATION_REQUESTED", emailObserver);
EventBus.subscribe("EMAIL_VERIFICATION_REQUESTED", logObserver);

console.log("[Bootstrap] Observer pattern initialized");

const app = express();

app.disable("x-powered-by");
if (TRUST_PROXY) app.set("trust proxy", TRUST_PROXY);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(logger("combined"));
// Origine autorisée explicitement (CORS_ORIGIN, sinon l'URL du frontend).
app.use(cors({ origin: CORS_ORIGIN || FRONTEND_URL }));

app.get("/health", healthHandler);

app.use(
  "/docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    explorer: true,
    customSiteTitle: "PFE Management API Docs",
  }),
);

app.use("/api", requireDb);
app.use("/api", authRouter);
app.use("/api", teamARouter);
app.use("/api", teamBRouter);
app.use("/api", teamCRouter);
app.use("/api", teamDRouter);

app.use(dbErrorMiddleware);
app.use(errorMiddleware);

export default app;
