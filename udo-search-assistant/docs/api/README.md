# UDO Search Assistant API Documentation

## Overview

The UDO Search Assistant API provides comprehensive search and data management capabilities for UDO (Unidentified Drone Objects) data. Built with Node.js and TypeScript, it offers RESTful endpoints with robust authentication, validation, and real-time features.

## Base URL

- **Development**: `http://localhost:3001/api`
- **Staging**: `https://udo-search-staging.azurewebsites.net/api`
- **Production**: `https://udo-search.azurewebsites.net/api`

## Authentication

The API uses JWT (JSON Web Token) based authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### Authentication Endpoints

#### Register User
```http
POST /auth/register
Content-Type: application/json

{
  "username": "string",
  "email": "string",
  "password": "string",
  "role": "viewer" | "analyst" | "admin"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "string",
      "username": "string",
      "email": "string",
      "role": "string"
    },
    "token": "string"
  }
}
```

#### Login
```http
POST /auth/login
Content-Type: application/json

{
  "email": "string",
  "password": "string"
}
```

#### Refresh Token
```http
POST /auth/refresh
Content-Type: application/json

{
  "refreshToken": "string"
}
```

#### Logout
```http
POST /auth/logout
Authorization: Bearer <token>
```

## UDO Data Endpoints

### List UDO Records
```http
GET /udo?page=1&limit=20&category=aerial&severity=high
Authorization: Bearer <token>
```

**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 20)
- `category` (string): Filter by category (aerial, ground, maritime, space)
- `severity` (string): Filter by severity (low, medium, high, critical)
- `dateFrom` (string): Start date (ISO 8601)
- `dateTo` (string): End date (ISO 8601)
- `location` (string): Location filter
- `source` (string): Data source filter

**Response:**
```json
{
  "success": true,
  "data": {
    "records": [
      {
        "id": "string",
        "timestamp": "2024-01-15T10:30:00Z",
        "location": {
          "latitude": 40.7128,
          "longitude": -74.0060,
          "altitude": 500,
          "accuracy": 10
        },
        "description": "string",
        "category": "aerial",
        "severity": "high",
        "source": "string",
        "tags": ["string"],
        "metadata": {},
        "attachments": [],
        "createdAt": "2024-01-15T10:30:00Z",
        "updatedAt": "2024-01-15T10:30:00Z"
      }
    ]
  },
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

### Get Single UDO Record
```http
GET /udo/:id
Authorization: Bearer <token>
```

### Create UDO Record
```http
POST /udo
Authorization: Bearer <token>
Content-Type: application/json

{
  "timestamp": "2024-01-15T10:30:00Z",
  "location": {
    "latitude": 40.7128,
    "longitude": -74.0060,
    "altitude": 500,
    "accuracy": 10
  },
  "description": "Unidentified aerial object observed...",
  "category": "aerial",
  "severity": "high",
  "source": "radar_station_1",
  "tags": ["fast-moving", "metallic"],
  "metadata": {
    "weather_conditions": "clear",
    "visibility": "good"
  }
}
```

### Update UDO Record
```http
PUT /udo/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "description": "Updated description...",
  "severity": "critical",
  "tags": ["fast-moving", "metallic", "unresponsive"]
}
```

### Delete UDO Record
```http
DELETE /udo/:id
Authorization: Bearer <token>
```

## Search Endpoints

### Basic Search
```http
GET /search?q=aerial%20objects&page=1&limit=20
Authorization: Bearer <token>
```

**Query Parameters:**
- `q` (string): Search query
- `page` (number): Page number
- `limit` (number): Results per page
- `category` (string): Filter by category
- `severity` (string): Filter by severity
- `dateFrom` (string): Start date filter
- `dateTo` (string): End date filter

### Advanced Search
```http
POST /search/advanced
Authorization: Bearer <token>
Content-Type: application/json

{
  "query": {
    "term": "aerial objects",
    "fields": ["description", "tags", "location"],
    "fuzzy": true
  },
  "filters": {
    "category": ["aerial", "space"],
    "severity": ["high", "critical"],
    "dateRange": {
      "from": "2024-01-01T00:00:00Z",
      "to": "2024-12-31T23:59:59Z"
    },
    "location": {
      "center": {
        "latitude": 40.7128,
        "longitude": -74.0060
      },
      "radius": 50
    }
  },
  "sort": [
    { "field": "timestamp", "order": "desc" },
    { "field": "severity", "order": "desc" }
  ],
  "facets": ["category", "severity", "source"],
  "page": 1,
  "limit": 20
}
```

### Search Suggestions
```http
GET /search/suggestions?q=aer
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "suggestions": [
      "aerial objects",
      "aerodynamic",
      "aerospace"
    ]
  }
}
```

### Search Facets
```http
GET /search/facets
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "facets": {
      "category": {
        "aerial": 450,
        "ground": 120,
        "maritime": 80,
        "space": 45
      },
      "severity": {
        "low": 200,
        "medium": 300,
        "high": 150,
        "critical": 45
      },
      "source": {
        "radar_station_1": 180,
        "observer_reports": 220,
        "satellite_data": 95
      }
    }
  }
}
```

## File Management Endpoints

### Upload File
```http
POST /files/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data

FormData:
- file: <binary-data>
- recordId: <udo-record-id>
- description: <file-description>
```

### Download File
```http
GET /files/:id/download
Authorization: Bearer <token>
```

### Delete File
```http
DELETE /files/:id
Authorization: Bearer <token>
```

## Analytics Endpoints

### Dashboard Metrics
```http
GET /analytics/dashboard?timeframe=7d
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "totalRecords": 695,
    "recordsThisWeek": 45,
    "categoryCounts": {
      "aerial": 450,
      "ground": 120,
      "maritime": 80,
      "space": 45
    },
    "severityDistribution": {
      "low": 200,
      "medium": 300,
      "high": 150,
      "critical": 45
    },
    "trendsData": [
      { "date": "2024-01-01", "count": 12 },
      { "date": "2024-01-02", "count": 8 }
    ]
  }
}
```

### Trend Analysis
```http
GET /analytics/trends?metric=severity&period=30d
Authorization: Bearer <token>
```

### Generate Report
```http
POST /analytics/reports
Authorization: Bearer <token>
Content-Type: application/json

{
  "type": "summary" | "detailed" | "export",
  "dateRange": {
    "from": "2024-01-01T00:00:00Z",
    "to": "2024-01-31T23:59:59Z"
  },
  "filters": {
    "category": ["aerial"],
    "severity": ["high", "critical"]
  },
  "format": "pdf" | "csv" | "json"
}
```

## Error Handling

### Standard Error Response
```json
{
  "success": false,
  "error": "Error Type",
  "message": "Detailed error message",
  "details": ["Additional error details"]
}
```

### HTTP Status Codes
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `422` - Unprocessable Entity
- `429` - Too Many Requests
- `500` - Internal Server Error

### Common Error Types
- `ValidationError` - Input validation failed
- `AuthenticationError` - Authentication required
- `AuthorizationError` - Insufficient permissions
- `NotFoundError` - Resource not found
- `ConflictError` - Resource conflict
- `RateLimitError` - Rate limit exceeded

## Rate Limiting

The API implements rate limiting to prevent abuse:
- **General endpoints**: 100 requests per 15 minutes per IP
- **Search endpoints**: 50 requests per 5 minutes per user
- **File upload**: 10 uploads per hour per user

Rate limit headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 85
X-RateLimit-Reset: 1640995200
```

## WebSocket Events

For real-time updates, connect to the WebSocket endpoint:
```
ws://localhost:3001/ws
```

### Event Types
- `record:created` - New UDO record created
- `record:updated` - UDO record updated
- `record:deleted` - UDO record deleted
- `search:results` - Real-time search results
- `system:alert` - System alerts and notifications

### Example WebSocket Message
```json
{
  "type": "record:created",
  "data": {
    "id": "string",
    "timestamp": "2024-01-15T10:30:00Z",
    "category": "aerial",
    "severity": "high",
    "location": {
      "latitude": 40.7128,
      "longitude": -74.0060
    }
  }
}
```

## SDK and Client Libraries

### JavaScript/TypeScript
```bash
npm install @udo-search/client
```

```javascript
import { UDOSearchClient } from '@udo-search/client';

const client = new UDOSearchClient({
  baseURL: 'https://api.udo-search.com',
  apiKey: 'your-api-key'
});

// Search UDO data
const results = await client.search('aerial objects', {
  category: 'aerial',
  severity: 'high'
});

// Create new record
const record = await client.createRecord({
  description: 'New UDO sighting',
  location: { latitude: 40.7128, longitude: -74.0060 },
  category: 'aerial',
  severity: 'medium'
});
```

## Postman Collection

Import our Postman collection for easy API testing:
[Download UDO Search API Collection](./postman/UDO-Search-API.postman_collection.json)

## OpenAPI Specification

The complete API specification is available in OpenAPI 3.0 format:
[Download OpenAPI Spec](./openapi/udo-search-api.yaml)

## Support

- **Documentation**: https://docs.udo-search.com
- **GitHub Issues**: https://github.com/your-org/udo-search-assistant/issues
- **Support Email**: support@udo-search.com