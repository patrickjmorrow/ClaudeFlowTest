import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '@/models';
import { AuthenticatedRequest, JWTPayload, UserRole, AppError } from '@/types';
import { logger } from '@/utils/logger';
import redisClient from '@/config/redis';

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

export class AuthService {
  static generateTokens(payload: any) {
    const accessToken = jwt.sign(payload, JWT_SECRET, {
      expiresIn: JWT_EXPIRES_IN,
      issuer: 'udo-search-api',
      audience: 'udo-search-client'
    });

    const refreshToken = jwt.sign(
      { userId: payload.userId, type: 'refresh' },
      JWT_SECRET,
      {
        expiresIn: JWT_REFRESH_EXPIRES_IN,
        issuer: 'udo-search-api',
        audience: 'udo-search-client'
      }
    );

    return { accessToken, refreshToken };
  }

  static async verifyToken(token: string): Promise<JWTPayload> {
    try {
      const decoded = jwt.verify(token, JWT_SECRET, {
        issuer: 'udo-search-api',
        audience: 'udo-search-client'
      }) as JWTPayload;

      // Check if token is blacklisted (if Redis is available)
      if (redisClient.isConnectionActive()) {
        const isBlacklisted = await redisClient.get(`blacklist:${token}`);
        if (isBlacklisted) {
          throw new AppError('Token has been revoked', 401);
        }
      }

      return decoded;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AppError('Invalid token', 401);
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError('Token expired', 401);
      }
      throw error;
    }
  }

  static async blacklistToken(token: string) {
    if (redisClient.isConnectionActive()) {
      try {
        const decoded = jwt.decode(token) as JWTPayload;
        if (decoded && decoded.exp) {
          const expiresIn = decoded.exp - Math.floor(Date.now() / 1000);
          if (expiresIn > 0) {
            await redisClient.set(`blacklist:${token}`, 'true', expiresIn);
          }
        }
      } catch (error) {
        logger.error('Failed to blacklist token', error);
      }
    }
  }
}

// Authentication middleware
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Access token is required', 401);
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    if (!token) {
      throw new AppError('Access token is required', 401);
    }

    // Verify token
    const decoded = await AuthService.verifyToken(token);
    
    // Fetch user from database
    const user = await User.findById(decoded.userId).populate('municipalityId');
    
    if (!user) {
      throw new AppError('User not found', 401);
    }

    if (!user.isActive) {
      throw new AppError('User account is deactivated', 401);
    }

    // Attach user and token to request
    (req as AuthenticatedRequest).user = user;
    (req as AuthenticatedRequest).token = token;
    
    logger.debug('User authenticated successfully', undefined, {
      userId: user._id,
      email: user.email,
      role: user.role,
      requestId: req.header('x-request-id')
    });
    
    next();
  } catch (error) {
    logger.error('Authentication failed', error, {
      url: req.url,
      method: req.method,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    } else {
      res.status(401).json({
        success: false,
        message: 'Authentication failed'
      });
    }
  }
};

// Optional authentication middleware (doesn't fail if no token)
export const optionalAuthenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.header('Authorization');
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      
      if (token) {
        const decoded = await AuthService.verifyToken(token);
        const user = await User.findById(decoded.userId).populate('municipalityId');
        
        if (user && user.isActive) {
          (req as AuthenticatedRequest).user = user;
          (req as AuthenticatedRequest).token = token;
        }
      }
    }
    
    next();
  } catch (error) {
    // Log but don't fail - this is optional authentication
    logger.debug('Optional authentication failed', error);
    next();
  }
};

// Role-based authorization middleware
export const authorize = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = (req as AuthenticatedRequest).user;
      
      if (!user) {
        throw new AppError('Authentication required', 401);
      }

      if (!roles.includes(user.role)) {
        throw new AppError('Insufficient permissions', 403);
      }

      logger.debug('Authorization successful', undefined, {
        userId: user._id,
        role: user.role,
        requiredRoles: roles
      });
      
      next();
    } catch (error) {
      logger.error('Authorization failed', error, {
        url: req.url,
        method: req.method,
        userId: (req as AuthenticatedRequest).user?._id
      });
      
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message
        });
      } else {
        res.status(403).json({
          success: false,
          message: 'Authorization failed'
        });
      }
    }
  };
};

// Municipality-specific authorization
export const authorizeMunicipality = (paramName: string = 'municipalityId') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = (req as AuthenticatedRequest).user;
      
      if (!user) {
        throw new AppError('Authentication required', 401);
      }

      // Super admins can access any municipality
      if (user.role === UserRole.SUPER_ADMIN) {
        return next();
      }

      // Municipality admins can only access their own municipality
      if (user.role === UserRole.MUNICIPALITY_ADMIN) {
        const requestedMunicipalityId = req.params[paramName] || req.body[paramName];
        
        if (!requestedMunicipalityId) {
          throw new AppError('Municipality ID is required', 400);
        }

        if (user.municipalityId?.toString() !== requestedMunicipalityId) {
          throw new AppError('Access denied to this municipality', 403);
        }
      }

      // Regular users can only access their own municipality's public data
      if (user.role === UserRole.USER) {
        const requestedMunicipalityId = req.params[paramName] || req.body[paramName];
        
        if (requestedMunicipalityId && user.municipalityId?.toString() !== requestedMunicipalityId) {
          throw new AppError('Access denied to this municipality', 403);
        }
      }

      next();
    } catch (error) {
      logger.error('Municipality authorization failed', error, {
        url: req.url,
        method: req.method,
        userId: (req as AuthenticatedRequest).user?._id
      });
      
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message
        });
      } else {
        res.status(403).json({
          success: false,
          message: 'Municipality authorization failed'
        });
      }
    }
  };
};

// Check if user owns resource
export const authorizeOwnership = (userField: string = 'uploadedBy') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = (req as AuthenticatedRequest).user;
      
      if (!user) {
        throw new AppError('Authentication required', 401);
      }

      // Super admins can access any resource
      if (user.role === UserRole.SUPER_ADMIN) {
        return next();
      }

      // Check ownership or municipality access
      const resource = req.body;
      
      if (resource[userField]?.toString() === user._id) {
        return next();
      }

      // If user is municipality admin, check if resource belongs to their municipality
      if (user.role === UserRole.MUNICIPALITY_ADMIN && resource.municipalityId) {
        if (resource.municipalityId.toString() === user.municipalityId?.toString()) {
          return next();
        }
      }

      throw new AppError('Access denied to this resource', 403);
    } catch (error) {
      logger.error('Ownership authorization failed', error, {
        url: req.url,
        method: req.method,
        userId: (req as AuthenticatedRequest).user?._id
      });
      
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message
        });
      } else {
        res.status(403).json({
          success: false,
          message: 'Ownership authorization failed'
        });
      }
    }
  };
};
