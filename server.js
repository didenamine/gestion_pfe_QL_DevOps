import express from "express";
import cookieParser from "cookie-parser";
import logger from "morgan";
import errorMiddleware from "./src/shared/middlewares/error.middleware.js";
import { requireDb, dbErrorMiddleware, healthHandler } from "./src/shared/middlewares/dbAvailability.middleware.js";
import { PORT } from "./src/shared/config/index.js";
import { connectDB } from "./src/shared/db/db_config.js";
import authRouter from "./src/modules/Authentication/index.js";
import teamARouter from "./src/modules/Team_A/index.js";
import teamBRouter from "./src/modules/Team_B/index.js";
import teamCRouter from "./src/modules/Team_C/index.js";
import teamDRouter from "./src/modules/Team_D/index.js";
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./src/shared/config/swagger.js";
import cors from "cors";

import "./src/validators/validators.registry.js";

// ── Pattern Observer (Membre 5) ──
import EventBus from "./src/events/EventBus.js";
import { EmailNotificationObserver } from "./src/events/observers/EmailNotificationObserver.js";
import { LogObserver } from "./src/events/observers/LogObserver.js";
import { SMSObserver } from "./src/events/observers/SMSObserver.js";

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

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(logger("combined"));
app.use(cors());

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

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

// Connexion en arrière-plan, avec nouvelles tentatives : l'API répond (503)
// pendant que la base démarre, puis fonctionne dès que la connexion est établie.
void connectDB();
