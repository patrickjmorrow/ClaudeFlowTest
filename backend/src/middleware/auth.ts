import { Request, Response, NextFunction } from 'express';
import { AuthService, JWTPayload } from '@/services/AuthService';
import { User, UserRole } from '@/models';
import { UnauthorizedError, ForbiddenError } from '@/utils/errors';
import { logger } from '@/utils/logger';

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: User;
      token?: string;
    }
  }
}

export class AuthMiddleware {
  private authService: AuthService;

  constructor() {
    this.authService = new AuthService();
  }

  /**
   * Authenticate user from JWT token
   */
  authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = this.extractToken(req);
      
      if (!token) {
        throw new UnauthorizedError('Authentication token required');
      }

      // Verify token and get user
      const user = await this.authService.verifyToken(token);
      
      // Attach user and token to request
      req.user = user;
      req.token = token;

      next();

    } catch (error) {
      logger.warn('Authentication failed', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        path: req.path,
        method: req.method,
        ip: req.ip
      });

      if (error instanceof UnauthorizedError) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTHENTICATION_FAILED',
            message: 'Authentication failed'
          }
        });
      } else {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_TOKEN',
            message: 'Invalid or expired token'
          }
        });
      }
    }
  };

  /**
   * Optional authentication - doesn't fail if no token
   */
  optionalAuthenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = this.extractToken(req);
      
      if (token) {
        const user = await this.authService.verifyToken(token);
        req.user = user;
        req.token = token;
      }

      next();

    } catch (error) {
      // Log but don't fail
      logger.debug('Optional authentication failed', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        path: req.path
      });
      next();
    }
  };

  /**
   * Authorize user with specific role
   */
  authorize = (roles: UserRole | UserRole[]) => {
    const allowedRoles = Array.isArray(roles) ? roles : [roles];

    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTHENTICATION_REQUIRED',
            message: 'Authentication required'
          }
        });
        return;
      }

      if (!allowedRoles.includes(req.user.role)) {
        logger.warn('Authorization failed - insufficient role', {
          userId: req.user.id,
          userRole: req.user.role,
          requiredRoles: allowedRoles,
          path: req.path
        });

        res.status(403).json({
          success: false,
          error: {
            code: 'INSUFFICIENT_PERMISSIONS',
            message: 'Insufficient permissions'
          }
        });
        return;
      }

      next();
    };
  };

  /**
   * Check specific permission
   */
  requirePermission = (permission: string) => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTHENTICATION_REQUIRED',
            message: 'Authentication required'
          }
        });
        return;
      }

      if (!this.authService.hasPermission(req.user, permission)) {
        logger.warn('Authorization failed - missing permission', {
          userId: req.user.id,
          requiredPermission: permission,
          userPermissions: req.user.permissions,
          path: req.path
        });

        res.status(403).json({
          success: false,
          error: {
            code: 'PERMISSION_DENIED',
            message: `Permission '${permission}' required`
          }
        });
        return;
      }

      next();
    };
  };

  /**
   * Check municipality access
   */
  requireMunicipalityAccess = (municipalityIdParam: string = 'municipalityId') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTHENTICATION_REQUIRED',
            message: 'Authentication required'
          }
        });
        return;
      }

      const municipalityId = req.params[municipalityIdParam] || req.body.municipalityId;
      
      if (!municipalityId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'MUNICIPALITY_ID_REQUIRED',
            message: 'Municipality ID required'
          }
        });
        return;
      }

      if (!this.authService.hasAccessToMunicipality(req.user, municipalityId)) {
        logger.warn('Authorization failed - no municipality access', {
          userId: req.user.id,
          municipalityId,
          userAccess: req.user.municipalityAccess,
          path: req.path
        });

        res.status(403).json({
          success: false,
          error: {
            code: 'MUNICIPALITY_ACCESS_DENIED',
            message: 'Access to municipality denied'
          }
        });
        return;
      }

      next();
    };
  };

  /**
   * Admin only access
   */
  adminOnly = this.authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN]);

  /**
   * Super admin only access
   */
  superAdminOnly = this.authorize(UserRole.SUPER_ADMIN);

  /**
   * Municipality admin or higher
   */
  municipalityAdminOrHigher = this.authorize([
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MUNICIPALITY_ADMIN
  ]);

  /**
   * Extract token from request
   */
  private extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    
    if (!authHeader) {
      return null;
    }

    const parts = authHeader.split(' ');
    
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }

    return parts[1];
  }
}

// Create singleton instance
const authMiddleware = new AuthMiddleware();

// Export individual middleware functions
export const authenticate = authMiddleware.authenticate;
export const optionalAuthenticate = authMiddleware.optionalAuthenticate;
export const authorize = authMiddleware.authorize;
export const requirePermission = authMiddleware.requirePermission;
export const requireMunicipalityAccess = authMiddleware.requireMunicipalityAccess;
export const adminOnly = authMiddleware.adminOnly;
export const superAdminOnly = authMiddleware.superAdminOnly;
export const municipalityAdminOrHigher = authMiddleware.municipalityAdminOrHigher;

export default authMiddleware;