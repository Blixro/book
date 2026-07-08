import { Request } from "express";
import fs from "fs";
import path from "path";

type LogLevel = "info" | "warn" | "error" | "debug";

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: any;
  requestId?: string;
}

/** Numeric severity ordering used for level filtering. */
const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

class Logger {
  private isDevelopment: boolean;
  private minLevel: LogLevel;
  private fileEnabled: boolean;
  private logDir: string;
  private maxFileSizeBytes: number;
  private maxFiles: number;
  private logFilePath: string;

  constructor() {
    this.isDevelopment = process.env.NODE_ENV !== "production";

    // Minimum level to emit (LOG_LEVEL env). Defaults: debug in dev, info in prod.
    const envLevel = (process.env.LOG_LEVEL || "").toLowerCase();
    this.minLevel = (["debug", "info", "warn", "error"].includes(envLevel)
      ? envLevel
      : this.isDevelopment
        ? "debug"
        : "info") as LogLevel;

    // Optional rotating file output (LOG_TO_FILE=true).
    this.fileEnabled = (process.env.LOG_TO_FILE || "false") === "true";
    this.logDir = process.env.LOG_DIR || "logs";
    this.maxFileSizeBytes = parseInt(
      process.env.LOG_MAX_FILE_SIZE_BYTES || `${5 * 1024 * 1024}`
    );
    this.maxFiles = parseInt(process.env.LOG_MAX_FILES || "5");
    this.logFilePath = path.join(this.logDir, "app.log");

    if (this.fileEnabled) {
      try {
        fs.mkdirSync(this.logDir, { recursive: true });
      } catch {
        // If the log directory cannot be created, silently disable file output
        // so logging never crashes the process.
        this.fileEnabled = false;
      }
    }
  }

  /** Whether a message at `level` should be emitted given the configured min. */
  private shouldLog(level: LogLevel): boolean {
    return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[this.minLevel];
  }

  /**
   * Append a serialized log line to the rotating log file. Rotation is
   * size-based: when the active file exceeds the configured max size it is
   * rolled to app.log.1 ... app.log.N. Never throws.
   */
  private writeToFile(line: string): void {
    if (!this.fileEnabled) return;
    try {
      this.rotateIfNeeded();
      fs.appendFileSync(this.logFilePath, line + "\n");
    } catch {
      /* file logging is best-effort */
    }
  }

  private rotateIfNeeded(): void {
    try {
      const stat = fs.existsSync(this.logFilePath)
        ? fs.statSync(this.logFilePath)
        : null;
      if (!stat || stat.size < this.maxFileSizeBytes) return;

      // Shift older files: app.log.(n-1) -> app.log.n, dropping the oldest.
      for (let i = this.maxFiles - 1; i >= 1; i--) {
        const src = `${this.logFilePath}.${i}`;
        const dest = `${this.logFilePath}.${i + 1}`;
        if (fs.existsSync(src)) {
          if (i + 1 > this.maxFiles) {
            fs.rmSync(src, { force: true });
          } else {
            fs.renameSync(src, dest);
          }
        }
      }
      fs.renameSync(this.logFilePath, `${this.logFilePath}.1`);
    } catch {
      /* ignore rotation errors */
    }
  }

  private formatLog(entry: LogEntry): string {
    const { level, message, timestamp, context, requestId } = entry;
    const prefix = requestId ? `[${requestId}]` : "";
    
    if (this.isDevelopment) {
      // Colorful logs for development
      const colors = {
        info: "\x1b[36m",    // Cyan
        warn: "\x1b[33m",    // Yellow
        error: "\x1b[31m",   // Red
        debug: "\x1b[35m",   // Magenta
      };
      const reset = "\x1b[0m";
      return `${colors[level]}[${level.toUpperCase()}]${reset} ${prefix} ${timestamp} - ${message}${
        context ? `\n${JSON.stringify(context, null, 2)}` : ""
      }`;
    }

    // JSON format for production (easier for log aggregation)
    return JSON.stringify(entry);
  }

  private log(level: LogLevel, message: string, context?: any, requestId?: string): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      context,
      requestId,
    };

    const formattedLog = this.formatLog(entry);

    // Always write a structured JSON line to the rotating file (when enabled),
    // independent of the console color formatting.
    this.writeToFile(JSON.stringify(entry));

    switch (level) {
      case "error":
        console.error(formattedLog);
        break;
      case "warn":
        console.warn(formattedLog);
        break;
      case "debug":
        if (this.isDevelopment) {
          console.debug(formattedLog);
        }
        break;
      default:
        console.log(formattedLog);
    }
  }

  info(message: string, context?: any): void {
    this.log("info", message, context);
  }

  warn(message: string, context?: any): void {
    this.log("warn", message, context);
  }

  error(message: string, error?: Error | any): void {
    const context = error instanceof Error 
      ? { 
          message: error.message, 
          stack: error.stack,
          ...(error as any)
        }
      : error;
    this.log("error", message, context);
  }

  debug(message: string, context?: any): void {
    this.log("debug", message, context);
  }

  // Resolve the correlation id attached by the requestLogger middleware,
  // falling back to a freshly generated id when called outside that flow.
  private resolveRequestId(req: Request): string {
    const headerId = req.headers["x-request-id"];
    const id = Array.isArray(headerId) ? headerId[0] : headerId;
    return id || this.generateRequestId();
  }

  // Request-scoped logger
  request(req: Request) {
    const requestId = this.resolveRequestId(req);
    
    return {
      info: (message: string, context?: any) => this.log("info", message, context, requestId),
      warn: (message: string, context?: any) => this.log("warn", message, context, requestId),
      error: (message: string, error?: Error | any) => {
        const context = error instanceof Error 
          ? { 
              message: error.message, 
              stack: error.stack,
              ...(error as any)
            }
          : error;
        this.log("error", message, context, requestId);
      },
      debug: (message: string, context?: any) => this.log("debug", message, context, requestId),
    };
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Log HTTP requests
  logRequest(req: Request): void {
    this.log(
      "info",
      "Incoming request",
      {
        method: req.method,
        path: req.path,
        query: req.query,
        ip: req.ip,
        userAgent: req.headers["user-agent"],
      },
      this.resolveRequestId(req)
    );
  }

  // Log HTTP responses
  logResponse(req: Request, statusCode: number, duration: number): void {
    const level = statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";
    this.log(
      level,
      "Request completed",
      {
        method: req.method,
        path: req.path,
        statusCode,
        duration: `${duration}ms`,
      },
      this.resolveRequestId(req)
    );
  }
}

export const logger = new Logger();
