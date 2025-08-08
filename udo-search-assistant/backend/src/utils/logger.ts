import winston from 'winston';
import { LogLevel, LogContext } from '@/types';

class Logger {
  private logger: winston.Logger;
  private static instance: Logger;

  private constructor() {
    const isDevelopment = process.env.NODE_ENV !== 'production';

    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || (isDevelopment ? 'debug' : 'info'),
      format: winston.format.combine(
        winston.format.timestamp({
          format: 'YYYY-MM-DD HH:mm:ss'
        }),
        winston.format.errors({ stack: true }),
        winston.format.colorize({ all: isDevelopment }),
        winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
          let logMessage = `${timestamp} [${level}]: ${message}`;
          
          if (Object.keys(meta).length > 0) {
            logMessage += ` ${JSON.stringify(meta, null, 2)}`;
          }
          
          if (stack) {
            logMessage += `\n${stack}`;
          }
          
          return logMessage;
        })
      ),
      transports: [
        new winston.transports.Console({
          handleExceptions: true,
          handleRejections: true,
        }),
      ],
    });

    if (!isDevelopment) {
      this.logger.add(
        new winston.transports.File({
          filename: 'logs/error.log',
          level: 'error',
          maxsize: 10485760, // 10MB
          maxFiles: 5,
        })
      );

      this.logger.add(
        new winston.transports.File({
          filename: 'logs/combined.log',
          maxsize: 10485760, // 10MB
          maxFiles: 10,
        })
      );
    }
  }

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  error(message: string, error?: Error | unknown, context?: LogContext): void {
    const meta = this.buildMeta(error, context);
    this.logger.error(message, meta);
  }

  warn(message: string, context?: LogContext): void {
    const meta = this.buildMeta(undefined, context);
    this.logger.warn(message, meta);
  }

  info(message: string, context?: LogContext): void {
    const meta = this.buildMeta(undefined, context);
    this.logger.info(message, meta);
  }

  http(message: string, context?: LogContext): void {
    const meta = this.buildMeta(undefined, context);
    this.logger.http(message, meta);
  }

  debug(message: string, data?: any, context?: LogContext): void {
    const meta = this.buildMeta(data, context);
    this.logger.debug(message, meta);
  }

  private buildMeta(error?: Error | unknown | any, context?: LogContext): any {
    const meta: any = {};

    if (context) {
      Object.assign(meta, context);
    }

    if (error) {
      if (error instanceof Error) {
        meta.error = {
          message: error.message,
          stack: error.stack,
          name: error.name,
        };
      } else {
        meta.data = error;
      }
    }

    return meta;
  }
}

export const logger = Logger.getInstance();
export default logger;
