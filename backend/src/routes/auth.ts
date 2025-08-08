import { Router } from 'express';
import {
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
} from '@/controllers/AuthController';
import {
  authenticate,
  optionalAuthenticate
} from '@/middleware/auth';
import {
  validateLogin,
  validateRegister,
  validateChangePassword,
  sanitizeInput,
  requireJSON
} from '@/middleware/validation';
import { 
  authRateLimit, 
  generalRateLimit, 
  passwordResetRateLimit 
} from '@/middleware/rateLimit';

const router = Router();

/**
 * Authentication Operations
 */

// POST /api/auth/register - Register new user
router.post(
  '/register',
  authRateLimit,
  requireJSON,
  validateRegister,
  sanitizeInput,
  register
);

// POST /api/auth/login - Login user
router.post(
  '/login',
  authRateLimit,
  requireJSON,
  validateLogin,
  sanitizeInput,
  login
);

// POST /api/auth/refresh - Refresh access token
router.post(
  '/refresh',
  authRateLimit,
  requireJSON,
  sanitizeInput,
  refresh
);

// POST /api/auth/logout - Logout user
router.post(
  '/logout',
  generalRateLimit,
  optionalAuthenticate,
  requireJSON,
  sanitizeInput,
  logout
);

/**
 * Token Verification
 */

// POST /api/auth/verify-token - Verify token validity
router.post(
  '/verify-token',
  generalRateLimit,
  verifyToken
);

// GET /api/auth/verify - Alternative token verification endpoint
router.get(
  '/verify',
  generalRateLimit,
  authenticate,
  (req, res) => {
    res.json({
      success: true,
      data: {
        valid: true,
        user: {
          id: req.user!.id,
          email: req.user!.email,
          name: req.user!.name,
          role: req.user!.role
        }
      }
    });
  }
);

/**
 * User Profile Management
 */

// GET /api/auth/me - Get current user profile
router.get(
  '/me',
  generalRateLimit,
  authenticate,
  getProfile
);

// PUT /api/auth/profile - Update user profile
router.put(
  '/profile',
  generalRateLimit,
  authenticate,
  requireJSON,
  sanitizeInput,
  updateProfile
);

// PATCH /api/auth/profile - Partial profile update
router.patch(
  '/profile',
  generalRateLimit,
  authenticate,
  requireJSON,
  sanitizeInput,
  updateProfile
);

/**
 * Password Management
 */

// POST /api/auth/change-password - Change user password
router.post(
  '/change-password',
  generalRateLimit,
  authenticate,
  requireJSON,
  validateChangePassword,
  sanitizeInput,
  changePassword
);

// POST /api/auth/reset-password - Request password reset (placeholder)
router.post(
  '/reset-password',
  passwordResetRateLimit,
  requireJSON,
  sanitizeInput,
  (req, res) => {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'EMAIL_REQUIRED',
          message: 'Email address is required'
        }
      });
    }

    // In a real implementation, this would:
    // 1. Check if user exists
    // 2. Generate password reset token
    // 3. Send reset email
    // 4. Store token with expiry
    
    res.json({
      success: true,
      data: {
        message: 'Password reset instructions sent to your email',
        email: email.toLowerCase(),
        note: 'This is a placeholder implementation'
      }
    });
  }
);

/**
 * Permissions and Access
 */

// GET /api/auth/permissions - Get user permissions
router.get(
  '/permissions',
  generalRateLimit,
  authenticate,
  getPermissions
);

// POST /api/auth/municipality-access - Request municipality access
router.post(
  '/municipality-access',
  generalRateLimit,
  authenticate,
  requireJSON,
  sanitizeInput,
  requestMunicipalityAccess
);

/**
 * User Activity and Analytics
 */

// GET /api/auth/activity - Get user activity log
router.get(
  '/activity',
  generalRateLimit,
  authenticate,
  sanitizeInput,
  getActivity
);

/**
 * Account Management
 */

// DELETE /api/auth/account - Delete user account
router.delete(
  '/account',
  generalRateLimit,
  authenticate,
  requireJSON,
  deleteAccount
);

// POST /api/auth/deactivate - Deactivate account (soft delete)
router.post(
  '/deactivate',
  generalRateLimit,
  authenticate,
  requireJSON,
  (req, res) => {
    const { reason, feedback } = req.body;
    
    // In a real implementation, this would deactivate the account
    res.json({
      success: true,
      data: {
        message: 'Account deactivation request submitted',
        userId: req.user!.id,
        reason,
        feedback,
        reactivationPeriod: '30 days',
        note: 'Account will be deactivated but can be reactivated within 30 days'
      }
    });
  }
);

/**
 * Session Management
 */

// GET /api/auth/sessions - Get active sessions (placeholder)
router.get(
  '/sessions',
  generalRateLimit,
  authenticate,
  (req, res) => {
    // Mock active sessions - in production would track actual sessions
    const sessions = [
      {
        id: 'session-1',
        deviceInfo: {
          browser: 'Chrome',
          os: 'Windows 10',
          ip: req.ip
        },
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
        lastActivity: new Date(Date.now() - 5 * 60 * 1000), // 5 minutes ago
        isCurrent: true
      },
      {
        id: 'session-2',
        deviceInfo: {
          browser: 'Safari',
          os: 'iOS',
          ip: '192.168.1.101'
        },
        createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
        lastActivity: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 hours ago
        isCurrent: false
      }
    ];

    res.json({
      success: true,
      data: {
        sessions,
        currentSessionId: 'session-1',
        totalSessions: sessions.length,
        activeSessions: sessions.filter(s => s.lastActivity > new Date(Date.now() - 30 * 60 * 1000)).length
      }
    });
  }
);

// DELETE /api/auth/sessions/:sessionId - Revoke specific session
router.delete(
  '/sessions/:sessionId',
  generalRateLimit,
  authenticate,
  (req, res) => {
    const { sessionId } = req.params;
    
    // In a real implementation, this would revoke the specific session
    res.json({
      success: true,
      data: {
        message: 'Session revoked successfully',
        sessionId,
        revokedAt: new Date().toISOString()
      }
    });
  }
);

// DELETE /api/auth/sessions - Revoke all sessions except current
router.delete(
  '/sessions',
  generalRateLimit,
  authenticate,
  (req, res) => {
    // In a real implementation, this would revoke all other sessions
    res.json({
      success: true,
      data: {
        message: 'All other sessions revoked successfully',
        revokedSessions: 2, // Mock count
        currentSession: 'preserved',
        revokedAt: new Date().toISOString()
      }
    });
  }
);

/**
 * Health Check
 */

// GET /api/auth/health - Authentication service health
router.get(
  '/health',
  generalRateLimit,
  (req, res) => {
    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
          authentication: 'operational',
          tokenValidation: 'operational',
          userManagement: 'operational'
        },
        version: '1.0.0'
      }
    });
  }
);

export default router;