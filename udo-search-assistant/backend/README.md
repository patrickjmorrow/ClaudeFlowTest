# UDO Search Assistant - Backend

Node.js TypeScript API server providing robust search capabilities and data management for UDO (Unidentified Drone Objects) data.

## Features

- **RESTful API**: Well-designed endpoints following REST principles
- **Advanced Search**: Integration with Azure Cognitive Search
- **Real-time Updates**: WebSocket support for live data
- **Authentication**: JWT-based authentication with role management
- **Data Validation**: Comprehensive input validation and sanitization
- **Performance**: Redis caching and query optimization

## Technology Stack

- **Node.js 18+** with TypeScript for type safety
- **Express.js** web framework with middleware
- **MongoDB** with Mongoose ODM for data persistence
- **Azure Cognitive Search** for advanced search capabilities
- **Redis** for caching and session management
- **JWT** for authentication with bcrypt for password hashing
- **Winston** for structured logging

## Project Structure

```
src/
├── controllers/         # Route handlers and request processing
├── models/             # Mongoose data models and schemas
├── services/           # Business logic and external service integration
├── middleware/         # Express middleware functions
├── utils/              # Helper functions and utilities
├── types/              # TypeScript type definitions
├── config/             # Configuration files and environment setup
└── scripts/            # Database migration and utility scripts
```

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB 6+
- Redis 7+
- Azure account (for search and storage services)

### Installation
```bash
cd backend
npm install
```

### Environment Setup
```bash
cp ../.env.template .env
# Update .env with your configuration values
```

### Development
```bash
npm run dev          # Start development server with hot reload
npm run build        # Build TypeScript to JavaScript
npm run start        # Start production server
```

### Testing
```bash
npm run test         # Run test suite
npm run test:watch   # Run tests in watch mode
npm run test:coverage # Run tests with coverage report
```

### Database Operations
```bash
npm run db:migrate   # Run database migrations
npm run db:seed      # Seed database with sample data
```

## API Architecture

### RESTful Endpoints

#### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User authentication
- `POST /api/auth/refresh` - Token refresh
- `POST /api/auth/logout` - User logout

#### Search
- `GET /api/search` - Search UDO data
- `POST /api/search/advanced` - Advanced search with filters
- `GET /api/search/suggestions` - Search suggestions
- `GET /api/search/facets` - Search facets for filtering

#### Data Management
- `GET /api/udo` - List UDO records
- `POST /api/udo` - Create new UDO record
- `GET /api/udo/:id` - Get specific UDO record
- `PUT /api/udo/:id` - Update UDO record
- `DELETE /api/udo/:id` - Delete UDO record

#### File Operations
- `POST /api/files/upload` - File upload
- `GET /api/files/:id` - File download
- `DELETE /api/files/:id` - File deletion

#### Analytics
- `GET /api/analytics/dashboard` - Dashboard metrics
- `GET /api/analytics/trends` - Trend analysis
- `GET /api/analytics/reports` - Generated reports

### Request/Response Format

```typescript
// Standard API response format
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Example: Search response
interface SearchResponse {
  results: UDORecord[];
  facets: SearchFacets;
  totalCount: number;
  suggestions: string[];
}
```

## Data Models

### UDO Record Schema
```typescript
interface UDORecord {
  id: string;
  timestamp: Date;
  location: {
    latitude: number;
    longitude: number;
    altitude?: number;
    accuracy?: number;
  };
  description: string;
  category: 'aerial' | 'ground' | 'maritime' | 'space';
  severity: 'low' | 'medium' | 'high' | 'critical';
  source: string;
  tags: string[];
  metadata: Record<string, any>;
  attachments: FileReference[];
  createdAt: Date;
  updatedAt: Date;
}
```

### User Schema
```typescript
interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'analyst' | 'viewer';
  permissions: string[];
  profile: UserProfile;
  lastLogin: Date;
  createdAt: Date;
  updatedAt: Date;
}
```

## Service Layer

### Search Service
```typescript
class SearchService {
  async search(query: SearchQuery): Promise<SearchResponse> {
    // Azure Cognitive Search integration
    const searchResults = await this.azureSearch.search(query);
    
    // Post-process results
    const processedResults = await this.processResults(searchResults);
    
    // Cache results
    await this.cacheService.set(cacheKey, processedResults);
    
    return processedResults;
  }
}
```

### Data Service
```typescript
class UDODataService {
  async createRecord(data: CreateUDORecord): Promise<UDORecord> {
    // Validate input data
    const validatedData = await this.validateUDOData(data);
    
    // Create database record
    const record = await this.udoModel.create(validatedData);
    
    // Index in search service
    await this.searchService.indexRecord(record);
    
    // Notify real-time subscribers
    this.websocketService.broadcast('record:created', record);
    
    return record;
  }
}
```

## Middleware

### Authentication Middleware
```typescript
export const authenticateToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
    req.user = await User.findById(decoded.userId);
    
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid token' });
  }
};
```

### Validation Middleware
```typescript
export const validateRequest = (schema: Joi.Schema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.details.map(d => d.message)
      });
    }
    next();
  };
};
```

## Error Handling

### Global Error Handler
```typescript
export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  logger.error('Unhandled error:', error);

  if (error instanceof ValidationError) {
    return res.status(400).json({
      error: 'Validation Error',
      message: error.message
    });
  }

  if (error instanceof NotFoundError) {
    return res.status(404).json({
      error: 'Not Found',
      message: error.message
    });
  }

  // Default error response
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  });
};
```

## Security Implementation

### Input Validation
- Joi schema validation for all endpoints
- SQL injection prevention with parameterized queries
- XSS protection with input sanitization
- File upload validation and virus scanning

### Authentication & Authorization
- JWT tokens with configurable expiration
- Refresh token rotation
- Role-based access control (RBAC)
- Password strength requirements
- Account lockout after failed attempts

### Rate Limiting
```typescript
import { RateLimiterRedis } from 'rate-limiter-flexible';

const rateLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  keyPrefix: 'api_limit',
  points: 100, // Number of requests
  duration: 900, // Per 15 minutes
});

export const rateLimitMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await rateLimiter.consume(req.ip);
    next();
  } catch (rateLimiterRes) {
    res.status(429).json({
      error: 'Too Many Requests',
      retryAfter: rateLimiterRes.msBeforeNext
    });
  }
};
```

## Performance Optimization

### Database Optimization
- Proper indexing strategy
- Query optimization with explain plans
- Connection pooling
- Aggregation pipelines for complex queries

### Caching Strategy
```typescript
class CacheService {
  async get<T>(key: string): Promise<T | null> {
    const cached = await this.redis.get(key);
    return cached ? JSON.parse(cached) : null;
  }

  async set(key: string, value: any, ttl: number = 3600): Promise<void> {
    await this.redis.setex(key, ttl, JSON.stringify(value));
  }

  async invalidate(pattern: string): Promise<void> {
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}
```

### Azure Integration

#### Cognitive Search
```typescript
class AzureSearchService {
  private searchClient: SearchClient<UDOSearchDocument>;

  constructor() {
    this.searchClient = new SearchClient(
      process.env.AZURE_SEARCH_ENDPOINT!,
      process.env.AZURE_SEARCH_INDEX_NAME!,
      new AzureKeyCredential(process.env.AZURE_SEARCH_API_KEY!)
    );
  }

  async search(query: SearchQuery): Promise<SearchResponse> {
    const searchOptions: SearchOptions<UDOSearchDocument> = {
      searchFields: ['description', 'location', 'tags'],
      facets: ['category', 'severity', 'source'],
      top: query.limit || 50,
      skip: ((query.page || 1) - 1) * (query.limit || 50),
    };

    const results = await this.searchClient.search(query.term, searchOptions);
    return this.formatSearchResults(results);
  }
}
```

## Testing Strategy

### Unit Tests
```typescript
describe('UDODataService', () => {
  let service: UDODataService;
  let mockUDOModel: jest.Mocked<typeof UDOModel>;

  beforeEach(() => {
    mockUDOModel = jest.mocked(UDOModel);
    service = new UDODataService(mockUDOModel);
  });

  describe('createRecord', () => {
    it('should create a new UDO record', async () => {
      const inputData = { /* test data */ };
      const expectedRecord = { /* expected result */ };

      mockUDOModel.create.mockResolvedValue(expectedRecord);

      const result = await service.createRecord(inputData);

      expect(result).toEqual(expectedRecord);
      expect(mockUDOModel.create).toHaveBeenCalledWith(inputData);
    });
  });
});
```

### Integration Tests
```typescript
describe('UDO API', () => {
  let app: Express;
  let server: Server;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.listen(0);
  });

  afterAll(async () => {
    await server.close();
  });

  describe('POST /api/udo', () => {
    it('should create a new UDO record', async () => {
      const response = await request(app)
        .post('/api/udo')
        .send(validUDOData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject(validUDOData);
    });
  });
});
```

## Monitoring & Logging

### Structured Logging
```typescript
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ],
});
```

### Health Checks
```typescript
app.get('/health', async (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    checks: {
      database: await checkDatabaseHealth(),
      redis: await checkRedisHealth(),
      azure: await checkAzureServicesHealth()
    }
  };

  const isHealthy = Object.values(health.checks).every(check => check.status === 'healthy');
  
  res.status(isHealthy ? 200 : 503).json(health);
});
```

## Deployment

### Docker Configuration
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3001
CMD ["node", "dist/server.js"]
```

### Production Configuration
- Environment-specific configuration
- Secret management with Azure Key Vault
- SSL/TLS termination
- Load balancer health checks
- Graceful shutdown handling

## Contributing

1. Follow TypeScript best practices
2. Write comprehensive tests
3. Document API changes
4. Follow the established error handling patterns
5. Ensure proper logging for debugging