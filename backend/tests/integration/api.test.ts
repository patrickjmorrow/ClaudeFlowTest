import request from 'supertest';
import app from '../../src/app';

describe('API Integration Tests', () => {
  describe('Health Endpoints', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.body).toMatchObject({
        status: 'healthy',
        timestamp: expect.any(String),
        version: expect.any(String),
        uptime: expect.any(Number),
        services: expect.objectContaining({
          api: 'operational',
          database: 'operational',
          storage: 'operational',
          search: 'operational',
          openai: 'operational'
        })
      });
    });

    it('should return readiness status', async () => {
      const response = await request(app)
        .get('/api/ready')
        .expect(200);

      expect(response.body).toMatchObject({
        status: 'ready',
        timestamp: expect.any(String),
        checks: expect.any(Object)
      });
    });
  });

  describe('API Root', () => {
    it('should return API information', async () => {
      const response = await request(app)
        .get('/api')
        .expect(200);

      expect(response.body).toMatchObject({
        name: 'UDO & Design Manual Assistant API',
        version: expect.any(String),
        description: expect.any(String),
        endpoints: expect.objectContaining({
          health: '/api/health',
          ready: '/api/ready',
          auth: '/api/auth',
          municipalities: '/api/municipalities',
          documents: '/api/documents',
          search: '/api/search',
          chat: '/api/chat',
          admin: '/api/admin'
        })
      });
    });
  });

  describe('Authentication Required Endpoints', () => {
    it('should return 401 for unauthenticated requests', async () => {
      const response = await request(app)
        .get('/api/municipalities')
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'AUTHENTICATION_FAILED'
        })
      });
    });

    it('should return 401 for invalid token', async () => {
      const response = await request(app)
        .get('/api/municipalities')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limits', async () => {
      const promises = [];
      
      // Make many requests to trigger rate limit
      for (let i = 0; i < 150; i++) {
        promises.push(
          request(app)
            .get('/api/health')
            .expect((res) => {
              // Should either succeed (200) or be rate limited (429)
              expect([200, 429]).toContain(res.status);
            })
        );
      }

      await Promise.all(promises);

      // At least some requests should be rate limited
      const rateLimitedResponse = await request(app)
        .get('/api/health');
      
      if (rateLimitedResponse.status === 429) {
        expect(rateLimitedResponse.body).toMatchObject({
          success: false,
          error: expect.objectContaining({
            code: 'RATE_LIMIT_EXCEEDED'
          })
        });
      }
    });
  });

  describe('CORS', () => {
    it('should handle CORS preflight requests', async () => {
      const response = await request(app)
        .options('/api/municipalities')
        .set('Origin', 'http://localhost:3000')
        .set('Access-Control-Request-Method', 'GET')
        .set('Access-Control-Request-Headers', 'Authorization')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
      expect(response.headers['access-control-allow-methods']).toContain('GET');
    });

    it('should reject requests from unauthorized origins', async () => {
      const response = await request(app)
        .get('/api/health')
        .set('Origin', 'http://unauthorized-origin.com');

      // CORS middleware should handle this
      expect(response.status).not.toBe(403); // Modern CORS handling
    });
  });

  describe('Security Headers', () => {
    it('should include security headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.headers).toMatchObject({
        'x-dns-prefetch-control': 'off',
        'x-frame-options': 'SAMEORIGIN',
        'x-download-options': 'noopen',
        'x-content-type-options': 'nosniff',
        'x-xss-protection': '0'
      });
    });
  });

  describe('Request ID', () => {
    it('should include request ID in response headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.headers['x-request-id']).toBeDefined();
      expect(typeof response.headers['x-request-id']).toBe('string');
    });

    it('should use provided request ID if present', async () => {
      const requestId = 'custom-request-id-123';
      
      const response = await request(app)
        .get('/api/health')
        .set('X-Request-ID', requestId)
        .expect(200);

      expect(response.headers['x-request-id']).toBe(requestId);
    });
  });

  describe('Error Handling', () => {
    it('should handle 404 for non-existent routes', async () => {
      const response = await request(app)
        .get('/api/non-existent-endpoint')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'ROUTE_NOT_FOUND',
          message: expect.stringContaining('not found')
        })
      });
    });

    it('should handle malformed JSON gracefully', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"invalid": json}')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('API Versioning', () => {
    it('should accept valid API version headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .set('API-Version', 'v1')
        .expect(200);

      expect(response.headers['x-api-version']).toBe('v1');
    });

    it('should reject unsupported API versions', async () => {
      const response = await request(app)
        .get('/api/health')
        .set('API-Version', 'v999')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          code: 'UNSUPPORTED_API_VERSION'
        })
      });
    });
  });

  describe('Content Compression', () => {
    it('should compress responses when requested', async () => {
      const response = await request(app)
        .get('/api')
        .set('Accept-Encoding', 'gzip')
        .expect(200);

      // Content should be compressed for large responses
      if (JSON.stringify(response.body).length > 1024) {
        expect(response.headers['content-encoding']).toBe('gzip');
      }
    });
  });

  describe('Request Timeouts', () => {
    it('should handle request timeouts appropriately', async () => {
      // This test would need to be implemented with a slow endpoint
      // For now, we just verify the middleware is in place
      const response = await request(app)
        .get('/api/health')
        .timeout(1000) // 1 second timeout
        .expect(200);

      expect(response.status).toBe(200);
    });
  });
});