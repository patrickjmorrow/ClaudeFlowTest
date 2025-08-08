# UDO & Design Manual Assistant - Backend API

A comprehensive Node.js/Express backend API for the UDO and Design Manual Assistant webapp, featuring RAG-enabled document search and AI-powered chat capabilities per municipality.

## 🚀 Features

- **Multi-Municipality Support**: Separate RAG databases and AI assistants for each municipality
- **OpenAI Integration**: Dedicated assistants per municipality with document-aware responses
- **Document Processing**: Upload and process PDF, Word, and text documents with chunking and vectorization
- **Semantic Search**: Advanced RAG search with Azure AI Search and OpenAI embeddings
- **AI Chat Interface**: Conversational interface with context-aware responses
- **Role-Based Access Control**: Comprehensive authentication and authorization
- **Admin Dashboard**: Municipality management, document oversight, and system analytics
- **Production-Ready**: Comprehensive error handling, logging, rate limiting, and security

## 🏗️ Architecture

```
├── src/
│   ├── controllers/     # Request handlers
│   ├── services/        # Business logic
│   ├── models/          # TypeScript interfaces and types
│   ├── middleware/      # Authentication, validation, error handling
│   ├── routes/          # API route definitions
│   ├── config/          # Configuration management
│   └── utils/           # Utility functions
├── tests/               # Test suites (unit, integration, e2e)
└── docs/                # API documentation
```

## 📋 Prerequisites

- Node.js >= 18.0.0
- npm >= 8.0.0
- Azure subscription with:
  - Azure Cosmos DB
  - Azure Blob Storage
  - Azure AI Search
  - Azure Key Vault
- OpenAI API account

## ⚙️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Build the project**
   ```bash
   npm run build
   ```

## 🔧 Configuration

### Required Environment Variables

```env
# Azure Services
AZURE_COSMOS_ENDPOINT=https://your-cosmos.documents.azure.com:443/
AZURE_COSMOS_KEY=your-cosmos-key
AZURE_COSMOS_DATABASE_NAME=udo-design-manual

AZURE_BLOB_ACCOUNT_NAME=yourstorageaccount
AZURE_BLOB_CONTAINER_NAME=documents

AZURE_AI_SEARCH_ENDPOINT=https://your-search.search.windows.net
AZURE_AI_SEARCH_KEY=your-search-key

AZURE_KEY_VAULT_URL=https://your-keyvault.vault.azure.net/

# OpenAI
OPENAI_API_KEY=sk-your-openai-key
OPENAI_DEFAULT_MODEL=gpt-4-turbo-preview
OPENAI_EMBEDDING_MODEL=text-embedding-3-small

# Security
JWT_SECRET=your-jwt-secret
JWT_REFRESH_SECRET=your-refresh-secret
```

See `.env.example` for complete configuration options.

## 🚦 Running the Application

### Development
```bash
npm run dev
```

### Production
```bash
npm run build
npm start
```

### Testing
```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

### Code Quality
```bash
# Linting
npm run lint
npm run lint:fix

# Type checking
npm run typecheck
```

## 📚 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Core Endpoints

#### Authentication (`/api/auth`)
```http
POST /auth/register    # Register new user
POST /auth/login       # User login
POST /auth/refresh     # Refresh access token
POST /auth/logout      # User logout
GET  /auth/me          # Get user profile
PUT  /auth/profile     # Update profile
```

#### Municipalities (`/api/municipalities`)
```http
GET    /municipalities         # List municipalities
POST   /municipalities         # Create municipality
GET    /municipalities/:id     # Get municipality
PUT    /municipalities/:id     # Update municipality
DELETE /municipalities/:id     # Delete municipality
POST   /municipalities/:id/assistant  # Create/update AI assistant
```

#### Documents (`/api/documents`)
```http
POST   /documents/upload       # Upload document
GET    /documents              # List documents
GET    /documents/:id          # Get document
DELETE /documents/:id          # Delete document
POST   /documents/:id/reprocess # Reprocess document
GET    /documents/:id/status   # Get processing status
```

#### Search (`/api/search`)
```http
POST /search/:municipalityId           # Semantic search
POST /search/:municipalityId/hybrid    # Hybrid search
GET  /search/:municipalityId/suggestions # Search suggestions
GET  /search/:municipalityId/similar/:docId # Similar documents
```

#### Chat (`/api/chat`)
```http
POST /chat/:municipalityId             # Send message
POST /chat/sessions                    # Create session
GET  /chat/sessions                    # List sessions
GET  /chat/sessions/:id/messages       # Get messages
GET  /chat/sessions/:id/summary        # Get summary
```

#### Admin (`/api/admin`)
```http
GET  /admin/statistics                 # System statistics
GET  /admin/health                     # System health
POST /admin/municipalities/:id/reindex # Reindex municipality
POST /admin/cache/clear                # Clear caches
GET  /admin/users                      # List users
```

### Authentication

Most endpoints require authentication using Bearer tokens:

```http
Authorization: Bearer <access_token>
```

### Response Format

All responses follow a consistent format:

```json
{
  "success": true,
  "data": { ... },
  "metadata": {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "requestId": "req-123",
    "version": "1.0.0"
  }
}
```

Error responses:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Error description",
    "details": { ... }
  },
  "metadata": { ... }
}
```

## 🏢 Municipality Management

### Creating a Municipality

```http
POST /api/municipalities
Content-Type: application/json
Authorization: Bearer <admin_token>

{
  "name": "Springfield",
  "state": "IL",
  "description": "City of Springfield, Illinois",
  "population": 114000,
  "website": "https://springfield.il.us",
  "contactEmail": "planning@springfield.il.us",
  "ragConfig": {
    "similarityThreshold": 0.75,
    "maxResults": 15,
    "systemPrompt": "Custom system prompt for Springfield"
  }
}
```

### Uploading Documents

```http
POST /api/documents/upload
Content-Type: multipart/form-data
Authorization: Bearer <token>

{
  "municipalityId": "municipality-id",
  "documentType": "udo",
  "tags": ["zoning", "2024"],
  "file": <PDF/Word/Text file>
}
```

## 🔍 Search and Chat

### Performing Semantic Search

```http
POST /api/search/municipality-id
Content-Type: application/json
Authorization: Bearer <token>

{
  "query": "What are the setback requirements for residential properties?",
  "limit": 10,
  "filters": {
    "documentTypes": ["udo", "zoning_code"],
    "tags": ["residential"]
  }
}
```

### Starting a Chat Conversation

```http
POST /api/chat/municipality-id
Content-Type: application/json
Authorization: Bearer <token>

{
  "message": "What are the parking requirements for a restaurant?",
  "sessionId": "optional-existing-session-id",
  "context": {
    "includeHistory": true,
    "maxHistoryMessages": 10
  }
}
```

## 🔐 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Role-Based Access Control**: User, admin, and super admin roles
- **Rate Limiting**: Configurable rate limits per endpoint
- **Input Validation**: Comprehensive request validation with Joi
- **SQL Injection Protection**: Parameterized queries and input sanitization
- **CORS Configuration**: Configurable cross-origin resource sharing
- **Security Headers**: Helmet.js for security headers
- **Request Logging**: Comprehensive request and error logging

## 📊 Monitoring and Logging

### Health Checks
```http
GET /api/health         # Basic health check
GET /api/ready          # Readiness check
GET /api/status         # Detailed status
```

### Logging

The application uses Winston for structured logging:

- **Levels**: error, warn, info, debug
- **Formats**: JSON in production, colorized in development
- **Outputs**: Console, files (combined.log, error.log)
- **Request Logging**: Morgan middleware for HTTP request logs

### Error Handling

Comprehensive error handling with:
- Custom error classes
- Global error middleware
- Structured error responses
- Error logging with context
- Graceful shutdown handling

## 🧪 Testing

### Test Structure
```
tests/
├── unit/           # Unit tests for individual components
├── integration/    # Integration tests for API endpoints
├── e2e/           # End-to-end tests for complete workflows
└── setup.ts       # Test configuration and mocks
```

### Running Tests

```bash
# All tests
npm test

# Specific test suites
npm test -- --testPathPattern=unit
npm test -- --testPathPattern=integration
npm test -- --testPathPattern=e2e

# Coverage report
npm run test:coverage
```

### Test Configuration

Tests use Jest with TypeScript support and comprehensive mocking of external services (Azure, OpenAI, etc.).

## 📈 Performance Considerations

- **Caching**: In-memory caching for frequently accessed data
- **Connection Pooling**: Efficient database connection management
- **Response Compression**: Gzip compression for API responses
- **Request Size Limits**: Configurable request size restrictions
- **Timeout Management**: Request timeouts to prevent hanging requests

## 🚀 Deployment

### Environment Setup

1. **Production Environment Variables**: Ensure all required environment variables are set
2. **Database Setup**: Initialize Azure Cosmos DB with required containers
3. **Storage Setup**: Configure Azure Blob Storage containers
4. **Search Setup**: Initialize Azure AI Search indexes
5. **Security**: Use Azure Key Vault for secret management

### Docker Deployment

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist/ ./dist/
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

### Health Monitoring

Monitor these endpoints for application health:
- `GET /api/health` - Application health
- `GET /api/ready` - Service readiness
- `GET /api/status` - Detailed system status

## 🔧 Troubleshooting

### Common Issues

1. **Azure Service Connection Issues**
   - Verify environment variables
   - Check Azure service status
   - Validate authentication credentials

2. **OpenAI API Issues**
   - Verify API key validity
   - Check rate limits and quotas
   - Monitor API usage

3. **Document Processing Issues**
   - Check file format support
   - Verify blob storage connectivity
   - Review processing logs

### Debugging

Enable debug logging:
```env
LOG_LEVEL=debug
```

Check application logs:
```bash
tail -f logs/combined.log
tail -f logs/error.log
```

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📞 Support

For support and questions:
- Create an issue in the repository
- Contact the development team
- Review the documentation and troubleshooting guide