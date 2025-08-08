import request from 'supertest';
import express from 'express';
import { MunicipalityController } from '../../../src/controllers/MunicipalityController';
import { MunicipalityService } from '../../../src/services/MunicipalityService';

// Mock the service
jest.mock('../../../src/services/MunicipalityService');

describe('MunicipalityController', () => {
  let app: express.Application;
  let mockMunicipalityService: jest.Mocked<MunicipalityService>;
  const controller = new (MunicipalityController as any)();

  beforeEach(() => {
    app = express();
    app.use(express.json());
    
    // Mock user authentication
    app.use((req, res, next) => {
      req.user = {
        id: 'user-123',
        email: 'test@example.com',
        role: 'admin',
        permissions: ['municipalities.read', 'municipalities.write']
      } as any;
      req.headers['x-request-id'] = 'test-request-id';
      next();
    });

    // Set up routes
    app.get('/municipalities', controller.listMunicipalities);
    app.post('/municipalities', controller.createMunicipality);
    app.get('/municipalities/:id', controller.getMunicipality);
    app.put('/municipalities/:id', controller.updateMunicipality);
    app.delete('/municipalities/:id', controller.deleteMunicipality);

    mockMunicipalityService = new MunicipalityService() as jest.Mocked<MunicipalityService>;
    (controller as any).municipalityService = mockMunicipalityService;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /municipalities', () => {
    it('should return list of municipalities', async () => {
      const mockMunicipalities = [
        {
          id: 'municipality-1',
          name: 'Test City',
          state: 'CA',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      mockMunicipalityService.listMunicipalities.mockResolvedValue({
        municipalities: mockMunicipalities,
        total: 1
      });

      const response = await request(app)
        .get('/municipalities')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMunicipalities,
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false
        }
      });

      expect(mockMunicipalityService.listMunicipalities).toHaveBeenCalledWith(
        1, 20, {}
      );
    });

    it('should handle pagination parameters', async () => {
      mockMunicipalityService.listMunicipalities.mockResolvedValue({
        municipalities: [],
        total: 0
      });

      await request(app)
        .get('/municipalities?page=2&limit=10')
        .expect(200);

      expect(mockMunicipalityService.listMunicipalities).toHaveBeenCalledWith(
        2, 10, {}
      );
    });

    it('should handle filter parameters', async () => {
      mockMunicipalityService.listMunicipalities.mockResolvedValue({
        municipalities: [],
        total: 0
      });

      await request(app)
        .get('/municipalities?state=CA&isActive=true&search=test')
        .expect(200);

      expect(mockMunicipalityService.listMunicipalities).toHaveBeenCalledWith(
        1, 20, {
          state: 'CA',
          isActive: true,
          search: 'test'
        }
      );
    });
  });

  describe('POST /municipalities', () => {
    it('should create a new municipality', async () => {
      const newMunicipality = {
        id: 'municipality-123',
        name: 'New City',
        state: 'CA',
        description: 'A new test city',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockMunicipalityService.createMunicipality.mockResolvedValue(newMunicipality as any);

      const requestBody = {
        name: 'New City',
        state: 'CA',
        description: 'A new test city'
      };

      const response = await request(app)
        .post('/municipalities')
        .send(requestBody)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          id: newMunicipality.id,
          name: newMunicipality.name,
          state: newMunicipality.state
        })
      });

      expect(mockMunicipalityService.createMunicipality).toHaveBeenCalledWith(requestBody);
    });

    it('should handle validation errors', async () => {
      mockMunicipalityService.createMunicipality.mockRejectedValue(
        new Error('Validation failed')
      );

      const response = await request(app)
        .post('/municipalities')
        .send({
          name: 'Test City'
          // Missing required state field
        })
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /municipalities/:id', () => {
    it('should return municipality by ID', async () => {
      const municipality = {
        id: 'municipality-123',
        name: 'Test City',
        state: 'CA',
        isActive: true
      };

      mockMunicipalityService.getMunicipality.mockResolvedValue(municipality as any);

      const response = await request(app)
        .get('/municipalities/municipality-123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: municipality
      });

      expect(mockMunicipalityService.getMunicipality).toHaveBeenCalledWith('municipality-123');
    });

    it('should handle not found error', async () => {
      mockMunicipalityService.getMunicipality.mockRejectedValue(
        new Error('Municipality not found')
      );

      const response = await request(app)
        .get('/municipalities/non-existent-id')
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('PUT /municipalities/:id', () => {
    it('should update municipality', async () => {
      const updatedMunicipality = {
        id: 'municipality-123',
        name: 'Updated City',
        state: 'CA',
        description: 'Updated description',
        isActive: true,
        updatedAt: new Date()
      };

      mockMunicipalityService.updateMunicipality.mockResolvedValue(updatedMunicipality as any);

      const updateData = {
        name: 'Updated City',
        description: 'Updated description'
      };

      const response = await request(app)
        .put('/municipalities/municipality-123')
        .send(updateData)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          id: 'municipality-123',
          name: 'Updated City'
        })
      });

      expect(mockMunicipalityService.updateMunicipality).toHaveBeenCalledWith(
        'municipality-123',
        updateData
      );
    });
  });

  describe('DELETE /municipalities/:id', () => {
    it('should delete municipality', async () => {
      mockMunicipalityService.deleteMunicipality.mockResolvedValue();

      const response = await request(app)
        .delete('/municipalities/municipality-123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          message: 'Municipality deleted successfully'
        }
      });

      expect(mockMunicipalityService.deleteMunicipality).toHaveBeenCalledWith('municipality-123');
    });
  });

  describe('Error Handling', () => {
    it('should handle service errors gracefully', async () => {
      mockMunicipalityService.listMunicipalities.mockRejectedValue(
        new Error('Database connection failed')
      );

      const response = await request(app)
        .get('/municipalities')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBeDefined();
    });

    it('should include request metadata in responses', async () => {
      mockMunicipalityService.listMunicipalities.mockResolvedValue({
        municipalities: [],
        total: 0
      });

      const response = await request(app)
        .get('/municipalities')
        .expect(200);

      expect(response.body.metadata).toMatchObject({
        timestamp: expect.any(String),
        requestId: 'test-request-id',
        version: expect.any(String)
      });
    });
  });
});