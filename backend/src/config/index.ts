import dotenv from 'dotenv';
import { AppConfig } from '@/models';

// Load environment variables
dotenv.config();

const requiredEnvVars = [
  'AZURE_COSMOS_ENDPOINT',
  'AZURE_COSMOS_DATABASE_NAME',
  'AZURE_BLOB_ACCOUNT_NAME',
  'AZURE_BLOB_CONTAINER_NAME',
  'AZURE_AI_SEARCH_ENDPOINT',
  'AZURE_KEY_VAULT_URL',
  'OPENAI_API_KEY',
  'JWT_SECRET',
  'AZURE_AD_TENANT_ID',
  'AZURE_AD_CLIENT_ID'
];

// Validate required environment variables
const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
if (missingEnvVars.length > 0) {
  throw new Error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
}

export const config: AppConfig = {
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    host: process.env.HOST || 'localhost',
    cors: {
      origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000', 'http://localhost:5173'],
      credentials: true
    }
  },
  azure: {
    cosmosDb: {
      endpoint: process.env.AZURE_COSMOS_ENDPOINT!,
      databaseName: process.env.AZURE_COSMOS_DATABASE_NAME!
    },
    blobStorage: {
      accountName: process.env.AZURE_BLOB_ACCOUNT_NAME!,
      containerName: process.env.AZURE_BLOB_CONTAINER_NAME!
    },
    aiSearch: {
      endpoint: process.env.AZURE_AI_SEARCH_ENDPOINT!,
      indexName: process.env.AZURE_AI_SEARCH_INDEX_NAME || 'documents'
    },
    keyVault: {
      vaultUrl: process.env.AZURE_KEY_VAULT_URL!
    }
  },
  openai: {
    baseUrl: process.env.OPENAI_BASE_URL,
    defaultModel: process.env.OPENAI_DEFAULT_MODEL || 'gpt-4-turbo-preview',
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '4000', 10),
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE || '0.7')
  },
  auth: {
    jwt: {
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d'
    },
    azureAd: {
      tenantId: process.env.AZURE_AD_TENANT_ID!,
      clientId: process.env.AZURE_AD_CLIENT_ID!,
      authority: `https://login.microsoftonline.com/${process.env.AZURE_AD_TENANT_ID}`
    }
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'combined'
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10) // limit each IP to 100 requests per windowMs
  }
};

// Default RAG Configuration
export const defaultRAGConfig = {
  vectorDimensions: 1536, // text-embedding-3-small dimensions
  similarityThreshold: 0.7,
  maxResults: 10,
  chunkSize: 1000,
  chunkOverlap: 200,
  embeddingModel: config.openai.embeddingModel,
  chatModel: config.openai.defaultModel,
  temperature: config.openai.temperature,
  maxTokens: config.openai.maxTokens,
  systemPrompt: `You are an AI assistant specialized in helping users navigate municipal planning documents including Unified Development Ordinances (UDOs) and Design Manuals. 

Your role is to:
1. Answer questions about zoning regulations, design standards, and development procedures
2. Cite specific sections and requirements from the municipal documents
3. Provide clear, practical guidance for developers, architects, and planning staff
4. Explain complex regulations in accessible language
5. Always reference the specific source documents and sections

When responding:
- Be precise and factual
- Include relevant section numbers and page references
- Clarify when interpretations may vary
- Suggest consulting with planning staff for complex cases
- Provide actionable guidance when possible

Remember that regulations can change, and users should always verify current requirements with the municipality.`
};

export default config;