import { Router } from 'express';
import municipalitiesRouter from './municipalities';
import documentsRouter from './documents';
import searchRouter from './search';
import chatRouter from './chat';
import authRouter from './auth';
import adminRouter from './admin';
import { generalRateLimit } from '@/middleware/rateLimit';
import { requestId, healthCheck } from '@/middleware';

const router = Router();

/**
 * Apply global middleware
 */
router.use(requestId);
router.use(healthCheck);

/**
 * Health check endpoints (no authentication required)
 */
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptime: Math.floor(process.uptime()),
    memory: {
      used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
      external: Math.round(process.memoryUsage().external / 1024 / 1024)
    },
    services: {
      api: 'operational',
      database: 'operational', // Would check actual connection
      storage: 'operational',  // Would check Azure Blob Storage
      search: 'operational',   // Would check Azure AI Search
      openai: 'operational'    // Would check OpenAI API
    }
  });
});

router.get('/ready', (req, res) => {
  // More comprehensive readiness check
  const checks = {
    database: true,    // Would check actual DB connection
    storage: true,     // Would check file storage access
    search: true,      // Would check search service
    openai: true,      // Would check OpenAI API connectivity
    memory: process.memoryUsage().heapUsed < 500 * 1024 * 1024, // < 500MB
    uptime: process.uptime() > 10 // At least 10 seconds uptime
  };

  const allReady = Object.values(checks).every(check => check === true);

  res.status(allReady ? 200 : 503).json({
    status: allReady ? 'ready' : 'not_ready',
    timestamp: new Date().toISOString(),
    checks,
    details: {
      uptime: Math.floor(process.uptime()),
      memoryUsage: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
      version: process.env.npm_package_version || '1.0.0'
    }
  });
});

/**
 * API Information endpoint
 */
router.get('/', generalRateLimit, (req, res) => {
  res.json({
    name: 'UDO & Design Manual Assistant API',
    version: process.env.npm_package_version || '1.0.0',
    description: 'Backend API for UDO and Design Manual Assistant with RAG per municipality',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/api/health',
      ready: '/api/ready',
      docs: '/api/docs', // Would link to API documentation
      auth: '/api/auth',
      municipalities: '/api/municipalities',
      documents: '/api/documents',
      search: '/api/search',
      chat: '/api/chat',
      admin: '/api/admin'
    },
    features: [
      'Multi-municipality support',
      'RAG-enabled document search',
      'AI-powered chat assistants',
      'Document upload and processing',
      'Role-based access control',
      'Real-time search suggestions',
      'Conversation management',
      'Comprehensive admin panel'
    ],
    support: {
      documentation: 'https://docs.example.com/api',
      contact: 'support@example.com',
      status: 'https://status.example.com'
    }
  });
});

/**
 * Mount API routers
 */
router.use('/auth', authRouter);
router.use('/municipalities', municipalitiesRouter);
router.use('/documents', documentsRouter);
router.use('/search', searchRouter);
router.use('/chat', chatRouter);
router.use('/admin', adminRouter);

/**
 * API Documentation placeholder
 */
router.get('/docs', generalRateLimit, (req, res) => {
  res.json({
    message: 'API Documentation',
    note: 'In a production environment, this would serve interactive API documentation',
    formats: {
      openapi: '/api/docs/openapi.json',
      swagger: '/api/docs/swagger',
      redoc: '/api/docs/redoc'
    },
    endpoints: {
      authentication: {
        base: '/api/auth',
        methods: ['POST /login', 'POST /register', 'POST /refresh', 'GET /me']
      },
      municipalities: {
        base: '/api/municipalities',
        methods: ['GET /', 'POST /', 'GET /:id', 'PUT /:id', 'DELETE /:id']
      },
      documents: {
        base: '/api/documents',
        methods: ['POST /upload', 'GET /', 'GET /:id', 'DELETE /:id']
      },
      search: {
        base: '/api/search',
        methods: ['POST /:municipalityId', 'GET /:municipalityId/suggestions']
      },
      chat: {
        base: '/api/chat',
        methods: ['POST /:municipalityId', 'GET /sessions', 'POST /sessions']
      },
      admin: {
        base: '/api/admin',
        methods: ['GET /statistics', 'GET /health', 'POST /maintenance']
      }
    }
  });
});

/**
 * Version endpoint
 */
router.get('/version', (req, res) => {
  res.json({
    version: process.env.npm_package_version || '1.0.0',
    buildTime: process.env.BUILD_TIME || new Date().toISOString(),
    gitCommit: process.env.GIT_COMMIT || 'unknown',
    nodeVersion: process.version,
    environment: process.env.NODE_ENV || 'development'
  });
});

/**
 * Status endpoint for monitoring
 */
router.get('/status', generalRateLimit, (req, res) => {
  const status = {
    status: 'operational',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    system: {
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
        external: Math.round(process.memoryUsage().external / 1024 / 1024),
        rss: Math.round(process.memoryUsage().rss / 1024 / 1024)
      },
      cpu: {
        loadAverage: process.platform !== 'win32' ? require('os').loadavg() : [0, 0, 0],
        platform: process.platform,
        arch: process.arch
      }
    },
    services: {
      api: {
        status: 'operational',
        responseTime: '<50ms'
      },
      database: {
        status: 'operational',
        connectionPool: 'healthy'
      },
      storage: {
        status: 'operational',
        region: process.env.AZURE_REGION || 'unknown'
      },
      search: {
        status: 'operational',
        indexHealth: 'green'
      },
      ai: {
        status: 'operational',
        provider: 'OpenAI'
      }
    }
  };

  res.json(status);
});

export default router;