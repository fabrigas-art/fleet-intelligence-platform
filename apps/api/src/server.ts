import { createServer } from "node:http";
import { Server } from "socket.io";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./db/prisma.js";
import { verifyAccessToken } from "./utils/auth.js";

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: env.WEB_ORIGIN, credentials: true },
  serveClient: false,
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") return next(new Error("Authentication required"));
    const claims = verifyAccessToken(token);
    socket.data.user = { userId: claims.sub, companyId: claims.companyId, role: claims.role };
    next();
  } catch {
    next(new Error("Invalid access token"));
  }
});
io.on("connection", (socket) => {
  socket.join(`company:${socket.data.user.companyId}`);
});

httpServer.listen(env.PORT, () => {
  console.log(`Fleet API listening on port ${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`${signal} received; shutting down`);
  io.close();
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
