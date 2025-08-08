import { Request, Response, NextFunction } from 'express';
import { MunicipalityService } from '@/services/MunicipalityService';
import { CreateMunicipalityRequest, UpdateMunicipalityRequest } from '@/models';
import { createSuccessResponse, createPaginatedResponse, measureTimeAsync } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { NotFoundError, ValidationError } from '@/utils/errors';

export class MunicipalityController {
  private municipalityService: MunicipalityService;

  constructor() {
    this.municipalityService = new MunicipalityService();
  }

  /**
   * GET /api/municipalities
   * List all municipalities with pagination and filtering
   */
  listMunicipalities = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const filters = {
        state: req.query.state as string,
        isActive: req.query.isActive ? req.query.isActive === 'true' : undefined,
        search: req.query.search as string
      };

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.listMunicipalities(page, limit, filters);
      });

      const response = createPaginatedResponse(
        result.municipalities,
        result.total,
        page,
        limit,
        req.headers['x-request-id'] as string
      );

      logger.info('Municipalities listed successfully', {
        page,
        limit,
        total: result.total,
        filters,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/municipalities
   * Create a new municipality
   */
  createMunicipality = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data: CreateMunicipalityRequest = req.body;

      const [municipality, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.createMunicipality(data);
      });

      const response = createSuccessResponse(
        municipality,
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality created successfully', {
        municipalityId: municipality.id,
        name: municipality.name,
        state: municipality.state,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.status(201).json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/municipalities/:id
   * Get municipality by ID
   */
  getMunicipality = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [municipality, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.getMunicipality(id);
      });

      const response = createSuccessResponse(
        municipality,
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality retrieved successfully', {
        municipalityId: id,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/municipalities/:id
   * Update municipality
   */
  updateMunicipality = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const data: UpdateMunicipalityRequest = req.body;

      const [municipality, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.updateMunicipality(id, data);
      });

      const response = createSuccessResponse(
        municipality,
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality updated successfully', {
        municipalityId: id,
        updates: Object.keys(data),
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
   * DELETE /api/municipalities/:id
   * Delete municipality
   */
  deleteMunicipality = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [, duration] = await measureTimeAsync(async () => {
        await this.municipalityService.deleteMunicipality(id);
      });

      const response = createSuccessResponse(
        { message: 'Municipality deleted successfully' },
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality deleted successfully', {
        municipalityId: id,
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
   * GET /api/municipalities/search
   * Search municipalities
   */
  searchMunicipalities = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const searchTerm = req.query.q as string;
      const limit = parseInt(req.query.limit as string) || 10;

      if (!searchTerm || searchTerm.trim().length === 0) {
        throw new ValidationError('Search term is required');
      }

      const [municipalities, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.searchMunicipalities(searchTerm, limit);
      });

      const response = createSuccessResponse(
        {
          municipalities,
          searchTerm,
          count: municipalities.length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality search completed', {
        searchTerm,
        resultCount: municipalities.length,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/municipalities/states/:state
   * Get municipalities by state
   */
  getMunicipalitiesByState = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { state } = req.params;

      const [municipalities, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.getMunicipalitiesByState(state);
      });

      const response = createSuccessResponse(
        {
          municipalities,
          state: state.toUpperCase(),
          count: municipalities.length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Municipalities by state retrieved', {
        state,
        count: municipalities.length,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/municipalities/:id/assistant
   * Create or update OpenAI Assistant for municipality
   */
  createOrUpdateAssistant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [assistantId, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.createOrUpdateAssistant(id);
      });

      const response = createSuccessResponse(
        {
          assistantId,
          message: 'Assistant created/updated successfully'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Assistant created/updated for municipality', {
        municipalityId: id,
        assistantId,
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
   * GET /api/municipalities/statistics
   * Get municipality statistics
   */
  getStatistics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [statistics, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.getStatistics();
      });

      const response = createSuccessResponse(
        statistics,
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality statistics retrieved', {
        total: statistics.total,
        active: statistics.active,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/municipalities/:id/documents
   * Upload document for municipality (handled by DocumentController but referenced here)
   */
  uploadDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      
      // Verify municipality exists
      await this.municipalityService.getMunicipality(id);

      // Forward to document upload endpoint
      req.params.municipalityId = id;
      
      const response = createSuccessResponse(
        { 
          message: 'Document upload endpoint ready',
          municipalityId: id,
          redirectTo: `/api/documents/upload`
        },
        req.headers['x-request-id'] as string
      );

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/municipalities/:id/health
   * Check municipality health (assistant status, document count, etc.)
   */
  getMunicipalityHealth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const municipality = await this.municipalityService.getMunicipality(id);
      
      // Basic health check
      const health = {
        municipalityId: id,
        name: municipality.name,
        isActive: municipality.isActive,
        hasAssistant: !!municipality.assistantId,
        assistantId: municipality.assistantId,
        containerName: municipality.documentContainerName,
        indexName: municipality.searchIndexName,
        ragConfig: {
          embeddingModel: municipality.ragConfig.embeddingModel,
          chatModel: municipality.ragConfig.chatModel,
          maxResults: municipality.ragConfig.maxResults,
          similarityThreshold: municipality.ragConfig.similarityThreshold
        },
        lastUpdated: municipality.updatedAt,
        status: municipality.isActive ? 'healthy' : 'inactive'
      };

      const response = createSuccessResponse(
        health,
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality health check completed', {
        municipalityId: id,
        status: health.status,
        hasAssistant: health.hasAssistant,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * PATCH /api/municipalities/:id/status
   * Update municipality status (activate/deactivate)
   */
  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { isActive } = req.body;

      if (typeof isActive !== 'boolean') {
        throw new ValidationError('isActive must be a boolean value');
      }

      const [municipality, duration] = await measureTimeAsync(async () => {
        return await this.municipalityService.updateMunicipality(id, { isActive });
      });

      const response = createSuccessResponse(
        {
          municipalityId: id,
          name: municipality.name,
          isActive: municipality.isActive,
          message: `Municipality ${municipality.isActive ? 'activated' : 'deactivated'} successfully`
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Municipality status updated', {
        municipalityId: id,
        isActive: municipality.isActive,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };
}

// Create and export controller instance
const municipalityController = new MunicipalityController();

export const {
  listMunicipalities,
  createMunicipality,
  getMunicipality,
  updateMunicipality,
  deleteMunicipality,
  searchMunicipalities,
  getMunicipalitiesByState,
  createOrUpdateAssistant,
  getStatistics,
  uploadDocument,
  getMunicipalityHealth,
  updateStatus
} = municipalityController;