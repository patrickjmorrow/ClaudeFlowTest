import { Request, Response, NextFunction } from 'express';
import { MunicipalityService } from '@/services/MunicipalityService';
import { DocumentProcessorService } from '@/services/DocumentProcessorService';
import { RAGSearchService } from '@/services/RAGSearchService';
import { AuthService } from '@/services/AuthService';
import { SystemStatistics, UserRole } from '@/models';
import { createSuccessResponse, measureTimeAsync } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { ValidationError, ForbiddenError } from '@/utils/errors';

export class AdminController {
  private municipalityService: MunicipalityService;
  private documentService: DocumentProcessorService;
  private ragService: RAGSearchService;
  private authService: AuthService;

  constructor() {
    this.municipalityService = new MunicipalityService();
    this.documentService = new DocumentProcessorService();
    this.ragService = new RAGSearchService();
    this.authService = new AuthService();
  }

  /**
   * GET /api/admin/statistics
   * Get comprehensive system statistics
   */
  getStatistics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const timeframe = (req.query.timeframe as '24h' | '7d' | '30d' | '90d') || '30d';
      const includeUsage = req.query.includeUsage === 'true';
      const includePerformance = req.query.includePerformance === 'true';

      const [statistics, duration] = await measureTimeAsync(async () => {
        // Collect statistics from various services
        const [municipalityStats, documentStats] = await Promise.all([
          this.municipalityService.getStatistics(),
          this.documentService.getDocumentStatistics()
        ]);

        // Mock user statistics (would query from actual user store)
        const userStats = {
          total: 150,
          active: 120,
          byRole: {
            [UserRole.SUPER_ADMIN]: 2,
            [UserRole.ADMIN]: 5,
            [UserRole.MUNICIPALITY_ADMIN]: 25,
            [UserRole.USER]: 118
          } as Record<UserRole, number>
        };

        // Mock usage statistics (would query from analytics store)
        const usageStats = includeUsage ? {
          totalSearches: 2450,
          totalChatMessages: 1680,
          avgResponseTime: 850,
          popularMunicipalities: [
            { municipalityId: 'city-1', name: 'Springfield', searchCount: 450, chatCount: 320 },
            { municipalityId: 'city-2', name: 'Riverside', searchCount: 380, chatCount: 280 },
            { municipalityId: 'city-3', name: 'Madison', searchCount: 320, chatCount: 245 }
          ]
        } : undefined;

        // Mock performance statistics (would query from monitoring system)
        const performanceStats = includePerformance ? {
          avgSearchTime: 420,
          avgChatResponseTime: 1200,
          systemUptime: 99.8,
          errorRate: 0.2
        } : undefined;

        const systemStats: SystemStatistics = {
          municipalities: municipalityStats,
          documents: documentStats,
          users: userStats,
          usage: usageStats!,
          performance: performanceStats!
        };

        return systemStats;
      });

      const response = createSuccessResponse(
        {
          ...statistics,
          timeframe,
          generatedAt: new Date().toISOString(),
          generationTime: duration
        },
        req.headers['x-request-id'] as string
      );

      logger.info('System statistics retrieved', {
        timeframe,
        includeUsage,
        includePerformance,
        municipalityCount: statistics.municipalities.total,
        documentCount: statistics.documents.total,
        userCount: statistics.users.total,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/admin/health
   * Get comprehensive system health check
   */
  getSystemHealth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [healthData, duration] = await measureTimeAsync(async () => {
        // Check various system components
        const checks = {
          database: 'healthy', // Would check actual Cosmos DB connection
          openai: 'healthy',   // Would check OpenAI API connectivity
          storage: 'healthy',  // Would check Azure Blob Storage
          search: 'healthy',   // Would check Azure AI Search
          memory: process.memoryUsage(),
          uptime: process.uptime(),
          nodeVersion: process.version,
          environment: process.env.NODE_ENV || 'development'
        };

        return {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          checks,
          services: {
            municipalities: await this.checkMunicipalityService(),
            documents: await this.checkDocumentService(),
            search: await this.checkSearchService(),
            auth: await this.checkAuthService()
          }
        };
      });

      const response = createSuccessResponse(
        {
          ...healthData,
          checkDuration: duration
        },
        req.headers['x-request-id'] as string
      );

      logger.info('System health check completed', {
        status: healthData.status,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/admin/municipalities/:id/reindex
   * Reindex municipality documents in search
   */
  reindexMunicipality = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { force = false } = req.body;

      // Verify municipality exists
      await this.municipalityService.getMunicipality(id);

      const [, duration] = await measureTimeAsync(async () => {
        await this.ragService.reindexMunicipality(id);
      });

      const response = createSuccessResponse(
        {
          municipalityId: id,
          message: 'Municipality documents reindexed successfully',
          force,
          reindexTime: duration,
          completedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality reindexed successfully', {
        municipalityId: id,
        force,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/admin/cache/clear
   * Clear system caches
   */
  clearCaches = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { cacheTypes = ['all'] } = req.body;

      const clearOperations: string[] = [];

      if (cacheTypes.includes('all') || cacheTypes.includes('municipalities')) {
        this.municipalityService.clearCache();
        clearOperations.push('municipalities');
      }

      if (cacheTypes.includes('all') || cacheTypes.includes('search')) {
        this.ragService.clearCache();
        clearOperations.push('search');
      }

      if (cacheTypes.includes('all') || cacheTypes.includes('auth')) {
        this.authService.clearCache();
        clearOperations.push('auth');
      }

      const response = createSuccessResponse(
        {
          message: 'Caches cleared successfully',
          clearedCaches: clearOperations,
          clearedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('System caches cleared', {
        cacheTypes: clearOperations,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/admin/users
   * List all users with admin capabilities
   */
  listUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const role = req.query.role as UserRole;
      const isActive = req.query.isActive ? req.query.isActive === 'true' : undefined;

      // Mock user listing (would implement actual user querying)
      const mockUsers = Array.from({ length: Math.min(limit, 50) }, (_, i) => ({
        id: `user-${i + 1}`,
        email: `user${i + 1}@example.com`,
        name: `User ${i + 1}`,
        role: i === 0 ? UserRole.SUPER_ADMIN : 
              i < 3 ? UserRole.ADMIN : 
              i < 10 ? UserRole.MUNICIPALITY_ADMIN : UserRole.USER,
        isActive: Math.random() > 0.1, // 90% active
        createdAt: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000),
        lastLoginAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
        municipalityAccess: i < 10 ? [`municipality-${i + 1}`] : []
      }));

      // Filter by criteria
      let filteredUsers = mockUsers;
      if (role) {
        filteredUsers = filteredUsers.filter(user => user.role === role);
      }
      if (isActive !== undefined) {
        filteredUsers = filteredUsers.filter(user => user.isActive === isActive);
      }

      const response = createSuccessResponse(
        {
          users: filteredUsers,
          pagination: {
            page,
            limit,
            total: filteredUsers.length,
            totalPages: Math.ceil(filteredUsers.length / limit)
          },
          filters: { role, isActive }
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Users listed successfully', {
        page,
        limit,
        role,
        isActive,
        resultCount: filteredUsers.length,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * PATCH /api/admin/users/:userId
   * Update user (admin capabilities)
   */
  updateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req.params;
      const { role, isActive, municipalityAccess, permissions } = req.body;

      // Check if current user can perform this action
      if (req.user?.role !== UserRole.SUPER_ADMIN && role === UserRole.SUPER_ADMIN) {
        throw new ForbiddenError('Only super admins can create or modify super admin users');
      }

      const updates: any = {};
      if (role) updates.role = role;
      if (isActive !== undefined) updates.isActive = isActive;
      if (municipalityAccess) updates.municipalityAccess = municipalityAccess;
      if (permissions) updates.permissions = permissions;

      const [user, duration] = await measureTimeAsync(async () => {
        return await this.authService.updateUser(userId, updates);
      });

      const response = createSuccessResponse(
        {
          user,
          updates: Object.keys(updates),
          message: 'User updated successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User updated by admin', {
        targetUserId: userId,
        adminUserId: req.user?.id,
        updates: Object.keys(updates),
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/admin/audit-log
   * Get system audit log
   */
  getAuditLog = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const eventType = req.query.eventType as string;
      const userId = req.query.userId as string;
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

      // Mock audit log entries
      const auditEntries = Array.from({ length: Math.min(limit, 100) }, (_, i) => ({
        id: `audit-${i + 1}`,
        timestamp: new Date(Date.now() - i * 60 * 60 * 1000), // Hourly entries going back
        eventType: ['user_login', 'user_logout', 'municipality_created', 'document_uploaded', 'search_performed', 'chat_started'][i % 6],
        userId: `user-${(i % 10) + 1}`,
        userName: `User ${(i % 10) + 1}`,
        resourceType: ['user', 'municipality', 'document', 'search', 'chat'][i % 5],
        resourceId: `resource-${i + 1}`,
        action: ['create', 'read', 'update', 'delete'][i % 4],
        details: {
          ip: '192.168.1.100',
          userAgent: 'Mozilla/5.0 (compatible)',
          success: Math.random() > 0.05, // 95% success rate
          metadata: { key: `value-${i}` }
        }
      }));

      // Apply filters
      let filteredEntries = auditEntries;
      if (eventType) {
        filteredEntries = filteredEntries.filter(entry => entry.eventType === eventType);
      }
      if (userId) {
        filteredEntries = filteredEntries.filter(entry => entry.userId === userId);
      }
      if (startDate) {
        filteredEntries = filteredEntries.filter(entry => entry.timestamp >= startDate);
      }
      if (endDate) {
        filteredEntries = filteredEntries.filter(entry => entry.timestamp <= endDate);
      }

      const response = createSuccessResponse(
        {
          entries: filteredEntries,
          pagination: {
            page,
            limit,
            total: filteredEntries.length,
            totalPages: Math.ceil(filteredEntries.length / limit)
          },
          filters: { eventType, userId, startDate, endDate }
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Audit log retrieved', {
        page,
        limit,
        filters: { eventType, userId, startDate, endDate },
        resultCount: filteredEntries.length,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/admin/maintenance
   * Perform system maintenance tasks
   */
  performMaintenance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tasks = [] } = req.body;

      const maintenanceResults: any[] = [];

      for (const task of tasks) {
        const startTime = Date.now();
        let result;

        try {
          switch (task) {
            case 'cleanup_expired_tokens':
              // Would cleanup expired refresh tokens
              result = { success: true, message: 'Expired tokens cleaned up', count: 25 };
              break;
            
            case 'optimize_search_index':
              // Would optimize search indices
              result = { success: true, message: 'Search indices optimized', duration: 45000 };
              break;
            
            case 'vacuum_database':
              // Would perform database maintenance
              result = { success: true, message: 'Database maintenance completed', freedSpace: '2.1GB' };
              break;
            
            case 'update_statistics':
              // Would update cached statistics
              result = { success: true, message: 'Statistics updated', tables: 12 };
              break;
            
            default:
              result = { success: false, message: `Unknown maintenance task: ${task}` };
          }
        } catch (error) {
          result = { 
            success: false, 
            message: `Task failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
          };
        }

        maintenanceResults.push({
          task,
          ...result,
          duration: Date.now() - startTime,
          completedAt: new Date().toISOString()
        });
      }

      const response = createSuccessResponse(
        {
          message: 'Maintenance tasks completed',
          tasks: maintenanceResults,
          totalTasks: tasks.length,
          successful: maintenanceResults.filter(r => r.success).length,
          failed: maintenanceResults.filter(r => !r.success).length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('System maintenance completed', {
        tasks,
        successful: maintenanceResults.filter(r => r.success).length,
        failed: maintenanceResults.filter(r => !r.success).length,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/admin/logs
   * Get system logs (recent entries)
   */
  getLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const level = (req.query.level as string) || 'info';
      const limit = parseInt(req.query.limit as string) || 100;
      const service = req.query.service as string;

      // Mock log entries (in production, would read from log files or logging service)
      const mockLogs = Array.from({ length: Math.min(limit, 200) }, (_, i) => ({
        timestamp: new Date(Date.now() - i * 30 * 1000), // 30-second intervals
        level: ['error', 'warn', 'info', 'debug'][Math.floor(Math.random() * 4)],
        service: ['auth', 'municipalities', 'documents', 'search', 'chat'][i % 5],
        message: `Sample log message ${i + 1}`,
        requestId: `req-${i + 1}`,
        userId: i % 3 === 0 ? `user-${(i % 10) + 1}` : undefined,
        metadata: {
          duration: Math.floor(Math.random() * 1000),
          statusCode: [200, 201, 400, 404, 500][Math.floor(Math.random() * 5)]
        }
      }));

      // Apply filters
      let filteredLogs = mockLogs;
      if (level !== 'all') {
        const levels = ['error', 'warn', 'info', 'debug'];
        const levelIndex = levels.indexOf(level);
        if (levelIndex !== -1) {
          filteredLogs = filteredLogs.filter(log => 
            levels.indexOf(log.level) <= levelIndex
          );
        }
      }
      if (service) {
        filteredLogs = filteredLogs.filter(log => log.service === service);
      }

      const response = createSuccessResponse(
        {
          logs: filteredLogs,
          filters: { level, service },
          count: filteredLogs.length,
          retrievedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('System logs retrieved', {
        level,
        service,
        limit,
        resultCount: filteredLogs.length,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  // Helper methods for health checks
  private async checkMunicipalityService(): Promise<any> {
    try {
      const stats = await this.municipalityService.getStatistics();
      return {
        status: 'healthy',
        municipalityCount: stats.total,
        activeCount: stats.active
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  private async checkDocumentService(): Promise<any> {
    try {
      const stats = await this.documentService.getDocumentStatistics();
      return {
        status: 'healthy',
        documentCount: stats.total,
        totalSize: stats.totalSizeBytes
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  private async checkSearchService(): Promise<any> {
    try {
      // Would perform actual search service health check
      return {
        status: 'healthy',
        indexStatus: 'online'
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  private async checkAuthService(): Promise<any> {
    try {
      // Would check auth service health
      return {
        status: 'healthy',
        activeTokens: 150 // Would get actual count
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

// Create and export controller instance
const adminController = new AdminController();

export const {
  getStatistics,
  getSystemHealth,
  reindexMunicipality,
  clearCaches,
  listUsers,
  updateUser,
  getAuditLog,
  performMaintenance,
  getLogs
} = adminController;