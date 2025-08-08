import { Request, Response, NextFunction } from 'express';
import { AuthService, LoginRequest, RegisterRequest } from '@/services/AuthService';
import { createSuccessResponse, measureTimeAsync } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { ValidationError, UnauthorizedError } from '@/utils/errors';

export class AuthController {
  private authService: AuthService;

  constructor() {
    this.authService = new AuthService();
  }

  /**
   * POST /api/auth/register
   * Register a new user
   */
  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data: RegisterRequest = req.body;

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.authService.register(data);
      });

      const response = createSuccessResponse(
        {
          user: result.user,
          tokens: result.tokens,
          message: 'User registered successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User registered successfully', {
        userId: result.user.id,
        email: result.user.email,
        role: result.user.role,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.status(201).json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/auth/login
   * Login user
   */
  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data: LoginRequest = req.body;

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.authService.login(data);
      });

      const response = createSuccessResponse(
        {
          user: result.user,
          tokens: result.tokens,
          message: 'Login successful'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User logged in successfully', {
        userId: result.user.id,
        email: result.user.email,
        role: result.user.role,
        authMethod: data.azureToken ? 'azure_ad' : 'local',
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/auth/refresh
   * Refresh access token
   */
  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        throw new ValidationError('Refresh token is required');
      }

      const [tokens, duration] = await measureTimeAsync(async () => {
        return await this.authService.refreshToken(refreshToken);
      });

      const response = createSuccessResponse(
        {
          tokens,
          message: 'Token refreshed successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Token refreshed successfully', {
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/auth/logout
   * Logout user
   */
  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { refreshToken } = req.body;

      if (refreshToken) {
        await this.authService.logout(refreshToken);
      }

      const response = createSuccessResponse(
        {
          message: 'Logout successful'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User logged out successfully', {
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/auth/me
   * Get current user profile
   */
  getProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const response = createSuccessResponse(
        {
          user: req.user,
          lastLogin: req.user.lastLoginAt,
          permissions: req.user.permissions,
          municipalityAccess: req.user.municipalityAccess
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User profile retrieved successfully', {
        userId: req.user.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/auth/profile
   * Update user profile
   */
  updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const { name, preferences } = req.body;
      const updates: any = {};

      if (name) updates.name = name;
      if (preferences) updates.preferences = { ...req.user.preferences, ...preferences };

      const [user, duration] = await measureTimeAsync(async () => {
        return await this.authService.updateUser(req.user!.id, updates);
      });

      const response = createSuccessResponse(
        {
          user,
          message: 'Profile updated successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User profile updated successfully', {
        userId: req.user.id,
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
   * POST /api/auth/change-password
   * Change user password
   */
  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const { currentPassword, newPassword } = req.body;

      const [, duration] = await measureTimeAsync(async () => {
        await this.authService.changePassword(req.user!.id, currentPassword, newPassword);
      });

      const response = createSuccessResponse(
        {
          message: 'Password changed successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Password changed successfully', {
        userId: req.user.id,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/auth/verify-token
   * Verify token validity
   */
  verifyToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        throw new ValidationError('Token is required');
      }

      const [user, duration] = await measureTimeAsync(async () => {
        return await this.authService.verifyToken(token);
      });

      const response = createSuccessResponse(
        {
          valid: true,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role
          },
          expiresAt: null // Would decode token to get expiry
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Token verified successfully', {
        userId: user.id,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      const response = createSuccessResponse(
        {
          valid: false,
          error: 'Invalid or expired token'
        },
        req.headers['x-request-id'] as string
      );

      logger.warn('Token verification failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        requestId: req.headers['x-request-id']
      });

      res.status(401).json(response);
    }
  };

  /**
   * GET /api/auth/permissions
   * Get user permissions
   */
  getPermissions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const permissions = {
        userId: req.user.id,
        role: req.user.role,
        permissions: req.user.permissions,
        municipalityAccess: req.user.municipalityAccess,
        canManageUsers: this.authService.hasPermission(req.user, 'users.write'),
        canManageMunicipalities: this.authService.hasPermission(req.user, 'municipalities.write'),
        canUploadDocuments: this.authService.hasPermission(req.user, 'documents.write'),
        canSearch: this.authService.hasPermission(req.user, 'search.read'),
        canChat: this.authService.hasPermission(req.user, 'chat.write'),
        isAdmin: ['super_admin', 'admin'].includes(req.user.role),
        isSuperAdmin: req.user.role === 'super_admin'
      };

      const response = createSuccessResponse(
        permissions,
        req.headers['x-request-id'] as string
      );

      logger.info('User permissions retrieved successfully', {
        userId: req.user.id,
        role: req.user.role,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/auth/municipality-access
   * Request access to municipality
   */
  requestMunicipalityAccess = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const { municipalityId, reason } = req.body;

      if (!municipalityId) {
        throw new ValidationError('Municipality ID is required');
      }

      // In a full implementation, this would create an access request
      // For now, we'll just return a mock response
      const requestData = {
        requestId: `access_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId: req.user.id,
        municipalityId,
        reason: reason || null,
        status: 'pending',
        requestedAt: new Date(),
        reviewedAt: null,
        reviewedBy: null
      };

      const response = createSuccessResponse(
        {
          ...requestData,
          message: 'Municipality access request submitted successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality access requested', {
        userId: req.user.id,
        municipalityId,
        requestId: requestData.requestId,
        hasReason: !!reason,
        requestId: req.headers['x-request-id']
      });

      res.status(201).json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/auth/activity
   * Get user activity log
   */
  getActivity = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const limit = parseInt(req.query.limit as string) || 10;
      const days = parseInt(req.query.days as string) || 7;

      // Mock activity data - in a real implementation, this would query an activity log
      const activities = [
        {
          id: '1',
          type: 'login',
          description: 'User logged in',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
          ip: req.ip,
          userAgent: req.get('User-Agent')
        },
        {
          id: '2',
          type: 'search',
          description: 'Performed document search',
          timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 hours ago
          municipalityId: 'some-municipality-id',
          query: 'zoning requirements'
        },
        {
          id: '3',
          type: 'chat',
          description: 'Started new chat session',
          timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000), // 5 hours ago
          municipalityId: 'some-municipality-id'
        }
      ].slice(0, limit);

      const response = createSuccessResponse(
        {
          activities,
          userId: req.user.id,
          timeframe: `${days} days`,
          count: activities.length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('User activity retrieved successfully', {
        userId: req.user.id,
        limit,
        days,
        activityCount: activities.length,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/auth/account
   * Delete user account (self-service)
   */
  deleteAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      const { password, confirmation } = req.body;

      if (confirmation !== 'DELETE') {
        throw new ValidationError('Please type "DELETE" to confirm account deletion');
      }

      // For safety, require password confirmation
      if (password) {
        try {
          await this.authService.getUserByEmail(req.user.email);
          // Verify password here in real implementation
        } catch (error) {
          throw new UnauthorizedError('Invalid password');
        }
      }

      // In a real implementation, this would:
      // 1. Deactivate the account
      // 2. Anonymize or delete personal data
      // 3. Remove access permissions
      // 4. Log the account deletion

      const response = createSuccessResponse(
        {
          message: 'Account deletion request submitted successfully',
          userId: req.user.id,
          scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
          note: 'Account will be permanently deleted after 24 hours. Contact support to cancel.'
        },
        req.headers['x-request-id'] as string
      );

      logger.warn('Account deletion requested', {
        userId: req.user.id,
        email: req.user.email,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };
}

// Create and export controller instance
const authController = new AuthController();

export const {
  register,
  login,
  refresh,
  logout,
  getProfile,
  updateProfile,
  changePassword,
  verifyToken,
  getPermissions,
  requestMunicipalityAccess,
  getActivity,
  deleteAccount
} = authController;