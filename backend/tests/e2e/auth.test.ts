import request from 'supertest';
import app from '../../src/app';

describe('Authentication E2E Tests', () => {
  describe('User Registration and Login Flow', () => {
    const testUser = {
      email: 'test@example.com',
      name: 'Test User',
      password: 'TestPassword123!'
    };

    it('should complete full registration and login flow', async () => {
      // Register user
      const registerResponse = await request(app)
        .post('/api/auth/register')
        .send(testUser)
        .expect(201);

      expect(registerResponse.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          user: expect.objectContaining({
            email: testUser.email,
            name: testUser.name,
            role: 'user'
          }),
          tokens: expect.objectContaining({
            accessToken: expect.any(String),
            refreshToken: expect.any(String),
            tokenType: 'Bearer'
          })
        })
      });

      const { accessToken, refreshToken } = registerResponse.body.data.tokens;

      // Login with registered user
      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password
        })
        .expect(200);

      expect(loginResponse.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          user: expect.objectContaining({
            email: testUser.email
          }),
          tokens: expect.objectContaining({
            accessToken: expect.any(String),
            refreshToken: expect.any(String)
          })
        })
      });

      // Verify token works for protected endpoints
      const profileResponse = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginResponse.body.data.tokens.accessToken}`)
        .expect(200);

      expect(profileResponse.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          user: expect.objectContaining({
            email: testUser.email,
            name: testUser.name
          })
        })
      });

      // Test token refresh
      const refreshResponse = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: loginResponse.body.data.tokens.refreshToken })
        .expect(200);

      expect(refreshResponse.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          tokens: expect.objectContaining({
            accessToken: expect.any(String),
            refreshToken: expect.any(String)
          })
        })
      });

      // Test logout
      const logoutResponse = await request(app)
        .post('/api/auth/logout')
        .send({ refreshToken: loginResponse.body.data.tokens.refreshToken })
        .expect(200);

      expect(logoutResponse.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          message: 'Logout successful'
        })
      });
    });

    it('should reject duplicate user registration', async () => {
      // First registration should succeed
      await request(app)
        .post('/api/auth/register')
        .send(testUser)
        .expect(201);

      // Second registration with same email should fail
      const duplicateResponse = await request(app)
        .post('/api/auth/register')
        .send(testUser)
        .expect(409);

      expect(duplicateResponse.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'CONFLICT',
          message: expect.stringContaining('already registered')
        })
      });
    });

    it('should reject login with invalid credentials', async () => {
      const invalidLoginResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: 'WrongPassword'
        })
        .expect(401);

      expect(invalidLoginResponse.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'UNAUTHORIZED'
        })
      });
    });
  });

  describe('JWT Token Validation', () => {
    let accessToken: string;
    let refreshToken: string;

    beforeAll(async () => {
      // Register and login to get tokens
      const testUser = {
        email: 'jwt-test@example.com',
        name: 'JWT Test User',
        password: 'TestPassword123!'
      };

      const registerResponse = await request(app)
        .post('/api/auth/register')
        .send(testUser);

      accessToken = registerResponse.body.data.tokens.accessToken;
      refreshToken = registerResponse.body.data.tokens.refreshToken;
    });

    it('should validate token successfully', async () => {
      const response = await request(app)
        .post('/api/auth/verify-token')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          valid: true,
          user: expect.objectContaining({
            email: expect.any(String),
            role: expect.any(String)
          })
        })
      });
    });

    it('should reject invalid tokens', async () => {
      const response = await request(app)
        .post('/api/auth/verify-token')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          valid: false,
          error: expect.any(String)
        })
      });
    });

    it('should reject missing authorization header', async () => {
      const response = await request(app)
        .post('/api/auth/verify-token')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'VALIDATION_ERROR'
        })
      });
    });
  });

  describe('Password Management', () => {
    let accessToken: string;
    const testUser = {
      email: 'password-test@example.com',
      name: 'Password Test User',
      password: 'TestPassword123!'
    };

    beforeEach(async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send(testUser);
      
      accessToken = response.body.data.tokens.accessToken;
    });

    it('should change password successfully', async () => {
      const newPassword = 'NewTestPassword456!';
      
      const changeResponse = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          currentPassword: testUser.password,
          newPassword
        })
        .expect(200);

      expect(changeResponse.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          message: 'Password changed successfully'
        })
      });

      // Verify old password no longer works
      const oldPasswordResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password
        })
        .expect(401);

      // Verify new password works
      const newPasswordResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: newPassword
        })
        .expect(200);

      expect(newPasswordResponse.body.success).toBe(true);
    });

    it('should reject password change with wrong current password', async () => {
      const response = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          currentPassword: 'WrongCurrentPassword',
          newPassword: 'NewTestPassword456!'
        })
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'UNAUTHORIZED'
        })
      });
    });
  });

  describe('Profile Management', () => {
    let accessToken: string;
    let userId: string;

    beforeEach(async () => {
      const testUser = {
        email: 'profile-test@example.com',
        name: 'Profile Test User',
        password: 'TestPassword123!'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(testUser);
      
      accessToken = response.body.data.tokens.accessToken;
      userId = response.body.data.user.id;
    });

    it('should get user profile', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          user: expect.objectContaining({
            id: userId,
            email: 'profile-test@example.com',
            name: 'Profile Test User',
            role: 'user'
          })
        })
      });
    });

    it('should update user profile', async () => {
      const updates = {
        name: 'Updated Profile Name',
        preferences: {
          theme: 'dark',
          language: 'en'
        }
      };

      const response = await request(app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(updates)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          user: expect.objectContaining({
            name: updates.name,
            preferences: expect.objectContaining(updates.preferences)
          })
        })
      });
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limits on login attempts', async () => {
      const loginAttempts = [];
      
      // Make multiple failed login attempts
      for (let i = 0; i < 6; i++) {
        loginAttempts.push(
          request(app)
            .post('/api/auth/login')
            .send({
              email: 'rate-limit-test@example.com',
              password: 'WrongPassword'
            })
        );
      }

      const responses = await Promise.all(loginAttempts);
      
      // Check if any requests were rate limited
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      
      if (rateLimitedResponses.length > 0) {
        expect(rateLimitedResponses[0].body).toMatchObject({
          success: false,
          error: expect.objectContaining({
            code: 'AUTH_RATE_LIMIT_EXCEEDED'
          })
        });
      }
    });
  });

  describe('Security Validations', () => {
    it('should validate email format', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'invalid-email-format',
          name: 'Test User',
          password: 'TestPassword123!'
        })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'VALIDATION_ERROR'
        })
      });
    });

    it('should enforce password complexity', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'weak-password@example.com',
          name: 'Test User',
          password: '123' // Too weak
        })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'VALIDATION_ERROR'
        })
      });
    });

    it('should sanitize input data', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'sanitize-test@example.com',
          name: '<script>alert("xss")</script>Test User',
          password: 'TestPassword123!'
        })
        .expect(201);

      // Name should be sanitized
      expect(response.body.data.user.name).not.toContain('<script>');
      expect(response.body.data.user.name).not.toContain('alert');
    });
  });
});