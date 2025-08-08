import { MunicipalityService } from '../../../src/services/MunicipalityService';
import { CreateMunicipalityRequest, UpdateMunicipalityRequest } from '../../../src/models';

// Mock the dependencies
jest.mock('@azure/cosmos');
jest.mock('../../../src/services/OpenAIAssistantService');

describe('MunicipalityService', () => {
  let municipalityService: MunicipalityService;

  beforeEach(() => {
    municipalityService = new MunicipalityService();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createMunicipality', () => {
    it('should create a municipality successfully', async () => {
      const mockMunicipality = {
        id: 'municipality-123',
        name: 'Test City',
        state: 'CA',
        createdAt: new Date(),
        updatedAt: new Date(),
        isActive: true,
        documentContainerName: 'docs-test-city-ca',
        searchIndexName: 'idx-test-city-ca',
        ragConfig: {
          vectorDimensions: 1536,
          similarityThreshold: 0.7,
          maxResults: 10,
          chunkSize: 1000,
          chunkOverlap: 200,
          embeddingModel: 'text-embedding-3-small',
          chatModel: 'gpt-4-turbo-preview',
          temperature: 0.7,
          maxTokens: 4000
        }
      };

      // Mock Cosmos DB container methods
      const mockContainer = {
        items: {
          create: jest.fn().mockResolvedValue({ resource: mockMunicipality }),
          query: jest.fn().mockReturnValue({
            fetchAll: jest.fn().mockResolvedValue({ resources: [] })
          })
        }
      };

      // Mock the database and container
      (municipalityService as any).container = mockContainer;

      const request: CreateMunicipalityRequest = {
        name: 'Test City',
        state: 'CA',
        description: 'A test municipality'
      };

      const result = await municipalityService.createMunicipality(request);

      expect(result).toBeDefined();
      expect(result.name).toBe(request.name);
      expect(result.state).toBe(request.state);
      expect(result.isActive).toBe(true);
      expect(result.id).toBeValidUUID();
      expect(mockContainer.items.create).toHaveBeenCalledTimes(1);
    });

    it('should throw error for duplicate municipality name in same state', async () => {
      const mockContainer = {
        items: {
          query: jest.fn().mockReturnValue({
            fetchAll: jest.fn().mockResolvedValue({ 
              resources: [{ id: 'existing-id', name: 'Test City', state: 'CA' }] 
            })
          }),
          create: jest.fn()
        }
      };

      (municipalityService as any).container = mockContainer;

      const request: CreateMunicipalityRequest = {
        name: 'Test City',
        state: 'CA'
      };

      await expect(municipalityService.createMunicipality(request))
        .rejects
        .toThrow("Municipality 'Test City' already exists in CA");
    });
  });

  describe('getMunicipality', () => {
    it('should retrieve municipality by ID', async () => {
      const municipalityId = 'municipality-123';
      const mockMunicipality = {
        id: municipalityId,
        name: 'Test City',
        state: 'CA',
        isActive: true
      };

      const mockContainer = {
        item: jest.fn().mockReturnValue({
          read: jest.fn().mockResolvedValue({ resource: mockMunicipality })
        })
      };

      (municipalityService as any).container = mockContainer;

      const result = await municipalityService.getMunicipality(municipalityId);

      expect(result).toEqual(mockMunicipality);
      expect(mockContainer.item).toHaveBeenCalledWith(municipalityId, municipalityId);
    });

    it('should throw NotFoundError for non-existent municipality', async () => {
      const municipalityId = 'non-existent-id';

      const mockContainer = {
        item: jest.fn().mockReturnValue({
          read: jest.fn().mockResolvedValue({ resource: null })
        })
      };

      (municipalityService as any).container = mockContainer;

      await expect(municipalityService.getMunicipality(municipalityId))
        .rejects
        .toThrow('Municipality not found');
    });
  });

  describe('updateMunicipality', () => {
    it('should update municipality successfully', async () => {
      const municipalityId = 'municipality-123';
      const existingMunicipality = {
        id: municipalityId,
        name: 'Old Name',
        state: 'CA',
        createdAt: new Date('2023-01-01'),
        updatedAt: new Date('2023-01-01'),
        isActive: true,
        documentContainerName: 'docs-old-name-ca',
        searchIndexName: 'idx-old-name-ca',
        ragConfig: {
          vectorDimensions: 1536,
          similarityThreshold: 0.7
        }
      };

      const updatedMunicipality = {
        ...existingMunicipality,
        name: 'New Name',
        description: 'Updated description',
        updatedAt: expect.any(Date)
      };

      const mockContainer = {
        item: jest.fn().mockReturnValue({
          read: jest.fn().mockResolvedValue({ resource: existingMunicipality }),
          replace: jest.fn().mockResolvedValue({ resource: updatedMunicipality })
        }),
        items: {
          query: jest.fn().mockReturnValue({
            fetchAll: jest.fn().mockResolvedValue({ resources: [] })
          })
        }
      };

      (municipalityService as any).container = mockContainer;

      const updateRequest: UpdateMunicipalityRequest = {
        name: 'New Name',
        description: 'Updated description'
      };

      const result = await municipalityService.updateMunicipality(municipalityId, updateRequest);

      expect(result.name).toBe(updateRequest.name);
      expect(result.description).toBe(updateRequest.description);
      expect(result.updatedAt).toBeValidDate();
    });
  });

  describe('listMunicipalities', () => {
    it('should list municipalities with pagination', async () => {
      const mockMunicipalities = [
        { id: '1', name: 'City 1', state: 'CA', isActive: true },
        { id: '2', name: 'City 2', state: 'NY', isActive: true }
      ];

      const mockContainer = {
        items: {
          query: jest.fn().mockReturnValue({
            fetchNext: jest.fn().mockResolvedValue({ resources: mockMunicipalities })
          })
        }
      };

      (municipalityService as any).container = mockContainer;

      const result = await municipalityService.listMunicipalities(1, 20);

      expect(result.municipalities).toEqual(mockMunicipalities);
      expect(result.municipalities).toHaveLength(2);
    });

    it('should apply filters correctly', async () => {
      const mockContainer = {
        items: {
          query: jest.fn().mockReturnValue({
            fetchNext: jest.fn().mockResolvedValue({ resources: [] })
          })
        }
      };

      (municipalityService as any).container = mockContainer;

      await municipalityService.listMunicipalities(1, 20, {
        state: 'CA',
        isActive: true,
        search: 'test'
      });

      const query = mockContainer.items.query.mock.calls[0][0].query;
      
      expect(query).toContain('c.state = @state');
      expect(query).toContain('c.isActive = @isActive');
      expect(query).toContain('CONTAINS(LOWER(c.name), LOWER(@search))');
    });
  });

  describe('deleteMunicipality', () => {
    it('should delete municipality successfully', async () => {
      const municipalityId = 'municipality-123';
      const mockMunicipality = {
        id: municipalityId,
        name: 'Test City',
        assistantId: 'asst_123'
      };

      const mockContainer = {
        item: jest.fn().mockReturnValue({
          read: jest.fn().mockResolvedValue({ resource: mockMunicipality }),
          delete: jest.fn().mockResolvedValue({})
        })
      };

      (municipalityService as any).container = mockContainer;

      await municipalityService.deleteMunicipality(municipalityId);

      expect(mockContainer.item().delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('getStatistics', () => {
    it('should return municipality statistics', async () => {
      const mockStats = {
        total: 10,
        active: 8,
        inactive: 2,
        byState: { CA: 5, NY: 3, TX: 2 },
        withAssistants: 7
      };

      const mockContainer = {
        items: {
          query: jest.fn()
            .mockReturnValueOnce({ fetchAll: jest.fn().mockResolvedValue({ resources: [10] }) })
            .mockReturnValueOnce({ fetchAll: jest.fn().mockResolvedValue({ resources: [8] }) })
            .mockReturnValueOnce({ fetchAll: jest.fn().mockResolvedValue({ resources: [2] }) })
            .mockReturnValueOnce({ 
              fetchAll: jest.fn().mockResolvedValue({ 
                resources: [
                  { state: 'CA' }, { state: 'CA' }, { state: 'CA' }, 
                  { state: 'CA' }, { state: 'CA' }, { state: 'NY' },
                  { state: 'NY' }, { state: 'NY' }, { state: 'TX' }, 
                  { state: 'TX' }
                ] 
              })
            })
            .mockReturnValueOnce({ fetchAll: jest.fn().mockResolvedValue({ resources: [7] }) })
        }
      };

      (municipalityService as any).container = mockContainer;

      const result = await municipalityService.getStatistics();

      expect(result.total).toBe(10);
      expect(result.active).toBe(8);
      expect(result.inactive).toBe(2);
      expect(result.byState).toEqual({ CA: 5, NY: 3, TX: 2 });
      expect(result.withAssistants).toBe(7);
    });
  });
});