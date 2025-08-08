import { Router } from 'express';
import {
  getStatistics,
  getSystemHealth,
  reindexMunicipality,
  clearCaches,
  listUsers,
  updateUser,
  getAuditLog,
  performMaintenance,
  getLogs
} from '@/controllers/AdminController';
import {
  authenticate,
  adminOnly,
  superAdminOnly,
  requirePermission
} from '@/middleware/auth';
import {
  validateStatisticsRequest,
  validateReindexRequest,
  validateMunicipalityId,
  validateUserId,
  validatePagination,
  sanitizeInput,
  requireJSON
} from '@/middleware/validation';
import { adminRateLimit } from '@/middleware/rateLimit';

const router = Router();

/**
 * System Statistics and Analytics
 */

// GET /api/admin/statistics - Get comprehensive system statistics
router.get(
  '/statistics',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('admin.read'),
  validateStatisticsRequest,
  getStatistics
);

// GET /api/admin/health - Get system health status
router.get(
  '/health',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('admin.read'),
  getSystemHealth
);

/**
 * System Management Operations
 */

// POST /api/admin/municipalities/:id/reindex - Reindex municipality documents
router.post(
  '/municipalities/:id/reindex',
  adminRateLimit,
  authenticate,
  adminOnly,
  validateMunicipalityId,
  requirePermission('admin.write'),
  requireJSON,
  validateReindexRequest,
  sanitizeInput,
  reindexMunicipality
);

// POST /api/admin/cache/clear - Clear system caches
router.post(
  '/cache/clear',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('admin.write'),
  requireJSON,
  sanitizeInput,
  clearCaches
);

// POST /api/admin/maintenance - Perform system maintenance
router.post(
  '/maintenance',
  adminRateLimit,
  authenticate,
  superAdminOnly,
  requirePermission('admin.write'),
  requireJSON,
  sanitizeInput,
  performMaintenance
);

/**
 * User Management (Admin)
 */

// GET /api/admin/users - List all users
router.get(
  '/users',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('users.read'),
  validatePagination,
  sanitizeInput,
  listUsers
);

// PATCH /api/admin/users/:userId - Update user (admin)
router.patch(
  '/users/:userId',
  adminRateLimit,
  authenticate,
  adminOnly,
  validateUserId,
  requirePermission('users.write'),
  requireJSON,
  sanitizeInput,
  updateUser
);

// POST /api/admin/users/:userId/activate - Activate user account
router.post(
  '/users/:userId/activate',
  adminRateLimit,
  authenticate,
  adminOnly,
  validateUserId,
  requirePermission('users.write'),
  (req, res, next) => {
    req.body = { isActive: true };
    next();
  },
  updateUser
);

// POST /api/admin/users/:userId/deactivate - Deactivate user account
router.post(
  '/users/:userId/deactivate',
  adminRateLimit,
  authenticate,
  adminOnly,
  validateUserId,
  requirePermission('users.write'),
  (req, res, next) => {
    req.body = { isActive: false };
    next();
  },
  updateUser
);

// POST /api/admin/users/:userId/municipality-access - Grant municipality access
router.post(
  '/users/:userId/municipality-access',
  adminRateLimit,
  authenticate,
  adminOnly,
  validateUserId,
  requirePermission('users.write'),
  requireJSON,
  sanitizeInput,
  (req, res) => {
    const { userId } = req.params;
    const { municipalityId, action = 'grant' } = req.body;

    if (!municipalityId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MUNICIPALITY_ID_REQUIRED',
          message: 'Municipality ID is required'
        }
      });
    }

    // In a real implementation, this would update user's municipality access
    res.json({
      success: true,
      data: {
        userId,
        municipalityId,
        action,
        message: `Municipality access ${action === 'grant' ? 'granted' : 'revoked'} successfully`,
        updatedAt: new Date().toISOString()
      }
    });
  }
);

/**
 * Audit and Logging
 */

// GET /api/admin/audit-log - Get audit log entries
router.get(
  '/audit-log',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('admin.read'),
  validatePagination,
  sanitizeInput,
  getAuditLog
);

// GET /api/admin/logs - Get system logs
router.get(
  '/logs',
  adminRateLimit,
  authenticate,
  superAdminOnly,
  requirePermission('admin.read'),
  sanitizeInput,
  getLogs
);

/**
 * System Configuration
 */

// GET /api/admin/config - Get system configuration (placeholder)
router.get(
  '/config',
  adminRateLimit,
  authenticate,
  superAdminOnly,
  requirePermission('admin.read'),
  (req, res) => {
    // Mock configuration - in production, would return actual system config
    const config = {
      system: {
        version: '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
        uptime: process.uptime()
      },
      features: {
        azureIntegration: true,
        openaiAssistants: true,
        vectorSearch: true,
        multiMunicipality: true,
        bulkUpload: true
      },
      limits: {
        maxFileSize: '50MB',
        maxFilesPerUpload: 10,
        maxMunicipalities: 1000,
        maxUsersPerMunicipality: 500
      },
      services: {
        cosmos: 'enabled',
        blobStorage: 'enabled',
        aiSearch: 'enabled',
        keyVault: 'enabled'
      }
    };

    res.json({
      success: true,
      data: config
    });
  }
);

// PUT /api/admin/config - Update system configuration (placeholder)
router.put(
  '/config',
  adminRateLimit,
  authenticate,
  superAdminOnly,
  requirePermission('admin.write'),
  requireJSON,
  sanitizeInput,
  (req, res) => {
    const { section, updates } = req.body;

    if (!section || !updates) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_CONFIG_UPDATE',
          message: 'Section and updates are required'
        }
      });
    }

    // In a real implementation, this would update system configuration
    res.json({
      success: true,
      data: {
        message: 'Configuration updated successfully',
        section,
        updates: Object.keys(updates),
        updatedAt: new Date().toISOString(),
        updatedBy: req.user?.id
      }
    });
  }
);

/**
 * Monitoring and Alerts
 */

// GET /api/admin/alerts - Get system alerts (placeholder)
router.get(
  '/alerts',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('admin.read'),
  (req, res) => {
    const alerts = [
      {
        id: 'alert-1',
        type: 'warning',
        title: 'High Memory Usage',
        description: 'System memory usage is above 85%',
        timestamp: new Date(Date.now() - 10 * 60 * 1000),
        acknowledged: false
      },
      {
        id: 'alert-2',
        type: 'info',
        title: 'Scheduled Maintenance',
        description: 'System maintenance scheduled for tomorrow at 2 AM UTC',
        timestamp: new Date(Date.now() - 60 * 60 * 1000),
        acknowledged: true
      }
    ];

    res.json({
      success: true,
      data: {
        alerts,
        total: alerts.length,
        unacknowledged: alerts.filter(a => !a.acknowledged).length
      }
    });
  }
);

// POST /api/admin/alerts/:alertId/acknowledge - Acknowledge alert
router.post(
  '/alerts/:alertId/acknowledge',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('admin.write'),
  (req, res) => {
    const { alertId } = req.params;

    res.json({
      success: true,
      data: {
        alertId,
        acknowledged: true,
        acknowledgedAt: new Date().toISOString(),
        acknowledgedBy: req.user?.id
      }
    });
  }
);

/**
 * Backup and Recovery
 */

// POST /api/admin/backup - Create system backup (placeholder)
router.post(
  '/backup',
  adminRateLimit,
  authenticate,
  superAdminOnly,
  requirePermission('admin.write'),
  requireJSON,
  (req, res) => {
    const { type = 'full', includeDocuments = true } = req.body;

    res.json({
      success: true,
      data: {
        message: 'Backup initiated successfully',
        backupId: `backup_${Date.now()}`,
        type,
        includeDocuments,
        estimatedDuration: '30-45 minutes',
        initiatedAt: new Date().toISOString(),
        initiatedBy: req.user?.id
      }
    });
  }
);

// GET /api/admin/backups - List available backups (placeholder)
router.get(
  '/backups',
  adminRateLimit,
  authenticate,
  superAdminOnly,
  requirePermission('admin.read'),
  (req, res) => {
    const backups = [
      {
        id: 'backup_1640995200000',
        type: 'full',
        size: '2.4 GB',
        createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        status: 'completed',
        includesDocuments: true
      },
      {
        id: 'backup_1640908800000',
        type: 'incremental',
        size: '156 MB',
        createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
        status: 'completed',
        includesDocuments: false
      }
    ];

    res.json({
      success: true,
      data: {
        backups,
        total: backups.length,
        totalSize: '2.6 GB'
      }
    });
  }
);

export default router;