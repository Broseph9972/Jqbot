import "dotenv/config";
import { createBot } from "./bot.js";

const http = process.env.SLACK_MODE === "http";
const { app } = createBot(http);
await app.start(Number(process.env.PORT || 3000));
app.logger.info(http ? "Jqbot listening on /slack/events" : "Jqbot started in Socket Mode.");
