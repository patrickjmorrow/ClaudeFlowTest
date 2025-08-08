# Deployment Guide

## Overview

The UDO Search Assistant is designed for deployment on Microsoft Azure, leveraging cloud-native services for scalability, reliability, and performance. This guide covers deployment strategies, infrastructure setup, and operational procedures.

## Architecture Overview

```
Internet
    │
    ├── Azure Front Door (CDN + Load Balancer)
    │
    ├── Azure App Service (Frontend)
    │
    ├── Azure App Service (Backend API)
    │
    ├── Azure Cosmos DB (MongoDB API)
    ├── Azure Cognitive Search
    ├── Azure Cache for Redis
    ├── Azure Blob Storage
    └── Azure Application Insights
```

## Prerequisites

### Local Development
- Node.js 18+
- Azure CLI 2.50+
- Docker 20.10+
- Git 2.30+

### Azure Resources
- Active Azure subscription
- Resource group for the application
- Azure DevOps or GitHub account for CI/CD

## Environment Setup

### Azure Service Principal
Create a service principal for deployment automation:

```bash
az ad sp create-for-rbac --name "udo-search-deploy" \
  --role contributor \
  --scopes /subscriptions/{subscription-id} \
  --sdk-auth
```

### Environment Variables
Set the following environment variables in your deployment pipeline:

```bash
# Azure Configuration
AZURE_SUBSCRIPTION_ID=your-subscription-id
AZURE_RESOURCE_GROUP=udo-search-rg
AZURE_LOCATION=eastus
AZURE_APP_SERVICE_PLAN=udo-search-plan

# Application Configuration
APP_NAME=udo-search-assistant
ENVIRONMENT=production
DATABASE_NAME=udo-search-db
REDIS_CACHE_NAME=udo-search-cache
SEARCH_SERVICE_NAME=udo-search-service
STORAGE_ACCOUNT_NAME=udosearchstorage
```

## Infrastructure as Code

### Bicep Templates

#### Main Template (`infrastructure/bicep/main.bicep`)
```bicep
@description('Application name prefix')
param appName string = 'udo-search'

@description('Environment name')
param environment string = 'prod'

@description('Azure region')
param location string = resourceGroup().location

// App Service Plan
resource appServicePlan 'Microsoft.Web/serverfarms@2022-03-01' = {
  name: '${appName}-plan-${environment}'
  location: location
  sku: {
    name: 'P1V3'
    tier: 'PremiumV3'
    capacity: 2
  }
  properties: {
    reserved: true
  }
}

// Frontend App Service
resource frontendApp 'Microsoft.Web/sites@2022-03-01' = {
  name: '${appName}-frontend-${environment}'
  location: location
  properties: {
    serverFarmId: appServicePlan.id
    siteConfig: {
      linuxFxVersion: 'NODE|18-lts'
      appCommandLine: 'npm run start'
      appSettings: [
        {
          name: 'VITE_API_URL'
          value: 'https://${backendApp.properties.defaultHostName}/api'
        }
      ]
    }
  }
}

// Backend App Service
resource backendApp 'Microsoft.Web/sites@2022-03-01' = {
  name: '${appName}-backend-${environment}'
  location: location
  properties: {
    serverFarmId: appServicePlan.id
    siteConfig: {
      linuxFxVersion: 'NODE|18-lts'
      appCommandLine: 'npm run start'
    }
  }
}
```

#### Database Template (`infrastructure/bicep/database.bicep`)
```bicep
// Cosmos DB Account (MongoDB API)
resource cosmosAccount 'Microsoft.DocumentDB/databaseAccounts@2023-04-15' = {
  name: '${appName}-cosmos-${environment}'
  location: location
  properties: {
    databaseAccountOfferType: 'Standard'
    apiProperties: {
      serverVersion: '4.2'
    }
    capabilities: [
      {
        name: 'EnableMongo'
      }
    ]
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
  }
}

// Cosmos DB Database
resource cosmosDatabase 'Microsoft.DocumentDB/databaseAccounts/mongodbDatabases@2023-04-15' = {
  parent: cosmosAccount
  name: 'udo-search'
  properties: {
    resource: {
      id: 'udo-search'
    }
  }
}
```

### Deployment Script
```bash
#!/bin/bash

# Deploy infrastructure
az deployment group create \
  --resource-group $AZURE_RESOURCE_GROUP \
  --template-file infrastructure/bicep/main.bicep \
  --parameters appName=$APP_NAME environment=$ENVIRONMENT

# Get deployment outputs
FRONTEND_APP_NAME=$(az deployment group show \
  --resource-group $AZURE_RESOURCE_GROUP \
  --name main \
  --query properties.outputs.frontendAppName.value -o tsv)

BACKEND_APP_NAME=$(az deployment group show \
  --resource-group $AZURE_RESOURCE_GROUP \
  --name main \
  --query properties.outputs.backendAppName.value -o tsv)
```

## CI/CD Pipeline

### GitHub Actions Workflow
```yaml
name: Deploy to Azure

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v4
    
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18'
        cache: 'npm'
    
    - name: Install dependencies
      run: npm run install:all
    
    - name: Build applications
      run: npm run build
    
    - name: Azure Login
      uses: azure/login@v1
      with:
        creds: ${{ secrets.AZURE_CREDENTIALS }}
    
    - name: Deploy Infrastructure
      run: |
        az deployment group create \
          --resource-group ${{ secrets.AZURE_RESOURCE_GROUP }} \
          --template-file infrastructure/bicep/main.bicep \
          --parameters appName=udo-search environment=prod
    
    - name: Deploy Frontend
      uses: azure/webapps-deploy@v2
      with:
        app-name: ${{ secrets.FRONTEND_APP_NAME }}
        package: ./frontend/dist
    
    - name: Deploy Backend
      uses: azure/webapps-deploy@v2
      with:
        app-name: ${{ secrets.BACKEND_APP_NAME }}
        package: ./backend/dist
```

## Configuration Management

### Application Settings
Configure application settings for each App Service:

#### Frontend Settings
```json
{
  "VITE_API_URL": "https://udo-search-backend-prod.azurewebsites.net/api",
  "VITE_ENABLE_ANALYTICS": "true",
  "VITE_APP_VERSION": "1.0.0",
  "WEBSITE_NODE_DEFAULT_VERSION": "18-lts"
}
```

#### Backend Settings
```json
{
  "NODE_ENV": "production",
  "PORT": "3001",
  "DATABASE_URL": "@Microsoft.KeyVault(VaultName=udo-search-kv;SecretName=database-url)",
  "REDIS_URL": "@Microsoft.KeyVault(VaultName=udo-search-kv;SecretName=redis-url)",
  "JWT_SECRET": "@Microsoft.KeyVault(VaultName=udo-search-kv;SecretName=jwt-secret)",
  "AZURE_STORAGE_CONNECTION_STRING": "@Microsoft.KeyVault(VaultName=udo-search-kv;SecretName=storage-connection)",
  "WEBSITE_NODE_DEFAULT_VERSION": "18-lts"
}
```

### Azure Key Vault
Store sensitive configuration in Azure Key Vault:

```bash
# Create Key Vault
az keyvault create \
  --name udo-search-kv \
  --resource-group $AZURE_RESOURCE_GROUP \
  --location $AZURE_LOCATION

# Add secrets
az keyvault secret set --vault-name udo-search-kv --name database-url --value "$DATABASE_URL"
az keyvault secret set --vault-name udo-search-kv --name redis-url --value "$REDIS_URL"
az keyvault secret set --vault-name udo-search-kv --name jwt-secret --value "$JWT_SECRET"
```

## Database Migration

### Migration Scripts
```bash
#!/bin/bash
# scripts/deploy/migrate-database.sh

echo "Running database migrations..."

# Set connection string
export DATABASE_URL="mongodb://$COSMOS_ACCOUNT:$COSMOS_KEY@$COSMOS_ACCOUNT.mongo.cosmos.azure.com:10255/udo-search?ssl=true"

# Run migrations
cd backend
npm run db:migrate

# Seed initial data if needed
if [ "$SEED_DATA" = "true" ]; then
  npm run db:seed
fi

echo "Database migration completed"
```

### Index Creation
```javascript
// scripts/create-indexes.js
const { MongoClient } = require('mongodb');

async function createIndexes() {
  const client = new MongoClient(process.env.DATABASE_URL);
  await client.connect();
  
  const db = client.db('udo-search');
  
  // Create indexes for UDO collection
  await db.collection('udos').createIndex({ timestamp: -1 });
  await db.collection('udos').createIndex({ location: '2dsphere' });
  await db.collection('udos').createIndex({ category: 1, severity: 1 });
  await db.collection('udos').createIndex({ tags: 1 });
  await db.collection('udos').createIndex({ 'metadata.source': 1 });
  
  // Text index for search
  await db.collection('udos').createIndex({
    description: 'text',
    tags: 'text',
    'metadata.source': 'text'
  });
  
  await client.close();
}
```

## Monitoring and Logging

### Application Insights
Configure Application Insights for comprehensive monitoring:

```javascript
// backend/src/config/telemetry.ts
import { ApplicationInsights } from '@azure/monitor-opentelemetry-exporter';
import { NodeSDK } from '@opentelemetry/sdk-node';

const sdk = new NodeSDK({
  instrumentations: [
    // Add instrumentations
  ],
  traceExporter: new ApplicationInsights({
    connectionString: process.env.APPLICATIONINSIGHTS_CONNECTION_STRING
  })
});

sdk.start();
```

### Health Checks
```javascript
// backend/src/routes/health.ts
app.get('/health', async (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.APP_VERSION,
    checks: {
      database: await checkDatabaseHealth(),
      redis: await checkRedisHealth(),
      search: await checkSearchServiceHealth(),
      storage: await checkStorageHealth()
    }
  };
  
  const isHealthy = Object.values(health.checks)
    .every(check => check.status === 'healthy');
  
  res.status(isHealthy ? 200 : 503).json(health);
});
```

## Scaling and Performance

### Auto-scaling Configuration
```bicep
resource autoScaleSettings 'Microsoft.Insights/autoscalesettings@2022-10-01' = {
  name: '${appName}-autoscale-${environment}'
  location: location
  properties: {
    profiles: [
      {
        name: 'default'
        capacity: {
          minimum: '2'
          maximum: '10'
          default: '2'
        }
        rules: [
          {
            metricTrigger: {
              metricName: 'CpuPercentage'
              operator: 'GreaterThan'
              threshold: 70
              timeAggregation: 'Average'
              timeWindow: 'PT5M'
            }
            scaleAction: {
              direction: 'Increase'
              type: 'ChangeCount'
              value: '1'
              cooldown: 'PT10M'
            }
          }
        ]
      }
    ]
  }
}
```

### Content Delivery Network
```bicep
resource frontDoor 'Microsoft.Cdn/profiles@2021-06-01' = {
  name: '${appName}-fd-${environment}'
  location: 'Global'
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
}
```

## Security Configuration

### Network Security
```bicep
// Virtual Network for App Services
resource vnet 'Microsoft.Network/virtualNetworks@2023-04-01' = {
  name: '${appName}-vnet-${environment}'
  location: location
  properties: {
    addressSpace: {
      addressPrefixes: ['10.0.0.0/16']
    }
    subnets: [
      {
        name: 'app-subnet'
        properties: {
          addressPrefix: '10.0.1.0/24'
          delegations: [
            {
              name: 'Microsoft.Web/serverFarms'
              properties: {
                serviceName: 'Microsoft.Web/serverFarms'
              }
            }
          ]
        }
      }
    ]
  }
}
```

### SSL/TLS Configuration
```bash
# Bind custom domain and SSL certificate
az webapp config hostname add \
  --webapp-name $BACKEND_APP_NAME \
  --resource-group $AZURE_RESOURCE_GROUP \
  --hostname api.udo-search.com

az webapp config ssl bind \
  --certificate-thumbprint $CERT_THUMBPRINT \
  --ssl-type SNI \
  --webapp-name $BACKEND_APP_NAME \
  --resource-group $AZURE_RESOURCE_GROUP
```

## Disaster Recovery

### Backup Strategy
```bash
#!/bin/bash
# scripts/backup/create-backup.sh

# Database backup
az cosmosdb create-backup \
  --account-name $COSMOS_ACCOUNT \
  --resource-group $AZURE_RESOURCE_GROUP \
  --backup-name "backup-$(date +%Y%m%d-%H%M%S)"

# Storage backup
az storage blob copy start-batch \
  --source-container data \
  --destination-container backup-$(date +%Y%m%d) \
  --account-name $STORAGE_ACCOUNT
```

### Recovery Procedures
1. **Database Recovery**: Restore from Cosmos DB backup
2. **File Recovery**: Restore from Blob Storage backup
3. **Application Recovery**: Redeploy from Git repository
4. **Configuration Recovery**: Restore from Key Vault

## Troubleshooting

### Common Issues
1. **Application won't start**: Check application settings and logs
2. **Database connection fails**: Verify connection string and firewall rules
3. **Search not working**: Check Azure Cognitive Search service status
4. **File uploads fail**: Verify Blob Storage configuration

### Log Analysis
```bash
# Stream application logs
az webapp log tail \
  --name $BACKEND_APP_NAME \
  --resource-group $AZURE_RESOURCE_GROUP

# Download log files
az webapp log download \
  --name $BACKEND_APP_NAME \
  --resource-group $AZURE_RESOURCE_GROUP \
  --log-file app-logs.zip
```

## Performance Optimization

### CDN Configuration
- Enable compression for static assets
- Set appropriate cache headers
- Use Azure Front Door for global distribution

### Database Optimization
- Configure appropriate throughput levels
- Optimize query patterns
- Implement proper indexing strategy

### Application Optimization
- Enable compression in App Service
- Configure connection pooling
- Implement caching strategies

This deployment guide provides a comprehensive approach to deploying and managing the UDO Search Assistant in production environments on Azure.