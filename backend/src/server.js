import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { config } from "./config.js";
import statusRouter from "./routes/status.js";
import chatRouter from "./routes/chat.js";
import usageRouter from "./routes/usage.js";
import memoryRouter from "./routes/memory.js";
import conversationsRouter from "./routes/conversations.js";
import uploadRouter from "./routes/upload.js";
import { setupWebSocket } from "./websocket.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "../../frontend");

const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "30mb" }));

app.use("/api/status", statusRouter);
app.use("/api/chat", chatRouter);
app.use("/api/usage", usageRouter);
app.use("/api/memory", memoryRouter);
app.use("/api/conversations", conversationsRouter);
app.use("/api/upload", uploadRouter);

app.use(express.static(frontendDir));
app.get("/", (_req, res) => {
  res.sendFile(path.join(frontendDir, "index.html"));
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err, _req, res, _next) => {
  console.error("[server] Error:", err);
  res.status(err.status || 500).json({ error: "Internal server error" });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Akashi AI escuchando en http://${config.host}:${config.port}`);
});

setupWebSocket(server);
