#!/usr/bin/env node

/**
 * Server entry point
 * This file is responsible for starting the HTTP server
 */

import app from './app';
import { config } from '@/config';
import { logger } from '@/utils/logger';

/**
 * Normalize port value
 */
function normalizePort(val: string): number | string | false {
  const port = parseInt(val, 10);

  if (isNaN(port)) {
    return val; // named pipe
  }

  if (port >= 0) {
    return port; // port number
  }

  return false;
}

/**
 * Get port from environment and store in Express
 */
const port = normalizePort(process.env.PORT || config.server.port.toString());
app.set('port', port);

/**
 * Create HTTP server
 */
const server = app.listen(port, config.server.host);

/**
 * Event listener for HTTP server "error" event
 */
server.on('error', (error: any) => {
  if (error.syscall !== 'listen') {
    throw error;
  }

  const bind = typeof port === 'string' 
    ? 'Pipe ' + port 
    : 'Port ' + port;

  // Handle specific listen errors with friendly messages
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

/**
 * Event listener for HTTP server "listening" event
 */
server.on('listening', () => {
  const addr = server.address();
  const bind = typeof addr === 'string'
    ? 'pipe ' + addr
    : 'port ' + addr?.port;

  logger.info('🚀 Server listening', {
    bind,
    host: config.server.host,
    port: typeof addr === 'object' ? addr?.port : port,
    environment: process.env.NODE_ENV || 'development',
    version: process.env.npm_package_version || '1.0.0',
    nodeVersion: process.version,
    processId: process.pid,
    uptime: process.uptime()
  });

  // Log important URLs
  const baseUrl = `http://${config.server.host}:${typeof addr === 'object' ? addr?.port : port}`;
  logger.info('📝 Important endpoints', {
    api: `${baseUrl}/api`,
    health: `${baseUrl}/api/health`,
    docs: `${baseUrl}/api/docs`,
    status: `${baseUrl}/api/status`
  });

  // Log configuration summary
  logger.info('⚙️ Configuration summary', {
    environment: process.env.NODE_ENV || 'development',
    logLevel: config.logging.level,
    corsOrigins: config.server.cors.origin,
    rateLimitWindow: `${config.rateLimit.windowMs / 1000 / 60} minutes`,
    rateLimitMax: config.rateLimit.max,
    openaiModel: config.openai.defaultModel,
    embeddingModel: config.openai.embeddingModel
  });
});

/**
 * Graceful shutdown handling
 */
const gracefulShutdown = (signal: string) => {
  logger.info(`📱 ${signal} received, starting graceful shutdown...`);

  server.close((err) => {
    if (err) {
      logger.error('❌ Error during server shutdown', { error: err });
      process.exit(1);
    }

    logger.info('✅ HTTP server closed');
    
    // Close database connections, cleanup resources, etc.
    // This is where you'd close database connections, clear intervals, etc.
    
    logger.info('🎉 Graceful shutdown completed');
    process.exit(0);
  });

  // Force close server after 10 seconds
  setTimeout(() => {
    logger.error('⏰ Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000);
};

// Listen for termination signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

/**
 * Handle unhandled promise rejections
 */
process.on('unhandledRejection', (reason, promise) => {
  logger.error('🚨 Unhandled Rejection', {
    reason: reason instanceof Error ? reason.message : reason,
    stack: reason instanceof Error ? reason.stack : undefined,
    promise: promise.toString()
  });
  
  // Exit gracefully
  gracefulShutdown('unhandledRejection');
});

/**
 * Handle uncaught exceptions
 */
process.on('uncaughtException', (error) => {
  logger.error('🔥 Uncaught Exception', {
    error: error.message,
    stack: error.stack
  });
  
  // Exit immediately for uncaught exceptions
  process.exit(1);
});

/**
 * Handle warning events
 */
process.on('warning', (warning) => {
  logger.warn('⚠️ Process warning', {
    name: warning.name,
    message: warning.message,
    stack: warning.stack
  });
});

/**
 * Memory usage monitoring (in development)
 */
if (process.env.NODE_ENV === 'development') {
  setInterval(() => {
    const memUsage = process.memoryUsage();
    const memInfo = {
      rss: Math.round(memUsage.rss / 1024 / 1024),
      heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
      heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
      external: Math.round(memUsage.external / 1024 / 1024)
    };

    // Log if memory usage is high
    if (memInfo.heapUsed > 100) { // More than 100MB
      logger.debug('📊 Memory usage (MB)', memInfo);
    }
  }, 30000); // Check every 30 seconds
}

export default server;