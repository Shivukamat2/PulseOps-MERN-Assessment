import dotenv from "dotenv";

dotenv.config();

const [{ default: app }, { connectDB, disconnectDB }] = await Promise.all([
  import("./app.js"),
  import("./config/db.js"),
]);
const {
  startMonitoringScheduler,
  stopMonitoringScheduler,
  waitForMonitoringIdle,
} = await import("./scheduler/monitor.scheduler.js");
const host = "127.0.0.1";
const configuredPort = process.env.PORT ?? "5000";
const port = Number(configuredPort);

function getErrorChain(error) {
  const chain = [];
  const pending = [error];
  const seen = new Set();

  while (pending.length > 0) {
    const current = pending.shift();
    if (!current || typeof current !== "object" || seen.has(current)) {
      continue;
    }

    seen.add(current);
    chain.push(current);

    for (const nested of [current.cause, current.reason]) {
      if (nested && typeof nested === "object") {
        pending.push(nested);
      }
    }

    const servers = current.reason?.servers;
    if (servers && typeof servers.values === "function") {
      for (const serverDescription of servers.values()) {
        if (serverDescription?.error) {
          pending.push(serverDescription.error);
        }
      }
    }
  }

  return chain;
}

function getSafeErrorCode(errorChain) {
  for (const error of errorChain) {
    for (const code of [error.code, error.codeName]) {
      if (Number.isInteger(code)) {
        return String(code);
      }

      if (typeof code === "string" && /^[A-Za-z][A-Za-z0-9_]*$/.test(code)) {
        return code;
      }
    }
  }

  return undefined;
}

function getStartupDiagnostic(errorChain) {
  const codes = errorChain.flatMap((error) => [error.code, error.codeName]);
  const messages = errorChain
    .map((error) => (typeof error.message === "string" ? error.message : ""))
    .join(" ");

  if (/MONGODB_URI environment variable is required/i.test(messages)) {
    return "Missing configuration: set MONGODB_URI.";
  }

  if (codes.includes("EADDRINUSE")) {
    return "HTTP port conflict: the configured port is already in use.";
  }

  if (
    codes.some((code) => code === 18 || /authenticationfailed|^eauth$/i.test(String(code))) ||
    /authentication failed|bad auth/i.test(messages)
  ) {
    return "MongoDB authentication failed; check the configured database credentials.";
  }

  if (
    codes.some((code) =>
      /^(ENOTFOUND|EAI_AGAIN|EAI_FAIL|EAI_NONAME|ENODATA|ESERVFAIL|EFORMERR)$/i.test(
        String(code),
      ),
    ) ||
    /\b(ENOTFOUND|EAI_AGAIN|EAI_FAIL|EAI_NONAME|ENODATA|ESERVFAIL|EFORMERR)\b|could not resolve/i.test(
      messages,
    )
  ) {
    return "DNS failure: unable to resolve the MongoDB host.";
  }

  if (
    errorChain.some((error) => error.name === "MongooseServerSelectionError") ||
    codes.includes("ETIMEDOUT") ||
    /server selection timed out/i.test(messages)
  ) {
    return "MongoDB server selection timed out; check Atlas availability and network access.";
  }

  return "Startup failed; check the application and database configuration.";
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Invalid PORT: expected an integer between 1 and 65535.");
  process.exitCode = 1;
} else {
  let server;
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log(`${signal} received; shutting down PulseOps.`);

    let shutdownFailed = false;

    stopMonitoringScheduler();

    if (server?.listening) {
      try {
        await new Promise((resolve, reject) => {
          server.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });
        });
      } catch {
        console.error("Failed to close the HTTP server cleanly.");
        shutdownFailed = true;
      }
    }

    try {
      await waitForMonitoringIdle();
    } catch {
      console.error("Failed while waiting for active monitor checks.");
      shutdownFailed = true;
    }

    try {
      await disconnectDB();
    } catch {
      console.error("Failed to close the MongoDB connection cleanly.");
      shutdownFailed = true;
    }

    if (shutdownFailed) {
      process.exitCode = 1;
    } else {
      console.log("PulseOps shut down gracefully.");
    }
  };

  const startServer = async () => {
    try {
      await connectDB();

      await new Promise((resolve, reject) => {
        server = app.listen(port, host, () => {
          console.log(`PulseOps API listening at http://${host}:${port}`);
          resolve();
        });

        server.once("error", reject);
      });

      startMonitoringScheduler();
      process.on("SIGINT", () => void shutdown("SIGINT"));
      process.on("SIGTERM", () => void shutdown("SIGTERM"));
    } catch (error) {
      const errorChain = getErrorChain(error);
      const errorName =
        typeof error?.name === "string" && /^[A-Za-z][A-Za-z0-9_]*$/.test(error.name)
          ? error.name
          : "Error";
      const errorCode = getSafeErrorCode(errorChain);
      const errorCodeLabel = errorCode ? ` [code=${errorCode}]` : "";

      console.error(
        `PulseOps startup error (${errorName}${errorCodeLabel}): ${getStartupDiagnostic(errorChain)}`,
      );

      try {
        await disconnectDB();
      } catch {
        console.error("Failed to clean up the MongoDB connection after startup failure.");
      }

      process.exitCode = 1;
    }
  };

  await startServer();
}
