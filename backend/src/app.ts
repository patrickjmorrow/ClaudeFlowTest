import express from 'express';
import path from 'path';
import { config } from '@/config';
import { logger } from '@/utils/logger';
import {
  requestId,
  requestLogging,
  security,
  corsMiddleware,
  compressionMiddleware,
  responseTime,
  healthCheckAwareRateLimit,
  requestSizeLimit,
  apiVersion,
  requestTimeout
} from '@/middleware';
import { handleErrors, handleNotFound } from '@/middleware/errorHandler';
import apiRoutes from '@/routes';

// Create Express application
const app = express();

/**
 * Trust proxy settings for proper IP detection behind load balancers
 */
app.set('trust proxy', true);

/**
 * Global middleware stack (order matters!)
 */

// 1. Request tracking and timing
app.use(requestId);
app.use(responseTime);

// 2. Security middleware
app.use(security);
app.use(corsMiddleware);

// 3. Request parsing and compression
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(compressionMiddleware);

// 4. Request size limiting
app.use(requestSizeLimit('10mb'));

// 5. Request timeout
app.use(requestTimeout(30000)); // 30 seconds

// 6. API versioning
app.use(apiVersion(['v1']));

// 7. Rate limiting (with health check awareness)
app.use(healthCheckAwareRateLimit);

// 8. Request logging (after rate limiting to avoid spam)
app.use(requestLogging);

/**
 * Static file serving (if needed)
 */
if (process.env.SERVE_STATIC === 'true') {
  const staticPath = path.join(__dirname, '../public');
  app.use('/static', express.static(staticPath, {
    maxAge: '1d',
    etag: true,
    lastModified: true
  }));
}

/**
 * API Routes
 */
app.use('/api', apiRoutes);

/**
 * Root endpoint
 */
app.get('/', (req, res) => {
  res.json({
    name: 'UDO & Design Manual Assistant API',
    version: process.env.npm_package_version || '1.0.0',
    status: 'operational',
    timestamp: new Date().toISOString(),
    documentation: '/api/docs',
    health: '/api/health'
  });
});

/**
 * Favicon handling
 */
app.get('/favicon.ico', (req, res) => {
  res.status(204).end();
});

/**
 * robots.txt
 */
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.send('User-agent: *\nDisallow: /');
});

/**
 * Error handling middleware (must be last)
 */
app.use(handleNotFound);
app.use(handleErrors);

/**
 * Graceful shutdown handler
 */
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  
  // Close server connections
  if (server) {
    server.close(() => {
      logger.info('Process terminated');
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  
  if (server) {
    server.close(() => {
      logger.info('Process terminated');
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
});

/**
 * Unhandled promise rejection handler
 */
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at Promise', { reason, promise });
  // Don't crash the process, but log it for investigation
});

/**
 * Uncaught exception handler
 */
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception thrown', { error });
  process.exit(1);
});

/**
 * Start server
 */
let server: any;

const startServer = async () => {
  try {
    server = app.listen(config.server.port, config.server.host, () => {
      logger.info('Server started successfully', {
        port: config.server.port,
        host: config.server.host,
        environment: process.env.NODE_ENV || 'development',
        version: process.env.npm_package_version || '1.0.0',
        nodeVersion: process.version,
        processId: process.pid
      });
    });

    // Handle server errors
    server.on('error', (error: any) => {
      if (error.syscall !== 'listen') {
        throw error;
      }

      const bind = typeof config.server.port === 'string'
        ? 'Pipe ' + config.server.port
        : 'Port ' + config.server.port;

      switch (error.code) {
        case 'EACCES':
          logger.error(`${bind} requires elevated privileges`);
          process.exit(1);
          break;
        case 'EADDRINUSE':
          logger.error(`${bind} is already in use`);
          process.exit(1);
          break;
        default:
          throw error;
      }
    });

  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
};

// Start the server if this file is run directly
if (require.main === module) {
  startServer();
}

export default app;