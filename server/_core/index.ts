import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import path from "path";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import * as db from "../db";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

// Hosts like Railway start from an empty database and never run drizzle-kit,
// so pending migrations are applied on every boot.
async function runMigrations() {
  if (!process.env.DATABASE_URL) {
    console.error("[Database] DATABASE_URL is not set: nothing can be saved and nobody can sign in until it is.");
    return;
  }
  const database = await db.getDb();
  if (!database) return;
  try {
    await migrate(database, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
    console.log("[Database] Migrations are up to date");
  } catch (error) {
    console.error("[Database] Failed to apply migrations:", error);
  }
}

async function startServer() {
  if (!process.env.JWT_SECRET) {
    console.error("[Auth] JWT_SECRET is not set: nobody can sign in until it is.");
  }
  await runMigrations();
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  // Email accounts sign in through tRPC (auth.register / auth.login).
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      // Expected errors (wrong password, not found) stay quiet; anything unexpected goes to the host's logs.
      onError: ({ error, path }) => {
        if (error.code === "INTERNAL_SERVER_ERROR") console.error(`[API] ${path ?? "request"} failed:`, error.cause ?? error);
      },
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
