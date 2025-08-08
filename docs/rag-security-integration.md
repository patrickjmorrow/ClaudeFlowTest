# RAG Security and Integration Implementation
## Multi-Municipality Isolation and Code Integration

This document provides detailed security specifications and implementation patterns for integrating the RAG system with the existing UDO Search Assistant codebase.

## 1. Security and Isolation Implementation

### 1.1 Multi-Tenant Data Isolation

```typescript
interface SecurityContext {
  readonly municipalityId: string;
  readonly userId: string;
  readonly userRole: UserRole;
  readonly permissions: Permission[];
  readonly sessionId: string;
}

class MunicipalitySecurityService {
  private permissionMatrix: Map<string, Set<Permission>> = new Map();
  
  constructor(
    private authService: AuthService,
    private municipalityService: MunicipalityService
  ) {
    this.initializePermissionMatrix();
  }

  async validateAccess(
    securityContext: SecurityContext,
    resource: ResourceIdentifier
  ): Promise<AccessValidationResult> {
    
    // 1. Validate municipality access
    const municipalityAccess = await this.validateMunicipalityAccess(
      securityContext.userId,
      resource.municipalityId
    );

    if (!municipalityAccess.allowed) {
      return {
        allowed: false,
        reason: 'Municipality access denied',
        requiredPermission: 'MUNICIPALITY_READ'
      };
    }

    // 2. Validate resource-specific permissions
    const resourcePermission = this.getRequiredPermission(resource.type);
    const hasPermission = this.hasPermission(
      securityContext.userRole,
      resourcePermission
    );

    if (!hasPermission) {
      return {
        allowed: false,
        reason: 'Insufficient permissions',
        requiredPermission: resourcePermission
      };
    }

    // 3. Validate data sensitivity level
    const sensitivityCheck = await this.validateDataSensitivity(
      securityContext,
      resource
    );

    return {
      allowed: sensitivityCheck.allowed,
      reason: sensitivityCheck.reason,
      accessLevel: this.determineAccessLevel(securityContext, resource),
      auditRequired: this.requiresAudit(resource.type)
    };
  }

  private async validateMunicipalityAccess(
    userId: string,
    municipalityId: string
  ): Promise<{ allowed: boolean; membership?: MunicipalityMembership }> {
    
    const user = await this.authService.getUser(userId);
    if (!user) {
      return { allowed: false };
    }

    // Check direct municipality membership
    if (user.municipalityId === municipalityId) {
      return { 
        allowed: true, 
        membership: { type: 'direct', role: user.role, municipalityId }
      };
    }

    // Check cross-municipality permissions (for admin/staff)
    if (user.role === 'SUPER_ADMIN') {
      return {
        allowed: true,
        membership: { type: 'admin_override', role: user.role, municipalityId }
      };
    }

    // Check guest access (if municipality allows public search)
    const municipality = await this.municipalityService.getMunicipality(municipalityId);
    if (municipality?.config.allowPublicSearch && user.role === 'CITIZEN') {
      return {
        allowed: true,
        membership: { type: 'public', role: 'GUEST', municipalityId }
      };
    }

    return { allowed: false };
  }

  private initializePermissionMatrix(): void {
    this.permissionMatrix.set('SUPER_ADMIN', new Set([
      'MUNICIPALITY_READ', 'MUNICIPALITY_WRITE', 'MUNICIPALITY_DELETE',
      'DOCUMENT_READ', 'DOCUMENT_WRITE', 'DOCUMENT_DELETE',
      'USER_READ', 'USER_WRITE', 'USER_DELETE',
      'SEARCH_UNRESTRICTED', 'ANALYTICS_READ', 'SYSTEM_ADMIN'
    ]));

    this.permissionMatrix.set('MUNICIPALITY_ADMIN', new Set([
      'MUNICIPALITY_READ', 'MUNICIPALITY_WRITE',
      'DOCUMENT_READ', 'DOCUMENT_WRITE', 'DOCUMENT_DELETE',
      'USER_READ', 'USER_WRITE',
      'SEARCH_UNRESTRICTED', 'ANALYTICS_READ'
    ]));

    this.permissionMatrix.set('STAFF', new Set([
      'MUNICIPALITY_READ',
      'DOCUMENT_READ', 'DOCUMENT_WRITE',
      'USER_READ',
      'SEARCH_PROFESSIONAL', 'ANALYTICS_READ'
    ]));

    this.permissionMatrix.set('PROFESSIONAL', new Set([
      'MUNICIPALITY_READ',
      'DOCUMENT_READ',
      'USER_READ',
      'SEARCH_PROFESSIONAL'
    ]));

    this.permissionMatrix.set('CITIZEN', new Set([
      'MUNICIPALITY_READ',
      'DOCUMENT_READ',
      'SEARCH_BASIC'
    ]));

    this.permissionMatrix.set('GUEST', new Set([
      'DOCUMENT_READ',
      'SEARCH_BASIC'
    ]));
  }
}
```

### 1.2 Secure Query Processing

```typescript
class SecureRAGProcessor {
  constructor(
    private securityService: MunicipalitySecurityService,
    private queryProcessor: UDOHybridSearchEngine,
    private auditService: AuditService
  ) {}

  async processSecureQuery(
    request: SecureSearchRequest
  ): Promise<SecureSearchResponse> {
    
    // 1. Validate security context
    const securityValidation = await this.securityService.validateAccess(
      request.securityContext,
      { 
        type: 'SEARCH_QUERY',
        municipalityId: request.municipalityId,
        sensitivityLevel: this.classifyQuerySensitivity(request.query)
      }
    );

    if (!securityValidation.allowed) {
      throw new UnauthorizedError(securityValidation.reason);
    }

    // 2. Apply security filters to query
    const secureQuery = this.applySecurityFilters(
      request,
      securityValidation.accessLevel
    );

    // 3. Execute query with access controls
    const rawResults = await this.queryProcessor.search(secureQuery);

    // 4. Filter results based on permissions
    const filteredResults = await this.filterResultsByPermissions(
      rawResults.results,
      request.securityContext
    );

    // 5. Sanitize response data
    const sanitizedResults = this.sanitizeResults(
      filteredResults,
      securityValidation.accessLevel
    );

    // 6. Audit if required
    if (securityValidation.auditRequired) {
      await this.auditService.logAccess({
        userId: request.securityContext.userId,
        municipalityId: request.municipalityId,
        action: 'SEARCH_QUERY',
        query: this.sanitizeQueryForAudit(request.query),
        resultCount: sanitizedResults.length,
        timestamp: new Date()
      });
    }

    return {
      results: sanitizedResults,
      metadata: {
        ...rawResults.metadata,
        accessLevel: securityValidation.accessLevel,
        filteredCount: rawResults.results.length - sanitizedResults.length
      }
    };
  }

  private applySecurityFilters(
    request: SecureSearchRequest,
    accessLevel: AccessLevel
  ): UDOSearchRequest {
    
    const filters: SearchFilter[] = [...(request.filters || [])];

    // Add municipality isolation filter (always applied)
    filters.push({
      field: 'municipalityId',
      operator: 'eq',
      value: request.municipalityId
    });

    // Apply role-based filters
    switch (accessLevel) {
      case AccessLevel.PUBLIC:
        filters.push({
          field: 'targetAudience',
          operator: 'contains',
          value: ['citizen', 'general', 'public']
        });
        filters.push({
          field: 'sensitivityLevel',
          operator: 'eq',
          value: 'public'
        });
        break;

      case AccessLevel.PROFESSIONAL:
        filters.push({
          field: 'targetAudience',
          operator: 'contains',
          value: ['citizen', 'general', 'professional', 'staff']
        });
        filters.push({
          field: 'sensitivityLevel',
          operator: 'in',
          value: ['public', 'internal']
        });
        break;

      case AccessLevel.STAFF:
        filters.push({
          field: 'sensitivityLevel',
          operator: 'in',
          value: ['public', 'internal', 'staff']
        });
        break;

      case AccessLevel.ADMIN:
        // No additional filters for admin access
        break;
    }

    return {
      ...request,
      filters,
      options: {
        ...request.options,
        maxResults: this.getMaxResultsForAccessLevel(accessLevel)
      }
    };
  }

  private async filterResultsByPermissions(
    results: SearchResult[],
    securityContext: SecurityContext
  ): Promise<SearchResult[]> {
    
    const filteredResults: SearchResult[] = [];

    for (const result of results) {
      const canAccess = await this.securityService.validateAccess(
        securityContext,
        {
          type: 'DOCUMENT_CHUNK',
          municipalityId: result.municipalityId,
          documentId: result.documentId,
          chunkId: result.id,
          sensitivityLevel: result.metadata?.sensitivityLevel || 'public'
        }
      );

      if (canAccess.allowed) {
        filteredResults.push(result);
      }
    }

    return filteredResults;
  }
}
```

## 2. Integration with Existing Codebase

### 2.1 Enhanced Azure Search Service Integration

```typescript
// Update existing azureSearchService.ts
import { SecureRAGProcessor } from './secureRagProcessor';
import { MunicipalityAssistantManager } from './municipalityAssistantService';

class EnhancedAzureSearchService extends AzureSearchService {
  private ragProcessor: SecureRAGProcessor;
  private assistantManager: MunicipalityAssistantManager;

  constructor() {
    super();
    this.ragProcessor = new SecureRAGProcessor(
      new MunicipalitySecurityService(),
      new UDOHybridSearchEngine(),
      new AuditService()
    );
    this.assistantManager = new MunicipalityAssistantManager();
  }

  // Enhanced search with RAG capabilities
  async ragSearch(request: RAGSearchRequest): Promise<RAGSearchResponse> {
    // Convert to secure search request
    const secureRequest: SecureSearchRequest = {
      ...request,
      securityContext: await this.buildSecurityContext(request.userId, request.municipalityId)
    };

    // Process with RAG
    const ragResults = await this.ragProcessor.processSecureQuery(secureRequest);

    // Generate assistant response if requested
    let assistantResponse: AssistantResponse | undefined;
    if (request.includeAssistantResponse) {
      assistantResponse = await this.assistantManager.queryAssistant(
        request.municipalityId,
        request.query,
        secureRequest.securityContext
      );
    }

    return {
      searchResults: ragResults.results,
      assistantResponse,
      metadata: {
        ...ragResults.metadata,
        ragEnabled: true,
        assistantUsed: !!assistantResponse
      }
    };
  }

  // Backward compatibility wrapper
  async searchDocuments(searchRequest: SearchRequest): Promise<SearchResponse> {
    // Check if this should use RAG
    if (await this.shouldUseRAG(searchRequest)) {
      const ragRequest: RAGSearchRequest = {
        query: searchRequest.query,
        municipalityIds: searchRequest.municipalityIds,
        userId: this.extractUserId(searchRequest),
        municipalityId: searchRequest.municipalityIds?.[0] || '',
        filters: searchRequest.filters,
        options: searchRequest.options,
        includeAssistantResponse: false
      };

      const ragResponse = await this.ragSearch(ragRequest);
      
      // Convert to legacy format
      return {
        results: ragResponse.searchResults,
        total: ragResponse.searchResults.length,
        query: searchRequest.query,
        executionTime: ragResponse.metadata?.searchTime || 0
      };
    }

    // Use original search for non-RAG queries
    return super.searchDocuments(searchRequest);
  }

  private async shouldUseRAG(searchRequest: SearchRequest): Promise<boolean> {
    // Use RAG for complex queries or when user has professional access
    const isComplexQuery = this.isComplexQuery(searchRequest.query);
    const hasRAGAccess = await this.checkRAGAccess(searchRequest);
    
    return isComplexQuery || hasRAGAccess;
  }
}
```

### 2.2 Enhanced Document Processor Integration

```typescript
// Update existing documentProcessor.ts
import { UDODocumentProcessor } from './udoDocumentProcessor';
import { RAGSearchService } from './ragSearchService';

class EnhancedDocumentProcessor extends DocumentProcessor {
  private udoProcessor: UDODocumentProcessor;
  private ragSearchService: RAGSearchService;

  constructor() {
    super();
    this.udoProcessor = new UDODocumentProcessor();
    this.ragSearchService = new RAGSearchService();
  }

  async processDocument(
    file: UploadedFile,
    municipalityId: string,
    uploadedBy: string,
    providedMetadata?: Partial<DocumentMetadata>
  ): Promise<EnhancedDocumentProcessingResult> {
    
    // First, run the existing processing
    const baseResult = await super.processDocument(
      file, 
      municipalityId, 
      uploadedBy, 
      providedMetadata
    );

    if (!baseResult.success) {
      return baseResult as EnhancedDocumentProcessingResult;
    }

    // Determine if this is a UDO/Design Manual document
    const documentType = this.classifyDocumentType(file.originalname, baseResult.extractedText!);
    
    if (documentType === 'UDO' || documentType === 'DESIGN_MANUAL') {
      // Process with enhanced UDO processor
      const udoResult = await this.udoProcessor.processUDODocument(
        baseResult.extractedText!,
        documentType,
        municipalityId
      );

      // Generate embeddings for RAG
      const embeddings = await this.generateDocumentEmbeddings(udoResult.chunks);

      // Index in municipality-specific RAG index
      await this.ragSearchService.indexDocument(
        municipalityId,
        {
          documentId: this.generateDocumentId(),
          content: baseResult.extractedText!,
          chunks: udoResult.chunks,
          embeddings,
          metadata: {
            ...baseResult.metadata,
            documentType,
            structure: udoResult.structure
          }
        }
      );

      return {
        ...baseResult,
        success: true,
        documentType,
        ragIndexed: true,
        structure: udoResult.structure,
        chunkCount: udoResult.chunks.length,
        embeddingCount: embeddings.length
      };
    }

    // For non-UDO documents, use standard processing
    return {
      ...baseResult,
      ragIndexed: false,
      documentType: 'STANDARD'
    } as EnhancedDocumentProcessingResult;
  }

  private classifyDocumentType(filename: string, content: string): DocumentType {
    const lowerFilename = filename.toLowerCase();
    const lowerContent = content.toLowerCase();

    // Check filename patterns
    if (lowerFilename.includes('udo') || lowerFilename.includes('unified development')) {
      return 'UDO';
    }
    if (lowerFilename.includes('design manual') || lowerFilename.includes('design standard')) {
      return 'DESIGN_MANUAL';
    }
    if (lowerFilename.includes('zoning') && lowerFilename.includes('code')) {
      return 'ZONING_CODE';
    }

    // Check content patterns
    if (this.hasUDOPatterns(lowerContent)) {
      return 'UDO';
    }
    if (this.hasDesignManualPatterns(lowerContent)) {
      return 'DESIGN_MANUAL';
    }

    return 'STANDARD';
  }

  private hasUDOPatterns(content: string): boolean {
    const udoPatterns = [
      /article\s+\d+/,
      /section\s+\d+\.\d+/,
      /zoning\s+district/,
      /unified\s+development\s+ordinance/,
      /development\s+standards/
    ];

    return udoPatterns.some(pattern => pattern.test(content));
  }
}
```

### 2.3 API Integration Points

```typescript
// Enhanced search controller
import { EnhancedAzureSearchService } from '../services/enhancedAzureSearchService';

export class SearchController {
  private searchService: EnhancedAzureSearchService;

  constructor() {
    this.searchService = new EnhancedAzureSearchService();
  }

  // New RAG-enabled search endpoint
  @Post('/api/v1/search/rag')
  @UseGuards(AuthGuard)
  async ragSearch(
    @Body() request: RAGSearchRequest,
    @Request() req: AuthenticatedRequest
  ): Promise<RAGSearchResponse> {
    
    // Add user context
    const enrichedRequest: RAGSearchRequest = {
      ...request,
      userId: req.user.id,
      userRole: req.user.role
    };

    return await this.searchService.ragSearch(enrichedRequest);
  }

  // Enhanced legacy search endpoint (backward compatible)
  @Post('/api/v1/search')
  @UseGuards(AuthGuard)
  async search(
    @Body() request: SearchRequest,
    @Request() req: AuthenticatedRequest
  ): Promise<SearchResponse> {
    
    // Inject user context for security
    const contextualRequest: SearchRequest = {
      ...request,
      userContext: {
        userId: req.user.id,
        role: req.user.role,
        municipalityId: req.user.municipalityId
      }
    };

    return await this.searchService.searchDocuments(contextualRequest);
  }

  // New assistant chat endpoint
  @Post('/api/v1/assistant/chat')
  @UseGuards(AuthGuard)
  async assistantChat(
    @Body() request: AssistantChatRequest,
    @Request() req: AuthenticatedRequest
  ): Promise<AssistantChatResponse> {
    
    // Validate municipality access
    await this.validateMunicipalityAccess(req.user.id, request.municipalityId);

    const assistantManager = new MunicipalityAssistantManager();
    return await assistantManager.chat(
      request.municipalityId,
      request.message,
      {
        userId: req.user.id,
        role: req.user.role,
        sessionId: request.sessionId
      }
    );
  }
}
```

### 2.4 Frontend Integration

```typescript
// Enhanced search service for frontend
export class EnhancedSearchService extends SearchService {
  private ragEnabled = false;

  constructor() {
    super();
    this.checkRAGAvailability();
  }

  async performSearch(
    query: string,
    municipalityId: string,
    options: SearchOptions = {}
  ): Promise<SearchResults> {
    
    if (this.ragEnabled && this.shouldUseRAG(query, options)) {
      return await this.performRAGSearch(query, municipalityId, options);
    }

    // Fallback to standard search
    return await super.performSearch(query, municipalityId, options);
  }

  private async performRAGSearch(
    query: string,
    municipalityId: string,
    options: SearchOptions
  ): Promise<RAGSearchResults> {
    
    const request: RAGSearchRequest = {
      query,
      municipalityId,
      includeAssistantResponse: options.includeAI || false,
      filters: options.filters,
      options: {
        limit: options.limit || 10,
        includeContent: options.includeContent || false
      }
    };

    const response = await this.apiClient.post<RAGSearchResponse>(
      '/api/v1/search/rag',
      request
    );

    return {
      searchResults: response.data.searchResults,
      assistantResponse: response.data.assistantResponse,
      suggestions: await this.generateSearchSuggestions(query, response.data.searchResults),
      metadata: response.data.metadata
    };
  }

  async chatWithAssistant(
    message: string,
    municipalityId: string,
    sessionId?: string
  ): Promise<AssistantResponse> {
    
    const request: AssistantChatRequest = {
      message,
      municipalityId,
      sessionId: sessionId || this.generateSessionId()
    };

    const response = await this.apiClient.post<AssistantChatResponse>(
      '/api/v1/assistant/chat',
      request
    );

    return response.data.response;
  }
}
```

## 3. Migration Strategy

### 3.1 Phased Implementation

```typescript
interface MigrationPhase {
  name: string;
  description: string;
  prerequisites: string[];
  components: string[];
  rollbackPlan: string;
  successCriteria: string[];
}

const MIGRATION_PHASES: MigrationPhase[] = [
  {
    name: 'Phase 1: Infrastructure Setup',
    description: 'Set up RAG infrastructure without breaking existing functionality',
    prerequisites: ['Azure AI Search provisioned', 'OpenAI API access'],
    components: [
      'Enhanced document processor',
      'RAG search service (parallel deployment)',
      'Security service',
      'Municipality-specific indexes'
    ],
    rollbackPlan: 'Remove new services, keep existing search intact',
    successCriteria: [
      'New services deploy successfully',
      'Existing search functionality unaffected',
      'Document processing still works for all document types'
    ]
  },
  {
    name: 'Phase 2: Selective RAG Deployment',
    description: 'Enable RAG for pilot municipalities',
    prerequisites: ['Phase 1 complete', 'Pilot municipalities identified'],
    components: [
      'RAG-enabled search endpoints',
      'OpenAI assistant setup for pilots',
      'Enhanced frontend components (feature-flagged)'
    ],
    rollbackPlan: 'Disable feature flags, route to legacy search',
    successCriteria: [
      'RAG search works for pilot municipalities',
      'Performance meets SLA requirements',
      'User satisfaction scores improve'
    ]
  },
  {
    name: 'Phase 3: Full Migration',
    description: 'Roll out RAG to all municipalities',
    prerequisites: ['Phase 2 successful', 'Performance validated'],
    components: [
      'Enable RAG for all municipalities',
      'Migrate all document processing to enhanced version',
      'Full frontend feature activation'
    ],
    rollbackPlan: 'Revert to Phase 2 configuration',
    successCriteria: [
      'All municipalities have RAG capabilities',
      'Performance at scale meets requirements',
      'Zero downtime migration'
    ]
  }
];
```

### 3.2 Feature Flag Implementation

```typescript
class FeatureFlags {
  private static flags: Map<string, boolean> = new Map([
    ['RAG_SEARCH_ENABLED', false],
    ['ASSISTANT_CHAT_ENABLED', false],
    ['ENHANCED_DOCUMENT_PROCESSING', false],
    ['MUNICIPALITY_SPECIFIC_ASSISTANTS', false]
  ]);

  static isEnabled(flagName: string, context?: FeatureContext): boolean {
    const baseFlag = this.flags.get(flagName) || false;
    
    if (!baseFlag || !context) {
      return baseFlag;
    }

    // Context-specific overrides
    if (context.municipalityId && this.isPilotMunicipality(context.municipalityId)) {
      return true;
    }

    if (context.userRole === 'SUPER_ADMIN') {
      return true;
    }

    return baseFlag;
  }

  static enable(flagName: string): void {
    this.flags.set(flagName, true);
  }

  static disable(flagName: string): void {
    this.flags.set(flagName, false);
  }
}

// Usage in services
class AdaptiveSearchService {
  async search(request: SearchRequest): Promise<SearchResponse> {
    const useRAG = FeatureFlags.isEnabled('RAG_SEARCH_ENABLED', {
      municipalityId: request.municipalityIds?.[0],
      userRole: request.userContext?.role
    });

    if (useRAG) {
      return await this.ragSearchService.search(request);
    }

    return await this.legacySearchService.search(request);
  }
}
```

This comprehensive security and integration design ensures that the RAG system can be safely deployed alongside the existing codebase while maintaining data isolation, security, and backward compatibility. The phased migration approach minimizes risk while allowing for thorough testing and validation at each stage.

Key implementation files for integration:
- `/src/services/enhancedAzureSearchService.ts` - RAG-enabled search service
- `/src/services/enhancedDocumentProcessor.ts` - Enhanced document processing
- `/src/services/secureRagProcessor.ts` - Security layer for RAG
- `/src/controllers/searchController.ts` - Updated API endpoints
- `/src/services/featureFlags.ts` - Migration control system