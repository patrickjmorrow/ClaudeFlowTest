import { CosmosClient, Container, ItemResponse, SqlQuerySpec } from '@azure/cosmos';
import { config, defaultRAGConfig } from '@/config';
import { Municipality, CreateMunicipalityRequest, UpdateMunicipalityRequest } from '@/models';
import { generateId, slugify, createCacheKey } from '@/utils/helpers';
import { NotFoundError, ConflictError, ValidationError } from '@/utils/errors';
import { logger } from '@/utils/logger';
import { OpenAIAssistantService } from './OpenAIAssistantService';

export class MunicipalityService {
  private cosmosClient: CosmosClient;
  private container: Container;
  private assistantService: OpenAIAssistantService;
  private cache = new Map<string, Municipality>();

  constructor() {
    this.cosmosClient = new CosmosClient({
      endpoint: config.azure.cosmosDb.endpoint,
      key: process.env.AZURE_COSMOS_KEY!
    });
    
    this.container = this.cosmosClient
      .database(config.azure.cosmosDb.databaseName)
      .container('municipalities');
      
    this.assistantService = new OpenAIAssistantService();
  }

  /**
   * Create a new municipality
   */
  async createMunicipality(data: CreateMunicipalityRequest): Promise<Municipality> {
    try {
      // Check if municipality with same name and state already exists
      await this.checkNameConflict(data.name, data.state);

      const now = new Date();
      const municipality: Municipality = {
        id: generateId(),
        name: data.name.trim(),
        description: data.description?.trim(),
        state: data.state.toUpperCase(),
        county: data.county?.trim(),
        population: data.population,
        website: data.website,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone,
        createdAt: now,
        updatedAt: now,
        isActive: true,
        // Generate container and index names
        documentContainerName: `docs-${slugify(data.name)}-${data.state.toLowerCase()}`,
        searchIndexName: `idx-${slugify(data.name)}-${data.state.toLowerCase()}`,
        // Use provided RAG config or defaults
        ragConfig: { ...defaultRAGConfig, ...data.ragConfig },
        metadata: data.metadata || {}
      };

      // Create OpenAI Assistant for this municipality
      try {
        const assistantConfig = {
          name: `${municipality.name} Planning Assistant`,
          description: `AI assistant for ${municipality.name}, ${municipality.state} planning documents and regulations`,
          instructions: municipality.ragConfig.systemPrompt || defaultRAGConfig.systemPrompt!,
          model: municipality.ragConfig.chatModel,
          tools: [
            { type: 'retrieval' as const },
            { type: 'code_interpreter' as const }
          ],
          metadata: {
            municipalityId: municipality.id,
            municipalityName: municipality.name,
            state: municipality.state
          }
        };

        const assistant = await this.assistantService.createAssistant(assistantConfig);
        municipality.assistantId = assistant.id;
        municipality.assistantName = assistant.name;
      } catch (error) {
        logger.error('Failed to create OpenAI assistant during municipality creation', error, { municipalityId: municipality.id });
        // Continue without assistant - can be created later
      }

      // Save to Cosmos DB
      const { resource } = await this.container.items.create(municipality);
      
      // Update cache
      this.cache.set(municipality.id, resource!);
      
      logger.info('Municipality created successfully', { municipalityId: municipality.id, name: municipality.name });
      return resource!;
      
    } catch (error) {
      logger.error('Failed to create municipality', error, { name: data.name, state: data.state });
      throw error;
    }
  }

  /**
   * Get municipality by ID
   */
  async getMunicipality(id: string): Promise<Municipality> {
    try {
      // Check cache first
      const cached = this.cache.get(id);
      if (cached) {
        return cached;
      }

      const { resource } = await this.container.item(id, id).read<Municipality>();
      
      if (!resource) {
        throw new NotFoundError('Municipality');
      }

      // Update cache
      this.cache.set(id, resource);
      
      return resource;
      
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw error;
      }
      logger.error('Failed to get municipality', error, { municipalityId: id });
      throw error;
    }
  }

  /**
   * Update municipality
   */
  async updateMunicipality(id: string, data: UpdateMunicipalityRequest): Promise<Municipality> {
    try {
      const existing = await this.getMunicipality(id);
      
      // Check for name conflicts if name or state is being updated
      if ((data.name && data.name !== existing.name) || (data.state && data.state !== existing.state)) {
        await this.checkNameConflict(
          data.name || existing.name,
          data.state || existing.state,
          id
        );
      }

      const updated: Municipality = {
        ...existing,
        ...data,
        updatedAt: new Date(),
        // Preserve system fields
        id: existing.id,
        createdAt: existing.createdAt,
        documentContainerName: existing.documentContainerName,
        searchIndexName: existing.searchIndexName
      };

      // If RAG config is being updated, merge with existing
      if (data.ragConfig) {
        updated.ragConfig = { ...existing.ragConfig, ...data.ragConfig };
      }

      // Update OpenAI Assistant if needed
      if (updated.assistantId && (data.ragConfig?.systemPrompt || data.name)) {
        try {
          await this.assistantService.updateAssistant(updated.assistantId, {
            name: updated.assistantName || `${updated.name} Planning Assistant`,
            instructions: updated.ragConfig.systemPrompt,
            metadata: {
              municipalityId: updated.id,
              municipalityName: updated.name,
              state: updated.state
            }
          });
        } catch (error) {
          logger.error('Failed to update OpenAI assistant during municipality update', error, { municipalityId: id });
          // Continue - assistant update is not critical
        }
      }

      const { resource } = await this.container.item(id, id).replace(updated);
      
      // Update cache
      this.cache.set(id, resource!);
      
      logger.info('Municipality updated successfully', { municipalityId: id });
      return resource!;
      
    } catch (error) {
      logger.error('Failed to update municipality', error, { municipalityId: id });
      throw error;
    }
  }

  /**
   * Delete municipality
   */
  async deleteMunicipality(id: string): Promise<void> {
    try {
      const existing = await this.getMunicipality(id);

      // Delete OpenAI Assistant if exists
      if (existing.assistantId) {
        try {
          await this.assistantService.deleteAssistant(existing.assistantId);
        } catch (error) {
          logger.error('Failed to delete OpenAI assistant during municipality deletion', error, { municipalityId: id });
          // Continue with deletion
        }
      }

      await this.container.item(id, id).delete();
      
      // Remove from cache
      this.cache.delete(id);
      
      logger.info('Municipality deleted successfully', { municipalityId: id, name: existing.name });
      
    } catch (error) {
      logger.error('Failed to delete municipality', error, { municipalityId: id });
      throw error;
    }
  }

  /**
   * List municipalities with pagination
   */
  async listMunicipalities(
    page: number = 1,
    limit: number = 20,
    filters?: {
      state?: string;
      isActive?: boolean;
      search?: string;
    }
  ): Promise<{ municipalities: Municipality[]; total: number }> {
    try {
      let query = 'SELECT * FROM c';
      const parameters: { name: string; value: any }[] = [];
      const conditions: string[] = [];

      // Apply filters
      if (filters?.state) {
        conditions.push('c.state = @state');
        parameters.push({ name: '@state', value: filters.state.toUpperCase() });
      }

      if (filters?.isActive !== undefined) {
        conditions.push('c.isActive = @isActive');
        parameters.push({ name: '@isActive', value: filters.isActive });
      }

      if (filters?.search) {
        conditions.push('(CONTAINS(LOWER(c.name), LOWER(@search)) OR CONTAINS(LOWER(c.description), LOWER(@search)))');
        parameters.push({ name: '@search', value: filters.search });
      }

      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }

      query += ' ORDER BY c.name ASC';

      const querySpec: SqlQuerySpec = {
        query,
        parameters
      };

      // Get total count
      const countQuery = query.replace('SELECT *', 'SELECT VALUE COUNT(1)');
      const countSpec: SqlQuerySpec = {
        query: countQuery,
        parameters
      };

      const [itemsResult, countResult] = await Promise.all([
        this.container.items.query(querySpec, { maxItemCount: limit }).fetchNext(),
        this.container.items.query(countSpec).fetchNext()
      ]);

      const total = countResult.resources[0] || 0;
      const municipalities = itemsResult.resources as Municipality[];

      // Update cache for fetched items
      municipalities.forEach(municipality => {
        this.cache.set(municipality.id, municipality);
      });

      return { municipalities, total };
      
    } catch (error) {
      logger.error('Failed to list municipalities', error, { page, limit, filters });
      throw error;
    }
  }

  /**
   * Get municipalities by state
   */
  async getMunicipalitiesByState(state: string): Promise<Municipality[]> {
    try {
      const querySpec: SqlQuerySpec = {
        query: 'SELECT * FROM c WHERE c.state = @state AND c.isActive = true ORDER BY c.name ASC',
        parameters: [{ name: '@state', value: state.toUpperCase() }]
      };

      const { resources } = await this.container.items.query(querySpec).fetchAll();
      
      // Update cache
      resources.forEach(municipality => {
        this.cache.set(municipality.id, municipality);
      });

      return resources as Municipality[];
      
    } catch (error) {
      logger.error('Failed to get municipalities by state', error, { state });
      throw error;
    }
  }

  /**
   * Search municipalities
   */
  async searchMunicipalities(searchTerm: string, limit: number = 10): Promise<Municipality[]> {
    try {
      const querySpec: SqlQuerySpec = {
        query: `
          SELECT * FROM c 
          WHERE c.isActive = true 
          AND (
            CONTAINS(LOWER(c.name), LOWER(@search)) 
            OR CONTAINS(LOWER(c.description), LOWER(@search))
            OR CONTAINS(LOWER(c.state), LOWER(@search))
            OR CONTAINS(LOWER(c.county), LOWER(@search))
          )
          ORDER BY c.name ASC
        `,
        parameters: [{ name: '@search', value: searchTerm }]
      };

      const { resources } = await this.container.items
        .query(querySpec, { maxItemCount: limit })
        .fetchAll();

      return resources as Municipality[];
      
    } catch (error) {
      logger.error('Failed to search municipalities', error, { searchTerm, limit });
      throw error;
    }
  }

  /**
   * Check if municipality name already exists in state
   */
  private async checkNameConflict(name: string, state: string, excludeId?: string): Promise<void> {
    const querySpec: SqlQuerySpec = {
      query: 'SELECT c.id FROM c WHERE LOWER(c.name) = LOWER(@name) AND c.state = @state',
      parameters: [
        { name: '@name', value: name.trim() },
        { name: '@state', value: state.toUpperCase() }
      ]
    };

    const { resources } = await this.container.items.query(querySpec).fetchAll();
    
    const existingId = resources[0]?.id;
    if (existingId && existingId !== excludeId) {
      throw new ConflictError(`Municipality '${name}' already exists in ${state}`);
    }
  }

  /**
   * Create or update OpenAI Assistant for municipality
   */
  async createOrUpdateAssistant(municipalityId: string): Promise<string> {
    try {
      const municipality = await this.getMunicipality(municipalityId);

      const assistantConfig = {
        name: `${municipality.name} Planning Assistant`,
        description: `AI assistant for ${municipality.name}, ${municipality.state} planning documents and regulations`,
        instructions: municipality.ragConfig.systemPrompt || defaultRAGConfig.systemPrompt!,
        model: municipality.ragConfig.chatModel,
        tools: [
          { type: 'retrieval' as const },
          { type: 'code_interpreter' as const }
        ],
        metadata: {
          municipalityId: municipality.id,
          municipalityName: municipality.name,
          state: municipality.state
        }
      };

      let assistantId: string;

      if (municipality.assistantId) {
        // Update existing assistant
        const updatedAssistant = await this.assistantService.updateAssistant(
          municipality.assistantId,
          assistantConfig
        );
        assistantId = updatedAssistant.id;
      } else {
        // Create new assistant
        const newAssistant = await this.assistantService.createAssistant(assistantConfig);
        assistantId = newAssistant.id;

        // Update municipality record
        await this.updateMunicipality(municipalityId, {
          assistantId: newAssistant.id,
          assistantName: newAssistant.name
        });
      }

      logger.info('OpenAI Assistant created/updated for municipality', { 
        municipalityId, 
        assistantId 
      });

      return assistantId;
      
    } catch (error) {
      logger.error('Failed to create/update assistant for municipality', error, { municipalityId });
      throw error;
    }
  }

  /**
   * Get municipality statistics
   */
  async getStatistics(): Promise<{
    total: number;
    active: number;
    inactive: number;
    byState: Record<string, number>;
    withAssistants: number;
  }> {
    try {
      const queries = [
        'SELECT VALUE COUNT(1) FROM c',
        'SELECT VALUE COUNT(1) FROM c WHERE c.isActive = true',
        'SELECT VALUE COUNT(1) FROM c WHERE c.isActive = false',
        'SELECT c.state FROM c WHERE c.isActive = true',
        'SELECT VALUE COUNT(1) FROM c WHERE IS_DEFINED(c.assistantId)'
      ];

      const results = await Promise.all(
        queries.map(query => 
          this.container.items.query({ query }).fetchAll()
        )
      );

      const [totalResult, activeResult, inactiveResult, stateResult, assistantResult] = results;
      
      const total = totalResult.resources[0] || 0;
      const active = activeResult.resources[0] || 0;
      const inactive = inactiveResult.resources[0] || 0;
      const withAssistants = assistantResult.resources[0] || 0;

      // Count by state
      const byState: Record<string, number> = {};
      stateResult.resources.forEach((item: any) => {
        const state = item.state;
        byState[state] = (byState[state] || 0) + 1;
      });

      return {
        total,
        active,
        inactive,
        byState,
        withAssistants
      };
      
    } catch (error) {
      logger.error('Failed to get municipality statistics', error);
      throw error;
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }
}