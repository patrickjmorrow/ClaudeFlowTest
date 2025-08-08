# Application Deployment Guide

This guide covers the deployment of the UDO Assistant application code to the Azure infrastructure.

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Container Image Build](#container-image-build)
4. [Application Deployment](#application-deployment)
5. [Database Migration](#database-migration)
6. [Configuration Management](#configuration-management)
7. [Post-Deployment Validation](#post-deployment-validation)
8. [Blue-Green Deployment](#blue-green-deployment)
9. [Rollback Procedures](#rollback-procedures)
10. [Monitoring and Logging](#monitoring-and-logging)

## Overview

The UDO Assistant application deployment process includes:

- **Backend API**: Node.js application with Express.js framework
- **Frontend**: React application with TypeScript
- **Database**: Cosmos DB with automated migrations
- **Search Index**: Azure AI Search configuration
- **Container Registry**: Docker images for scalable deployment

### Deployment Architecture

```mermaid
graph TB
    subgraph "Build Process"
        Source[Source Code] --> Build[Docker Build]
        Build --> Test[Unit Tests]
        Test --> Scan[Security Scan]
        Scan --> Push[Push to ACR]
    end
    
    subgraph "Deployment Process"
        Push --> Deploy[Deploy to App Service]
        Deploy --> Migrate[Database Migration]
        Migrate --> Config[Configuration]
        Config --> Validate[Validation]
    end
    
    subgraph "Monitoring"
        Validate --> Monitor[Health Monitoring]
        Monitor --> Alerts[Alerts & Logging]
    end
```

## Prerequisites

### Required Tools

```bash
# Install required tools
# Docker
sudo apt-get install docker.io
# or for Windows/macOS: Download from docker.com

# Azure CLI (if not already installed)
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

# Node.js and npm
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### Environment Variables

Create a `.env` file for each environment:

```bash
# Development environment (.env.development)
NODE_ENV=development
PORT=3000
COSMOS_CONNECTION_STRING=<from-key-vault>
STORAGE_CONNECTION_STRING=<from-key-vault>
SEARCH_SERVICE_ENDPOINT=<from-key-vault>
SEARCH_API_KEY=<from-key-vault>
OPENAI_API_KEY=<from-key-vault>
JWT_SECRET=<from-key-vault>
APPLICATIONINSIGHTS_CONNECTION_STRING=<from-deployment>

# Production environment (.env.production)
NODE_ENV=production
PORT=8000
# All secrets should come from Key Vault in production
```

## Container Image Build

### Backend Dockerfile

Create `backend/Dockerfile`:

```dockerfile
# Multi-stage build for backend
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY src/ ./src/

# Build application
RUN npm run build

# Production stage
FROM node:18-alpine AS production

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

# Copy built application and dependencies
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

# Change ownership
RUN chown -R nextjs:nodejs /app

# Switch to non-root user
USER nextjs

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Start application
CMD ["node", "dist/index.js"]
```

### Frontend Dockerfile

Create `frontend/Dockerfile`:

```dockerfile
# Build stage
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build application
RUN npm run build

# Production stage with Nginx
FROM nginx:alpine AS production

# Copy built application
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy Nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf

# Expose port
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
```

### Build Commands

```bash
# Build backend image
docker build -t udo-assistant-backend:latest ./backend/

# Build frontend image
docker build -t udo-assistant-frontend:latest ./frontend/

# Test images locally
docker run -p 3000:8000 udo-assistant-backend:latest
docker run -p 3001:80 udo-assistant-frontend:latest
```

## Application Deployment

### Method 1: CI/CD Pipeline (Recommended)

The GitHub Actions workflows will automatically handle deployment:

```bash
# Trigger staging deployment
git push origin develop

# Trigger production deployment
git push origin main
# or create a release tag
git tag v1.0.0
git push origin v1.0.0
```

### Method 2: Manual Deployment

```bash
# Login to Azure
az login

# Get resource details
RESOURCE_GROUP="rg-udo-assistant-dev"
REGISTRY_NAME=$(az acr list --resource-group $RESOURCE_GROUP --query "[0].name" -o tsv)
WEB_APP_NAME=$(az webapp list --resource-group $RESOURCE_GROUP --query "[0].name" -o tsv)

# Login to container registry
az acr login --name $REGISTRY_NAME

# Tag and push images
docker tag udo-assistant-backend:latest $REGISTRY_NAME.azurecr.io/udo-assistant-backend:latest
docker push $REGISTRY_NAME.azurecr.io/udo-assistant-backend:latest

# Deploy to App Service
az webapp config container set \
  --name $WEB_APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --docker-custom-image-name "$REGISTRY_NAME.azurecr.io/udo-assistant-backend:latest"

# Restart app service
az webapp restart --name $WEB_APP_NAME --resource-group $RESOURCE_GROUP
```

### Method 3: Docker Compose (Development)

For local development with infrastructure dependencies:

```yaml
# docker-compose.yml
version: '3.8'

services:
  backend:
    build: ./backend
    ports:
      - "3000:8000"
    environment:
      - NODE_ENV=development
      - COSMOS_EMULATOR=true
    depends_on:
      - cosmos-emulator
      - storage-emulator
  
  frontend:
    build: ./frontend
    ports:
      - "3001:80"
    depends_on:
      - backend
  
  cosmos-emulator:
    image: mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:latest
    ports:
      - "8081:8081"
      - "10251-10254:10251-10254"
    environment:
      - AZURE_COSMOS_EMULATOR_PARTITION_COUNT=2
  
  storage-emulator:
    image: mcr.microsoft.com/azure-storage/azurite:latest
    ports:
      - "10000:10000"
      - "10001:10001"
      - "10002:10002"
```

```bash
# Run development environment
docker-compose up -d

# View logs
docker-compose logs -f

# Stop environment
docker-compose down
```

## Database Migration

### Migration Scripts

Create migration files in `backend/migrations/`:

```javascript
// migrations/001-initial-schema.js
module.exports = {
  up: async (cosmosClient) => {
    const database = cosmosClient.database('udo-assistant');
    
    // Create containers with proper partitioning
    await database.containers.createIfNotExists({
      id: 'municipalities',
      partitionKey: { paths: ['/state'] }
    });
    
    await database.containers.createIfNotExists({
      id: 'documents',
      partitionKey: { paths: ['/municipalityId'] }
    });
    
    await database.containers.createIfNotExists({
      id: 'requests',
      partitionKey: { paths: ['/requestType'] }
    });
  },
  
  down: async (cosmosClient) => {
    // Rollback logic
    const database = cosmosClient.database('udo-assistant');
    // Note: Be careful with destructive operations
  }
};
```

### Migration Runner

Create `backend/scripts/migrate.js`:

```javascript
const { CosmosClient } = require('@azure/cosmos');
const fs = require('fs');
const path = require('path');

async function runMigrations() {
  const connectionString = process.env.COSMOS_CONNECTION_STRING;
  const client = new CosmosClient(connectionString);
  
  const migrationsPath = path.join(__dirname, '../migrations');
  const migrationFiles = fs.readdirSync(migrationsPath)
    .filter(file => file.endsWith('.js'))
    .sort();
  
  for (const file of migrationFiles) {
    console.log(`Running migration: ${file}`);
    const migration = require(path.join(migrationsPath, file));
    await migration.up(client);
    console.log(`Completed migration: ${file}`);
  }
}

runMigrations().catch(console.error);
```

### Running Migrations

```bash
# Development
cd backend
npm run migrate

# Production (with specific connection string)
COSMOS_CONNECTION_STRING="<production-connection>" npm run migrate

# Rollback (if needed)
npm run migrate:rollback
```

## Configuration Management

### App Service Configuration

```bash
# Set application settings
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    NODE_ENV=production \
    WEBSITES_PORT=8000 \
    COSMOS_CONNECTION_STRING="@Microsoft.KeyVault(VaultName=kv-name;SecretName=cosmos-connection-string)" \
    STORAGE_CONNECTION_STRING="@Microsoft.KeyVault(VaultName=kv-name;SecretName=storage-connection-string)"

# Configure connection strings
az webapp config connection-string set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --connection-string-type Custom \
  --settings \
    DefaultConnection="@Microsoft.KeyVault(VaultName=kv-name;SecretName=cosmos-connection-string)"
```

### Environment-Specific Settings

```bash
# Development settings
az webapp config appsettings set \
  --resource-group rg-udo-assistant-dev \
  --name udo-assistant-dev \
  --settings \
    NODE_ENV=development \
    LOG_LEVEL=debug \
    ENABLE_CORS=true

# Production settings
az webapp config appsettings set \
  --resource-group rg-udo-assistant-prod \
  --name udo-assistant-prod \
  --settings \
    NODE_ENV=production \
    LOG_LEVEL=info \
    ENABLE_CORS=false
```

## Post-Deployment Validation

### Automated Health Checks

```bash
#!/bin/bash
# health-check.sh

APP_URL="https://$WEB_APP_NAME.azurewebsites.net"

# Health endpoint check
echo "Checking health endpoint..."
response=$(curl -s -o /dev/null -w "%{http_code}" "$APP_URL/health")
if [ "$response" -eq 200 ]; then
    echo "✅ Health check passed"
else
    echo "❌ Health check failed with status: $response"
    exit 1
fi

# API endpoints check
endpoints=(
    "/api/v1/municipalities"
    "/api/v1/documents"
    "/api/info"
)

for endpoint in "${endpoints[@]}"; do
    echo "Testing endpoint: $endpoint"
    response=$(curl -s -o /dev/null -w "%{http_code}" "$APP_URL$endpoint")
    if [ "$response" -eq 200 ] || [ "$response" -eq 404 ]; then
        echo "✅ Endpoint $endpoint: $response"
    else
        echo "❌ Endpoint $endpoint failed: $response"
        exit 1
    fi
done

echo "All health checks passed!"
```

### Performance Validation

```bash
# Performance test script
#!/bin/bash
APP_URL="https://$WEB_APP_NAME.azurewebsites.net"

# Response time test
start_time=$(date +%s%3N)
curl -s "$APP_URL/api/v1/municipalities" > /dev/null
end_time=$(date +%s%3N)
response_time=$((end_time - start_time))

if [ $response_time -lt 2000 ]; then
    echo "✅ Performance test passed: ${response_time}ms"
else
    echo "⚠️ Performance warning: ${response_time}ms (threshold: 2000ms)"
fi
```

### Database Validation

```javascript
// validate-database.js
const { CosmosClient } = require('@azure/cosmos');

async function validateDatabase() {
  const client = new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
  const database = client.database('udo-assistant');
  
  try {
    // Check containers exist
    const containers = ['municipalities', 'documents', 'requests'];
    for (const containerName of containers) {
      const { resource } = await database.container(containerName).read();
      console.log(`✅ Container '${containerName}' is accessible`);
    }
    
    // Test basic operations
    const municipalitiesContainer = database.container('municipalities');
    const { resources } = await municipalitiesContainer.items.query('SELECT * FROM c').fetchAll();
    console.log(`✅ Database query test passed (${resources.length} items)`);
    
    console.log('All database validations passed!');
  } catch (error) {
    console.error('❌ Database validation failed:', error.message);
    process.exit(1);
  }
}

validateDatabase();
```

## Blue-Green Deployment

### Setup Deployment Slots

```bash
# Create staging slot
az webapp deployment slot create \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --slot staging

# Deploy to staging slot
az webapp config container set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --slot staging \
  --docker-custom-image-name "$REGISTRY_NAME.azurecr.io/udo-assistant-backend:$BUILD_ID"

# Warm up staging slot
curl "https://$WEB_APP_NAME-staging.azurewebsites.net/health"

# Swap slots after validation
az webapp deployment slot swap \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --slot staging \
  --target-slot production
```

### Validation Before Swap

```bash
# Staging validation script
#!/bin/bash
STAGING_URL="https://$WEB_APP_NAME-staging.azurewebsites.net"

# Run comprehensive tests
echo "Running staging validation..."

# Health check
curl -f "$STAGING_URL/health" || exit 1

# Smoke tests
curl -f "$STAGING_URL/api/v1/municipalities" || exit 1

# Performance test
start_time=$(date +%s%3N)
curl -s "$STAGING_URL/api/v1/municipalities" > /dev/null
end_time=$(date +%s%3N)
response_time=$((end_time - start_time))

if [ $response_time -gt 3000 ]; then
    echo "Performance test failed: ${response_time}ms"
    exit 1
fi

echo "Staging validation passed!"
```

## Rollback Procedures

### Immediate Rollback

```bash
# Swap back to previous version
az webapp deployment slot swap \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --slot production \
  --target-slot staging
```

### Container Image Rollback

```bash
# List previous deployments
az webapp deployment list \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --query "[?status=='4'].{id:id,timestamp:startTime}" \
  --output table

# Get previous image tag
PREVIOUS_IMAGE="$REGISTRY_NAME.azurecr.io/udo-assistant-backend:previous-tag"

# Deploy previous image
az webapp config container set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --docker-custom-image-name "$PREVIOUS_IMAGE"

# Restart application
az webapp restart --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME
```

### Database Rollback

```bash
# Run rollback migration
cd backend
npm run migrate:rollback -- --target-version 001

# Or restore from backup
az cosmosdb sql database restore \
  --resource-group $RESOURCE_GROUP \
  --account-name $COSMOS_ACCOUNT \
  --database-name "udo-assistant" \
  --restore-timestamp "2024-01-15T10:00:00Z"
```

## Monitoring and Logging

### Application Insights Configuration

```bash
# Get Application Insights key
APP_INSIGHTS_KEY=$(az monitor app-insights component show \
  --resource-group $RESOURCE_GROUP \
  --app udo-assistant \
  --query "instrumentationKey" -o tsv)

# Configure application logging
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    APPINSIGHTS_INSTRUMENTATIONKEY="$APP_INSIGHTS_KEY" \
    APPLICATIONINSIGHTS_CONNECTION_STRING="InstrumentationKey=$APP_INSIGHTS_KEY"
```

### Log Streaming

```bash
# Stream application logs
az webapp log tail --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Download logs
az webapp log download --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Configure log retention
az webapp log config \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --application-logging true \
  --web-server-logging filesystem \
  --docker-container-logging filesystem
```

### Custom Metrics

Add to your Node.js application:

```javascript
const appInsights = require('applicationinsights');
appInsights.setup().start();
const client = appInsights.defaultClient;

// Custom metrics
client.trackMetric({name: "Custom Metric", value: 42});
client.trackEvent({name: "Custom Event", properties: {custom: "data"}});

// Custom dependency tracking
client.trackDependency({
  name: "Cosmos DB Query",
  data: "SELECT * FROM municipalities",
  duration: 100,
  success: true
});
```

---

**Next Steps**: After successful application deployment, proceed to [Configuration Guide](configuration-guide.md) for detailed configuration management.