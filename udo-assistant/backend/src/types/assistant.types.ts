/**
 * Type definitions for OpenAI Assistant integration system
 */

export interface AssistantConfig {
  municipalityId: string;
  assistantType: AssistantType;
  systemPrompt: string;
  tools: AssistantTool[];
  vectorStoreId: string;
  temperature: number;
  maxTokens: number;
  name: string;
  description: string;
  model: string;
  instructions: string;
}

export type AssistantType = 'citizen' | 'professional' | 'staff' | 'developer';

export interface AssistantTool {
  type: 'function' | 'file_search' | 'code_interpreter';
  function?: FunctionDefinition;
}

export interface FunctionDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, ParameterSchema>;
    required?: string[];
  };
}

export interface ParameterSchema {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  enum?: string[];
  items?: ParameterSchema;
  properties?: Record<string, ParameterSchema>;
}

export interface MunicipalityAssistant {
  id: string;
  openaiAssistantId: string;
  municipalityId: string;
  assistantType: AssistantType;
  config: AssistantConfig;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  performance: AssistantPerformance;
}

export interface AssistantPerformance {
  totalConversations: number;
  averageResponseTime: number;
  userSatisfactionScore: number;
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
  errorRate: number;
  lastUpdated: Date;
}

export interface ConversationThread {
  id: string;
  openaiThreadId: string;
  userId: string;
  municipalityId: string;
  assistantId: string;
  assistantType: AssistantType;
  title: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastMessageAt: Date;
  messageCount: number;
  context: ConversationContext;
}

export interface ConversationContext {
  userIntent: string;
  documentReferences: string[];
  searchHistory: string[];
  sessionVariables: Record<string, any>;
  preferredLanguage: string;
  userType: 'citizen' | 'professional' | 'staff';
}

export interface ChatMessage {
  id: string;
  threadId: string;
  openaiMessageId: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: DocumentSource[];
  functionCalls?: FunctionCall[];
  timestamp: Date;
  tokenCount: number;
  responseTime?: number;
}

export interface DocumentSource {
  documentId: string;
  title: string;
  section: string;
  page?: number;
  relevanceScore: number;
  excerpt: string;
  url?: string;
}

export interface FunctionCall {
  name: string;
  arguments: Record<string, any>;
  result: any;
  executionTime: number;
}

export interface RAGQueryResult {
  documents: DocumentSource[];
  totalCount: number;
  searchQuery: string;
  executionTime: number;
  filters: Record<string, any>;
}

export interface AssistantResponse {
  messageId: string;
  content: string;
  sources: DocumentSource[];
  functionCalls: FunctionCall[];
  confidence: number;
  tokenUsage: {
    prompt: number;
    completion: number;
    total: number;
  };
  responseTime: number;
  needsFollowUp: boolean;
}

export interface Municipality {
  id: string;
  name: string;
  type: 'city' | 'county' | 'township' | 'village';
  size: 'small' | 'medium' | 'large';
  population: number;
  state: string;
  timeZone: string;
  languages: string[];
  specializations: string[];
  settings: MunicipalitySettings;
}

export interface MunicipalitySettings {
  enabledAssistantTypes: AssistantType[];
  customPrompts: Record<string, string>;
  responseSettings: {
    maxLength: number;
    includeSourceCitations: boolean;
    preferredLanguage: string;
    simplifyLanguage: boolean;
  };
  integrations: {
    websiteUrl?: string;
    permitSystem?: string;
    gisSystem?: string;
    documentManagement?: string;
  };
}

export interface AssistantMetrics {
  municipalityId: string;
  assistantType: AssistantType;
  period: 'hour' | 'day' | 'week' | 'month';
  metrics: {
    conversationCount: number;
    messageCount: number;
    averageResponseTime: number;
    tokenUsage: number;
    userSatisfactionScore: number;
    errorCount: number;
    topQueries: Array<{ query: string; count: number }>;
    documentHits: Array<{ documentId: string; hitCount: number }>;
  };
  timestamp: Date;
}

export interface AssistantUpdate {
  assistantId: string;
  updates: Partial<AssistantConfig>;
  reason: string;
  triggeredBy: 'document_update' | 'performance_optimization' | 'manual_update' | 'scheduled_update';
  appliedAt: Date;
}

export interface ErrorContext {
  assistantId?: string;
  threadId?: string;
  messageId?: string;
  municipalityId?: string;
  operation: string;
  errorType: string;
  errorMessage: string;
  stackTrace?: string;
  userContext?: Record<string, any>;
  timestamp: Date;
}

export interface SystemConfiguration {
  openai: {
    apiKey: string;
    organization?: string;
    model: string;
    maxTokens: number;
    temperature: number;
  };
  azure: {
    searchEndpoint: string;
    searchApiKey: string;
    cosmosConnectionString: string;
    storageConnectionString: string;
  };
  monitoring: {
    applicationInsightsKey: string;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
    enablePerformanceTracking: boolean;
  };
  features: {
    enableVoiceSupport: boolean;
    enableMultiLanguage: boolean;
    enableA_BTesting: boolean;
    enableAutoOptimization: boolean;
  };
}