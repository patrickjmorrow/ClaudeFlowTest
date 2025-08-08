import { CosmosClient, Container, SqlQuerySpec } from '@azure/cosmos';
import { OpenAIApi } from 'openai';
import {
  Municipality,
  MunicipalityFilters,
  MunicipalityStatus,
  ApiResponse,
  PaginatedResponse,
  BulkOperation,
  BulkResult,
  AssistantConfig,
  GeographicInfo,
  SystemStatus
} from '../types';
import { Logger } from '../utils/Logger';
import { ValidationService } from '../utils/ValidationService';
import { AuditLogger } from '../utils/AuditLogger';

export class MunicipalityManagerService {
  private container: Container;
  private logger: Logger;
  private validationService: ValidationService;
  private auditLogger: AuditLogger;
  private openai: OpenAIApi;

  constructor(
    cosmosClient: CosmosClient,
    openai: OpenAIApi,
    databaseId: string,
    containerId: string = 'municipalities'
  ) {
    this.container = cosmosClient.database(databaseId).container(containerId);
    this.logger = new Logger('MunicipalityManagerService');
    this.validationService = new ValidationService();
    this.auditLogger = new AuditLogger(cosmosClient, databaseId);
    this.openai = openai;
  }

  /**
   * Create a new municipality with comprehensive validation and assistant setup
   */
  async createMunicipality(
    municipalityData: Omit<Municipality, 'id' | 'createdAt' | 'updatedAt'>,
    userId: string
  ): Promise<ApiResponse<Municipality>> {
    try {
      this.logger.info('Creating new municipality', { name: municipalityData.name, userId });

      // Validate input data
      const validation = await this.validationService.validateMunicipality(municipalityData);
      if (!validation.isValid) {
        return {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid municipality data',
            details: validation.errors
          }
        };
      }

      // Check for duplicate municipalities
      const existingMunicipality = await this.findByNameAndState(
        municipalityData.name,
        municipalityData.state
      );

      if (existingMunicipality) {
        return {
          success: false,
          error: {
            code: 'DUPLICATE_MUNICIPALITY',
            message: `Municipality ${municipalityData.name}, ${municipalityData.state} already exists`
          }
        };
      }

      // Generate unique ID
      const municipalityId = this.generateMunicipalityId(
        municipalityData.name,
        municipalityData.state
      );

      // Enrich geographic information
      const enrichedGeography = await this.enrichGeographicInfo(municipalityData.geography);

      // Create municipality record
      const municipality: Municipality = {
        ...municipalityData,
        id: municipalityId,
        geography: enrichedGeography,
        status: MunicipalityStatus.SETUP_PENDING,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Save to database
      const { resource } = await this.container.items.create(municipality);

      // Create OpenAI Assistant
      if (municipalityData.assistantConfig.isActive) {
        try {
          const assistant = await this.createAssistant(municipality);
          municipality.assistantConfig.assistantId = assistant.id;
          municipality.status = MunicipalityStatus.ACTIVE;
          
          // Update the record with assistant ID
          await this.container.item(municipalityId, municipalityId).replace(municipality);
        } catch (assistantError) {
          this.logger.error('Failed to create assistant', { 
            municipalityId, 
            error: assistantError 
          });
          // Municipality is created but assistant setup failed
          municipality.status = MunicipalityStatus.SETUP_PENDING;
        }
      }

      // Log audit event
      await this.auditLogger.logEvent({
        action: 'CREATE_MUNICIPALITY',
        userId,
        resourceId: municipalityId,
        details: { municipalityName: municipality.name, state: municipality.state }
      });

      this.logger.info('Municipality created successfully', { 
        municipalityId, 
        name: municipality.name 
      });

      return {
        success: true,
        data: resource as Municipality
      };

    } catch (error) {
      this.logger.error('Failed to create municipality', error);
      return {
        success: false,
        error: {
          code: 'CREATE_MUNICIPALITY_ERROR',
          message: 'Failed to create municipality',
          details: error
        }
      };
    }
  }

  /**
   * Update an existing municipality
   */
  async updateMunicipality(
    id: string,
    updateData: Partial<Municipality>,
    userId: string
  ): Promise<ApiResponse<Municipality>> {
    try {
      this.logger.info('Updating municipality', { id, userId });

      // Get existing municipality
      const existing = await this.getMunicipalityById(id);
      if (!existing.success || !existing.data) {
        return {
          success: false,
          error: {
            code: 'MUNICIPALITY_NOT_FOUND',
            message: `Municipality with ID ${id} not found`
          }
        };
      }

      // Validate update data
      const validation = await this.validationService.validateMunicipalityUpdate(updateData);
      if (!validation.isValid) {
        return {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid update data',
            details: validation.errors
          }
        };
      }

      // Merge updates
      const updatedMunicipality: Municipality = {
        ...existing.data,
        ...updateData,
        updatedAt: new Date()
      };

      // Handle assistant configuration changes
      if (updateData.assistantConfig) {
        await this.handleAssistantConfigUpdate(
          existing.data,
          updatedMunicipality,
          updateData.assistantConfig
        );
      }

      // Update in database
      const { resource } = await this.container.item(id, id).replace(updatedMunicipality);

      // Log audit event
      await this.auditLogger.logEvent({
        action: 'UPDATE_MUNICIPALITY',
        userId,
        resourceId: id,
        details: { changes: updateData }
      });

      this.logger.info('Municipality updated successfully', { id });

      return {
        success: true,
        data: resource as Municipality
      };

    } catch (error) {
      this.logger.error('Failed to update municipality', error);
      return {
        success: false,
        error: {
          code: 'UPDATE_MUNICIPALITY_ERROR',
          message: 'Failed to update municipality',
          details: error
        }
      };
    }
  }

  /**
   * Get municipality by ID
   */
  async getMunicipalityById(id: string): Promise<ApiResponse<Municipality>> {
    try {
      const { resource } = await this.container.item(id, id).read<Municipality>();
      
      if (!resource) {
        return {
          success: false,
          error: {
            code: 'MUNICIPALITY_NOT_FOUND',
            message: `Municipality with ID ${id} not found`
          }
        };
      }

      return {
        success: true,
        data: resource
      };
    } catch (error) {
      if (error.code === 404) {
        return {
          success: false,
          error: {
            code: 'MUNICIPALITY_NOT_FOUND',
            message: `Municipality with ID ${id} not found`
          }
        };
      }

      this.logger.error('Failed to get municipality', error);
      return {
        success: false,
        error: {
          code: 'GET_MUNICIPALITY_ERROR',
          message: 'Failed to retrieve municipality',
          details: error
        }
      };
    }
  }

  /**
   * Search municipalities with filters and pagination
   */
  async searchMunicipalities(
    filters: MunicipalityFilters = {},
    page: number = 1,
    pageSize: number = 20
  ): Promise<ApiResponse<PaginatedResponse<Municipality>>> {
    try {
      this.logger.info('Searching municipalities', { filters, page, pageSize });

      const querySpec = this.buildSearchQuery(filters, page, pageSize);
      const { resources } = await this.container.items.query<Municipality>(querySpec).fetchAll();

      // Get total count for pagination
      const countQuerySpec = this.buildCountQuery(filters);
      const { resources: countResult } = await this.container.items.query(countQuerySpec).fetchAll();
      const total = countResult[0]?.count || 0;

      const totalPages = Math.ceil(total / pageSize);

      return {
        success: true,
        data: {
          items: resources,
          pagination: {
            page,
            pageSize,
            total,
            totalPages,
            hasNext: page < totalPages,
            hasPrev: page > 1
          }
        }
      };

    } catch (error) {
      this.logger.error('Failed to search municipalities', error);
      return {
        success: false,
        error: {
          code: 'SEARCH_MUNICIPALITIES_ERROR',
          message: 'Failed to search municipalities',
          details: error
        }
      };
    }
  }

  /**
   * Delete municipality (soft delete by changing status)
   */
  async deleteMunicipality(id: string, userId: string): Promise<ApiResponse<void>> {
    try {
      this.logger.info('Deleting municipality', { id, userId });

      const existing = await this.getMunicipalityById(id);
      if (!existing.success || !existing.data) {
        return {
          success: false,
          error: {
            code: 'MUNICIPALITY_NOT_FOUND',
            message: `Municipality with ID ${id} not found`
          }
        };
      }

      // Soft delete by updating status
      const updatedMunicipality: Municipality = {
        ...existing.data,
        status: MunicipalityStatus.ARCHIVED,
        updatedAt: new Date()
      };

      await this.container.item(id, id).replace(updatedMunicipality);

      // Deactivate assistant if exists
      if (existing.data.assistantConfig.assistantId) {
        try {
          await this.openai.assistants.del(existing.data.assistantConfig.assistantId);
        } catch (assistantError) {
          this.logger.warn('Failed to delete assistant', { 
            assistantId: existing.data.assistantConfig.assistantId,
            error: assistantError 
          });
        }
      }

      // Log audit event
      await this.auditLogger.logEvent({
        action: 'DELETE_MUNICIPALITY',
        userId,
        resourceId: id,
        details: { municipalityName: existing.data.name }
      });

      this.logger.info('Municipality deleted successfully', { id });

      return { success: true };

    } catch (error) {
      this.logger.error('Failed to delete municipality', error);
      return {
        success: false,
        error: {
          code: 'DELETE_MUNICIPALITY_ERROR',
          message: 'Failed to delete municipality',
          details: error
        }
      };
    }
  }

  /**
   * Bulk operations for municipalities
   */
  async bulkOperations<T>(
    operation: BulkOperation<T>,
    userId: string
  ): Promise<ApiResponse<BulkResult<T>>> {
    try {
      this.logger.info('Executing bulk operation', { 
        action: operation.action, 
        itemCount: operation.items.length, 
        userId 
      });

      const results: BulkResult<T> = {
        successful: [],
        failed: [],
        summary: {
          total: operation.items.length,
          successful: 0,
          failed: 0
        }
      };

      // Process items in batches to avoid overwhelming the system
      const batchSize = 10;
      for (let i = 0; i < operation.items.length; i += batchSize) {
        const batch = operation.items.slice(i, i + batchSize);
        
        await Promise.allSettled(
          batch.map(async (item) => {
            try {
              let result;
              switch (operation.action) {
                case 'create':
                  result = await this.createMunicipality(item as any, userId);
                  break;
                case 'update':
                  const id = (item as any).id;
                  result = await this.updateMunicipality(id, item as any, userId);
                  break;
                case 'delete':
                  result = await this.deleteMunicipality((item as any).id, userId);
                  break;
                default:
                  throw new Error(`Unsupported bulk operation: ${operation.action}`);
              }

              if (result.success) {
                results.successful.push(item);
                results.summary.successful++;
              } else {
                results.failed.push({
                  item,
                  error: result.error?.message || 'Unknown error'
                });
                results.summary.failed++;
              }
            } catch (error) {
              results.failed.push({
                item,
                error: error instanceof Error ? error.message : 'Unknown error'
              });
              results.summary.failed++;
            }
          })
        );
      }

      // Log audit event for bulk operation
      await this.auditLogger.logEvent({
        action: `BULK_${operation.action.toUpperCase()}`,
        userId,
        details: {
          totalItems: results.summary.total,
          successful: results.summary.successful,
          failed: results.summary.failed
        }
      });

      return {
        success: true,
        data: results
      };

    } catch (error) {
      this.logger.error('Failed to execute bulk operation', error);
      return {
        success: false,
        error: {
          code: 'BULK_OPERATION_ERROR',
          message: 'Failed to execute bulk operation',
          details: error
        }
      };
    }
  }

  /**
   * Get system status and statistics
   */
  async getSystemStatus(): Promise<ApiResponse<SystemStatus>> {
    try {
      // Query all municipalities for status counts
      const municipalityStatsQuery: SqlQuerySpec = {
        query: `
          SELECT 
            COUNT(1) as total,
            SUM(CASE WHEN c.status = @activeStatus THEN 1 ELSE 0 END) as active,
            SUM(CASE WHEN c.status = @pendingStatus THEN 1 ELSE 0 END) as pendingSetup
          FROM c
        `,
        parameters: [
          { name: '@activeStatus', value: MunicipalityStatus.ACTIVE },
          { name: '@pendingStatus', value: MunicipalityStatus.SETUP_PENDING }
        ]
      };

      const { resources: municipalityStats } = await this.container.items
        .query(municipalityStatsQuery)
        .fetchAll();

      // Query assistant statistics
      const assistantStatsQuery: SqlQuerySpec = {
        query: `
          SELECT 
            COUNT(1) as total,
            SUM(CASE WHEN c.assistantConfig.isActive = true THEN 1 ELSE 0 END) as active,
            SUM(CASE WHEN c.assistantConfig.assistantId = null OR c.assistantConfig.assistantId = '' THEN 1 ELSE 0 END) as errors
          FROM c
        `
      };

      const { resources: assistantStats } = await this.container.items
        .query(assistantStatsQuery)
        .fetchAll();

      const systemStatus: SystemStatus = {
        municipalities: {
          total: municipalityStats[0]?.total || 0,
          active: municipalityStats[0]?.active || 0,
          pendingSetup: municipalityStats[0]?.pendingSetup || 0
        },
        documents: {
          total: 0, // Will be populated by DocumentManagerService
          indexed: 0,
          pendingReview: 0,
          processingErrors: 0
        },
        requests: {
          total: 0, // Will be populated by RequestManagerService
          pending: 0,
          approved: 0,
          rejected: 0
        },
        assistants: {
          total: assistantStats[0]?.total || 0,
          active: assistantStats[0]?.active || 0,
          errors: assistantStats[0]?.errors || 0
        },
        storage: {
          totalSizeBytes: 0,
          documentsCount: 0,
          averageSizeMB: 0
        },
        performance: {
          avgQueryResponseTime: 0,
          systemUptime: process.uptime(),
          errorRate: 0
        },
        lastUpdated: new Date()
      };

      return {
        success: true,
        data: systemStatus
      };

    } catch (error) {
      this.logger.error('Failed to get system status', error);
      return {
        success: false,
        error: {
          code: 'SYSTEM_STATUS_ERROR',
          message: 'Failed to retrieve system status',
          details: error
        }
      };
    }
  }

  // Private helper methods

  private generateMunicipalityId(name: string, state: string): string {
    return `${state.toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  }

  private async findByNameAndState(name: string, state: string): Promise<Municipality | null> {
    const query: SqlQuerySpec = {
      query: 'SELECT * FROM c WHERE c.name = @name AND c.state = @state',
      parameters: [
        { name: '@name', value: name },
        { name: '@state', value: state }
      ]
    };

    const { resources } = await this.container.items.query<Municipality>(query).fetchAll();
    return resources.length > 0 ? resources[0] : null;
  }

  private async enrichGeographicInfo(geography: GeographicInfo): Promise<GeographicInfo> {
    // This would integrate with external geocoding services
    // For now, return the provided geography as-is
    return {
      ...geography,
      timezone: geography.timezone || 'America/New_York' // Default timezone
    };
  }

  private async createAssistant(municipality: Municipality) {
    const assistant = await this.openai.assistants.create({
      name: `${municipality.name} UDO Assistant`,
      instructions: `You are a helpful assistant for the municipality of ${municipality.name}, ${municipality.state}. 
        You help citizens and staff with questions about zoning, building codes, permit processes, and other municipal regulations. 
        Always provide accurate, helpful information based on the official documents and regulations for this municipality.`,
      tools: [{ type: 'file_search' }],
      model: municipality.assistantConfig.configuration.model || 'gpt-4-turbo'
    });

    return assistant;
  }

  private async handleAssistantConfigUpdate(
    existing: Municipality,
    updated: Municipality,
    newConfig: Partial<AssistantConfig>
  ): Promise<void> {
    if (newConfig.isActive !== undefined) {
      if (newConfig.isActive && !existing.assistantConfig.assistantId) {
        // Create new assistant
        const assistant = await this.createAssistant(updated);
        updated.assistantConfig.assistantId = assistant.id;
      } else if (!newConfig.isActive && existing.assistantConfig.assistantId) {
        // Deactivate existing assistant
        try {
          await this.openai.assistants.del(existing.assistantConfig.assistantId);
          updated.assistantConfig.assistantId = undefined;
        } catch (error) {
          this.logger.warn('Failed to delete assistant', { 
            assistantId: existing.assistantConfig.assistantId,
            error 
          });
        }
      }
    }

    // Update assistant configuration if it exists
    if (updated.assistantConfig.assistantId && newConfig.configuration) {
      try {
        await this.openai.assistants.update(updated.assistantConfig.assistantId, {
          instructions: newConfig.configuration.instructions,
          model: newConfig.configuration.model
        });
      } catch (error) {
        this.logger.warn('Failed to update assistant configuration', { 
          assistantId: updated.assistantConfig.assistantId,
          error 
        });
      }
    }
  }

  private buildSearchQuery(
    filters: MunicipalityFilters,
    page: number,
    pageSize: number
  ): SqlQuerySpec {
    const conditions: string[] = [];
    const parameters: any[] = [];

    if (filters.state) {
      conditions.push('c.state = @state');
      parameters.push({ name: '@state', value: filters.state });
    }

    if (filters.status) {
      conditions.push('c.status = @status');
      parameters.push({ name: '@status', value: filters.status });
    }

    if (filters.hasAssistant !== undefined) {
      if (filters.hasAssistant) {
        conditions.push('c.assistantConfig.isActive = true AND c.assistantConfig.assistantId != null');
      } else {
        conditions.push('c.assistantConfig.isActive = false OR c.assistantConfig.assistantId = null');
      }
    }

    if (filters.populationMin) {
      conditions.push('c.population >= @populationMin');
      parameters.push({ name: '@populationMin', value: filters.populationMin });
    }

    if (filters.populationMax) {
      conditions.push('c.population <= @populationMax');
      parameters.push({ name: '@populationMax', value: filters.populationMax });
    }

    if (filters.search) {
      conditions.push('(CONTAINS(c.name, @search) OR CONTAINS(c.state, @search))');
      parameters.push({ name: '@search', value: filters.search });
    }

    if (filters.tags && filters.tags.length > 0) {
      conditions.push('ARRAY_CONTAINS(c.metadata.tags, @tag)');
      parameters.push({ name: '@tag', value: filters.tags[0] }); // Simplified for single tag
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = this.buildOrderByClause(filters.sortBy, filters.sortOrder);
    const offset = (page - 1) * pageSize;

    return {
      query: `
        SELECT * FROM c 
        ${whereClause} 
        ${orderBy} 
        OFFSET ${offset} LIMIT ${pageSize}
      `,
      parameters
    };
  }

  private buildCountQuery(filters: MunicipalityFilters): SqlQuerySpec {
    const conditions: string[] = [];
    const parameters: any[] = [];

    // Same filter logic as buildSearchQuery but for count
    if (filters.state) {
      conditions.push('c.state = @state');
      parameters.push({ name: '@state', value: filters.state });
    }

    if (filters.status) {
      conditions.push('c.status = @status');
      parameters.push({ name: '@status', value: filters.status });
    }

    if (filters.search) {
      conditions.push('(CONTAINS(c.name, @search) OR CONTAINS(c.state, @search))');
      parameters.push({ name: '@search', value: filters.search });
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    return {
      query: `SELECT VALUE COUNT(1) as count FROM c ${whereClause}`,
      parameters
    };
  }

  private buildOrderByClause(sortBy?: string, sortOrder?: string): string {
    if (!sortBy) return 'ORDER BY c.name ASC';
    
    const order = sortOrder === 'desc' ? 'DESC' : 'ASC';
    
    switch (sortBy) {
      case 'name':
        return `ORDER BY c.name ${order}`;
      case 'population':
        return `ORDER BY c.population ${order}`;
      case 'createdAt':
        return `ORDER BY c.createdAt ${order}`;
      case 'updatedAt':
        return `ORDER BY c.updatedAt ${order}`;
      default:
        return 'ORDER BY c.name ASC';
    }
  }
}