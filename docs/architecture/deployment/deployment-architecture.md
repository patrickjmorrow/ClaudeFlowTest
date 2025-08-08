# Deployment Architecture and Infrastructure as Code

## Deployment Overview

### Multi-Environment Strategy

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRODUCTION ENVIRONMENT                       │
├─────────────────────────────────────────────────────────────────┤
│  Region: East US 2 (Primary), West US 2 (DR)                  │
│  ├── High Availability (99.9% SLA)                             │
│  ├── Auto-scaling Enabled                                      │
│  ├── Full Monitoring & Alerting                                │
│  ├── Backup & Disaster Recovery                                │
│  └── Security Hardening                                        │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    STAGING ENVIRONMENT                          │
├─────────────────────────────────────────────────────────────────┤
│  Region: Central US                                             │
│  ├── Production-like Configuration                              │
│  ├── Performance Testing                                       │
│  ├── Security Testing                                          │
│  ├── End-to-End Testing                                        │
│  └── User Acceptance Testing                                   │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                  DEVELOPMENT ENVIRONMENT                        │
├─────────────────────────────────────────────────────────────────┤
│  Region: East US                                                │
│  ├── Feature Development                                       │
│  ├── Integration Testing                                       │
│  ├── Basic Monitoring                                          │
│  ├── Lower SKUs for Cost                                       │
│  └── Developer Access                                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## Azure Infrastructure Architecture

### Resource Group Structure

```typescript
interface ResourceGroupStructure {
  naming: {
    convention: 'rg-{app}-{environment}-{region}';
    examples: {
      production: 'rg-udoassistant-prod-eastus2';
      staging: 'rg-udoassistant-stg-centralus';
      development: 'rg-udoassistant-dev-eastus';
    };
  };

  organization: {
    core: {
      name: 'rg-udoassistant-{env}-core';
      resources: [
        'key-vault',
        'application-insights',
        'log-analytics-workspace',
        'container-registry'
      ];
    };
    
    compute: {
      name: 'rg-udoassistant-{env}-compute';
      resources: [
        'app-service-plan',
        'app-services',
        'azure-functions',
        'container-instances'
      ];
    };
    
    data: {
      name: 'rg-udoassistant-{env}-data';
      resources: [
        'cosmosdb-account',
        'storage-accounts',
        'azure-ai-search',
        'redis-cache'
      ];
    };
    
    network: {
      name: 'rg-udoassistant-{env}-network';
      resources: [
        'virtual-network',
        'network-security-groups',
        'application-gateway',
        'private-endpoints'
      ];
    };
  };
}
```

### Infrastructure Components

```bicep
// Main infrastructure template
targetScope = 'subscription'

// Parameters
@description('Environment name')
@allowed(['dev', 'stg', 'prod'])
param environment string

@description('Primary Azure region')
param primaryRegion string = 'eastus2'

@description('Secondary Azure region for DR')
param secondaryRegion string = 'westus2'

@description('Application name')
param appName string = 'udoassistant'

// Variables
var commonTags = {
  Environment: environment
  Application: appName
  ManagedBy: 'bicep'
  CostCenter: 'IT-Operations'
}

var resourceNames = {
  core: 'rg-${appName}-${environment}-core'
  compute: 'rg-${appName}-${environment}-compute'
  data: 'rg-${appName}-${environment}-data'
  network: 'rg-${appName}-${environment}-network'
  monitoring: 'rg-${appName}-${environment}-monitoring'
}

// Resource Groups
resource coreResourceGroup 'Microsoft.Resources/resourceGroups@2021-04-01' = {
  name: resourceNames.core
  location: primaryRegion
  tags: commonTags
}

resource computeResourceGroup 'Microsoft.Resources/resourceGroups@2021-04-01' = {
  name: resourceNames.compute
  location: primaryRegion
  tags: commonTags
}

resource dataResourceGroup 'Microsoft.Resources/resourceGroups@2021-04-01' = {
  name: resourceNames.data
  location: primaryRegion
  tags: commonTags
}

resource networkResourceGroup 'Microsoft.Resources/resourceGroups@2021-04-01' = {
  name: resourceNames.network
  location: primaryRegion
  tags: commonTags
}

// Deploy core infrastructure
module coreInfrastructure 'modules/core.bicep' = {
  scope: coreResourceGroup
  name: 'coreInfrastructure'
  params: {
    environment: environment
    appName: appName
    location: primaryRegion
    tags: commonTags
  }
}

// Deploy compute infrastructure
module computeInfrastructure 'modules/compute.bicep' = {
  scope: computeResourceGroup
  name: 'computeInfrastructure'
  params: {
    environment: environment
    appName: appName
    location: primaryRegion
    tags: commonTags
    keyVaultName: coreInfrastructure.outputs.keyVaultName
  }
}

// Deploy data infrastructure
module dataInfrastructure 'modules/data.bicep' = {
  scope: dataResourceGroup
  name: 'dataInfrastructure'
  params: {
    environment: environment
    appName: appName
    location: primaryRegion
    secondaryLocation: secondaryRegion
    tags: commonTags
    keyVaultName: coreInfrastructure.outputs.keyVaultName
  }
}

// Deploy network infrastructure
module networkInfrastructure 'modules/network.bicep' = {
  scope: networkResourceGroup
  name: 'networkInfrastructure'
  params: {
    environment: environment
    appName: appName
    location: primaryRegion
    tags: commonTags
  }
}
```

---

## Core Services Module

```bicep
// modules/core.bicep
@description('Environment name')
param environment string

@description('Application name')
param appName string

@description('Azure region')
param location string

@description('Resource tags')
param tags object

// Key Vault
resource keyVault 'Microsoft.KeyVault/vaults@2023-02-01' = {
  name: 'kv-${appName}-${environment}'
  location: location
  tags: tags
  properties: {
    sku: {
      family: 'A'
      name: environment == 'prod' ? 'premium' : 'standard'
    }
    tenantId: subscription().tenantId
    enabledForDeployment: false
    enabledForTemplateDeployment: true
    enabledForDiskEncryption: false
    enableRbacAuthorization: true
    enablePurgeProtection: environment == 'prod'
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    networkAcls: {
      bypass: 'AzureServices'
      defaultAction: 'Deny'
      ipRules: []
      virtualNetworkRules: []
    }
  }
}

// Application Insights
resource applicationInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'ai-${appName}-${environment}'
  location: location
  tags: tags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logAnalyticsWorkspace.id
    IngestionMode: 'LogAnalytics'
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery: 'Enabled'
  }
}

// Log Analytics Workspace
resource logAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2022-10-01' = {
  name: 'law-${appName}-${environment}'
  location: location
  tags: tags
  properties: {
    sku: {
      name: environment == 'prod' ? 'PerGB2018' : 'Free'
    }
    retentionInDays: environment == 'prod' ? 365 : 30
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true
    }
    workspaceCapping: {
      dailyQuotaGb: environment == 'dev' ? 1 : -1
    }
  }
}

// Container Registry
resource containerRegistry 'Microsoft.ContainerRegistry/registries@2023-01-01-preview' = {
  name: 'cr${appName}${environment}'
  location: location
  tags: tags
  sku: {
    name: environment == 'prod' ? 'Premium' : 'Basic'
  }
  properties: {
    adminUserEnabled: false
    networkRuleSet: {
      defaultAction: 'Allow'
    }
    policies: {
      quarantinePolicy: {
        status: 'enabled'
      }
      trustPolicy: {
        type: 'Notary'
        status: environment == 'prod' ? 'enabled' : 'disabled'
      }
      retentionPolicy: {
        days: environment == 'prod' ? 365 : 30
        status: 'enabled'
      }
    }
  }
}

// Outputs
output keyVaultName string = keyVault.name
output keyVaultId string = keyVault.id
output applicationInsightsId string = applicationInsights.id
output applicationInsightsInstrumentationKey string = applicationInsights.properties.InstrumentationKey
output logAnalyticsWorkspaceId string = logAnalyticsWorkspace.id
output containerRegistryName string = containerRegistry.name
output containerRegistryLoginServer string = containerRegistry.properties.loginServer
```

---

## Compute Services Module

```bicep
// modules/compute.bicep
@description('Environment name')
param environment string

@description('Application name')
param appName string

@description('Azure region')
param location string

@description('Resource tags')
param tags object

@description('Key Vault name')
param keyVaultName string

// App Service Plan
resource appServicePlan 'Microsoft.Web/serverfarms@2022-09-01' = {
  name: 'asp-${appName}-${environment}'
  location: location
  tags: tags
  sku: {
    name: environment == 'prod' ? 'P2v3' : (environment == 'stg' ? 'S2' : 'B2')
    capacity: environment == 'prod' ? 3 : 1
  }
  kind: 'linux'
  properties: {
    reserved: true
    elasticScaleEnabled: environment == 'prod'
    maximumElasticWorkerCount: environment == 'prod' ? 10 : 3
  }
}

// Frontend App Service
resource frontendAppService 'Microsoft.Web/sites@2022-09-01' = {
  name: 'app-${appName}-frontend-${environment}'
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    clientAffinityEnabled: false
    siteConfig: {
      linuxFxVersion: 'NODE|18-lts'
      alwaysOn: environment != 'dev'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      http20Enabled: true
      webSocketsEnabled: true
      requestTracingEnabled: true
      httpLoggingEnabled: true
      detailedErrorLoggingEnabled: true
      appSettings: [
        {
          name: 'WEBSITE_NODE_DEFAULT_VERSION'
          value: '~18'
        }
        {
          name: 'NODE_ENV'
          value: environment
        }
        {
          name: 'APPINSIGHTS_INSTRUMENTATIONKEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=appinsights-key)'
        }
      ]
    }
  }
}

// API App Service
resource apiAppService 'Microsoft.Web/sites@2022-09-01' = {
  name: 'app-${appName}-api-${environment}'
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    clientAffinityEnabled: false
    siteConfig: {
      linuxFxVersion: 'NODE|18-lts'
      alwaysOn: environment != 'dev'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      http20Enabled: true
      webSocketsEnabled: true
      healthCheckPath: '/api/health'
      appSettings: [
        {
          name: 'WEBSITE_NODE_DEFAULT_VERSION'
          value: '~18'
        }
        {
          name: 'NODE_ENV'
          value: environment
        }
        {
          name: 'PORT'
          value: '8080'
        }
        {
          name: 'APPINSIGHTS_INSTRUMENTATIONKEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=appinsights-key)'
        }
        {
          name: 'COSMOSDB_CONNECTION_STRING'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=cosmosdb-connection-string)'
        }
        {
          name: 'OPENAI_API_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=openai-api-key)'
        }
        {
          name: 'JWT_SECRET'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=jwt-secret)'
        }
      ]
    }
  }
}

// Function App for background processing
resource functionApp 'Microsoft.Web/sites@2022-09-01' = {
  name: 'func-${appName}-${environment}'
  location: location
  tags: tags
  kind: 'functionapp,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|18'
      alwaysOn: environment != 'dev'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: [
        {
          name: 'AzureWebJobsStorage'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=storage-connection-string)'
        }
        {
          name: 'FUNCTIONS_EXTENSION_VERSION'
          value: '~4'
        }
        {
          name: 'FUNCTIONS_WORKER_RUNTIME'
          value: 'node'
        }
        {
          name: 'WEBSITE_NODE_DEFAULT_VERSION'
          value: '~18'
        }
        {
          name: 'APPINSIGHTS_INSTRUMENTATIONKEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=appinsights-key)'
        }
      ]
    }
  }
}

// Auto-scaling settings for production
resource autoScaleSettings 'Microsoft.Insights/autoscalesettings@2022-10-01' = if (environment == 'prod') {
  name: 'autoscale-${appName}-${environment}'
  location: location
  tags: tags
  properties: {
    profiles: [
      {
        name: 'defaultProfile'
        capacity: {
          minimum: '2'
          maximum: '10'
          default: '3'
        }
        rules: [
          {
            metricTrigger: {
              metricName: 'CpuPercentage'
              metricResourceUri: appServicePlan.id
              timeGrain: 'PT1M'
              statistic: 'Average'
              timeWindow: 'PT10M'
              timeAggregation: 'Average'
              operator: 'GreaterThan'
              threshold: 70
            }
            scaleAction: {
              direction: 'Increase'
              type: 'ChangeCount'
              value: '1'
              cooldown: 'PT5M'
            }
          }
          {
            metricTrigger: {
              metricName: 'CpuPercentage'
              metricResourceUri: appServicePlan.id
              timeGrain: 'PT1M'
              statistic: 'Average'
              timeWindow: 'PT15M'
              timeAggregation: 'Average'
              operator: 'LessThan'
              threshold: 30
            }
            scaleAction: {
              direction: 'Decrease'
              type: 'ChangeCount'
              value: '1'
              cooldown: 'PT10M'
            }
          }
        ]
      }
    ]
    enabled: true
    targetResourceUri: appServicePlan.id
  }
}

// Outputs
output frontendAppServiceName string = frontendAppService.name
output apiAppServiceName string = apiAppService.name
output functionAppName string = functionApp.name
output appServicePlanName string = appServicePlan.name
```

---

## Data Services Module

```bicep
// modules/data.bicep
@description('Environment name')
param environment string

@description('Application name')
param appName string

@description('Primary Azure region')
param location string

@description('Secondary Azure region')
param secondaryLocation string

@description('Resource tags')
param tags object

@description('Key Vault name')
param keyVaultName string

// CosmosDB Account
resource cosmosDbAccount 'Microsoft.DocumentDB/databaseAccounts@2023-04-15' = {
  name: 'cosmos-${appName}-${environment}'
  location: location
  tags: tags
  kind: 'GlobalDocumentDB'
  properties: {
    enableAutomaticFailover: environment == 'prod'
    enableMultipleWriteLocations: false
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
      maxIntervalInSeconds: 5
      maxStalenessPrefix: 100
    }
    locations: environment == 'prod' ? [
      {
        locationName: location
        failoverPriority: 0
      }
      {
        locationName: secondaryLocation
        failoverPriority: 1
      }
    ] : [
      {
        locationName: location
        failoverPriority: 0
      }
    ]
    databaseAccountOfferType: 'Standard'
    capabilities: [
      {
        name: 'EnableServerless'
      }
    ]
    backupPolicy: {
      type: environment == 'prod' ? 'Continuous' : 'Periodic'
      periodicModeProperties: environment != 'prod' ? {
        backupIntervalInMinutes: 240
        backupRetentionIntervalInHours: 720
        backupStorageRedundancy: 'Local'
      } : null
    }
  }
}

// CosmosDB Database
resource cosmosDatabase 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2023-04-15' = {
  parent: cosmosDbAccount
  name: appName
  properties: {
    resource: {
      id: appName
    }
    options: environment == 'prod' ? {
      autoscaleSettings: {
        maxThroughput: 4000
      }
    } : {}
  }
}

// Storage Account
resource storageAccount 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  name: 'st${appName}${environment}'
  location: location
  tags: tags
  sku: {
    name: environment == 'prod' ? 'Standard_GRS' : 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
    accessTier: 'Hot'
    encryption: {
      services: {
        blob: {
          enabled: true
        }
        file: {
          enabled: true
        }
      }
      keySource: 'Microsoft.Storage'
    }
    networkAcls: {
      defaultAction: 'Allow'
      bypass: 'AzureServices'
    }
  }
}

// Azure AI Search
resource searchService 'Microsoft.Search/searchServices@2023-11-01' = {
  name: 'search-${appName}-${environment}'
  location: location
  tags: tags
  sku: {
    name: environment == 'prod' ? 'standard' : 'basic'
  }
  properties: {
    replicaCount: environment == 'prod' ? 2 : 1
    partitionCount: environment == 'prod' ? 2 : 1
    hostingMode: 'default'
    publicNetworkAccess: 'enabled'
    networkRuleSet: {
      ipRules: []
    }
    encryptionWithCmk: {
      enforcement: 'Unspecified'
    }
    disableLocalAuth: false
    authOptions: {
      apiKeyOnly: {}
    }
  }
}

// Redis Cache
resource redisCache 'Microsoft.Cache/Redis@2023-04-01' = {
  name: 'redis-${appName}-${environment}'
  location: location
  tags: tags
  properties: {
    sku: {
      name: environment == 'prod' ? 'Premium' : 'Standard'
      family: environment == 'prod' ? 'P' : 'C'
      capacity: environment == 'prod' ? 1 : 1
    }
    enableNonSslPort: false
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled'
    redisConfiguration: {
      'maxmemory-policy': 'allkeys-lru'
    }
  }
}

// Outputs
output cosmosDbAccountName string = cosmosDbAccount.name
output cosmosDbDatabaseName string = cosmosDatabase.name
output storageAccountName string = storageAccount.name
output searchServiceName string = searchService.name
output redisCacheName string = redisCache.name
```

---

## CI/CD Pipeline Configuration

### GitHub Actions Workflow

```yaml
# .github/workflows/main.yml
name: Deploy UDO Assistant

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

env:
  AZURE_SUBSCRIPTION_ID: ${{ secrets.AZURE_SUBSCRIPTION_ID }}
  AZURE_TENANT_ID: ${{ secrets.AZURE_TENANT_ID }}
  AZURE_CLIENT_ID: ${{ secrets.AZURE_CLIENT_ID }}
  AZURE_CLIENT_SECRET: ${{ secrets.AZURE_CLIENT_SECRET }}

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '18'
          cache: 'npm'
      
      - name: Install dependencies
        run: |
          npm ci
          cd frontend && npm ci
          cd ../api && npm ci
      
      - name: Run tests
        run: |
          npm run test:unit
          npm run test:integration
          npm run lint
          npm run typecheck
      
      - name: Build frontend
        run: |
          cd frontend
          npm run build
      
      - name: Build API
        run: |
          cd api
          npm run build

  infrastructure:
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/develop'
    needs: test
    steps:
      - uses: actions/checkout@v4
      
      - name: Azure Login
        uses: azure/login@v1
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}
      
      - name: Determine environment
        id: env
        run: |
          if [[ "${{ github.ref }}" == "refs/heads/main" ]]; then
            echo "environment=prod" >> $GITHUB_OUTPUT
          else
            echo "environment=dev" >> $GITHUB_OUTPUT
          fi
      
      - name: Deploy Infrastructure
        uses: azure/arm-deploy@v1
        with:
          subscriptionId: ${{ env.AZURE_SUBSCRIPTION_ID }}
          scope: subscription
          template: ./infrastructure/main.bicep
          parameters: |
            environment=${{ steps.env.outputs.environment }}
            appName=udoassistant
          deploymentName: deploy-${{ github.run_number }}

  deploy:
    runs-on: ubuntu-latest
    needs: [test, infrastructure]
    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/develop'
    strategy:
      matrix:
        component: [frontend, api, functions]
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '18'
          cache: 'npm'
      
      - name: Determine environment
        id: env
        run: |
          if [[ "${{ github.ref }}" == "refs/heads/main" ]]; then
            echo "environment=prod" >> $GITHUB_OUTPUT
          else
            echo "environment=dev" >> $GITHUB_OUTPUT
          fi
      
      - name: Build ${{ matrix.component }}
        run: |
          cd ${{ matrix.component }}
          npm ci
          npm run build
      
      - name: Deploy to Azure
        uses: azure/webapps-deploy@v2
        with:
          app-name: app-udoassistant-${{ matrix.component }}-${{ steps.env.outputs.environment }}
          package: ./${{ matrix.component }}
          publish-profile: ${{ secrets[format('AZURE_WEBAPP_PUBLISH_PROFILE_{0}_{1}', matrix.component, steps.env.outputs.environment)] }}

  post-deployment:
    runs-on: ubuntu-latest
    needs: deploy
    steps:
      - name: Run health checks
        run: |
          echo "Running post-deployment health checks..."
          # Add health check scripts here
      
      - name: Warm up applications
        run: |
          echo "Warming up applications..."
          # Add application warm-up scripts here
      
      - name: Update monitoring dashboards
        run: |
          echo "Updating monitoring dashboards..."
          # Add monitoring setup scripts here
```

---

## Environment Configuration

### Environment-specific Parameters

```typescript
interface EnvironmentConfig {
  development: {
    azure: {
      resourceGroupPrefix: 'rg-udoassistant-dev';
      region: 'eastus';
      skus: {
        appServicePlan: 'B2';
        cosmosDb: 'serverless';
        searchService: 'basic';
        redisCache: 'C1';
      };
    };
    
    features: {
      authentication: 'local';
      monitoring: 'basic';
      backups: 'disabled';
      ssl: 'letsencrypt';
    };
    
    scaling: {
      autoScale: false;
      instances: 1;
    };
  };

  staging: {
    azure: {
      resourceGroupPrefix: 'rg-udoassistant-stg';
      region: 'centralus';
      skus: {
        appServicePlan: 'S2';
        cosmosDb: 'provisioned-400';
        searchService: 'basic';
        redisCache: 'C2';
      };
    };
    
    features: {
      authentication: 'azure-ad-b2c';
      monitoring: 'enhanced';
      backups: 'enabled';
      ssl: 'azure-managed';
    };
    
    scaling: {
      autoScale: false;
      instances: 2;
    };
  };

  production: {
    azure: {
      resourceGroupPrefix: 'rg-udoassistant-prod';
      primaryRegion: 'eastus2';
      secondaryRegion: 'westus2';
      skus: {
        appServicePlan: 'P2v3';
        cosmosDb: 'provisioned-4000';
        searchService: 'standard';
        redisCache: 'P1';
      };
    };
    
    features: {
      authentication: 'azure-ad-b2c';
      monitoring: 'full';
      backups: 'enabled';
      ssl: 'azure-managed';
      waf: 'enabled';
      privateEndpoints: 'enabled';
    };
    
    scaling: {
      autoScale: true;
      minInstances: 3;
      maxInstances: 10;
    };
  };
}
```

### Deployment Scripts

```bash
#!/bin/bash
# scripts/deploy.sh

set -e

ENVIRONMENT=${1:-dev}
SUBSCRIPTION_ID=${AZURE_SUBSCRIPTION_ID}
LOCATION=${AZURE_LOCATION:-eastus2}

echo "Deploying to environment: $ENVIRONMENT"
echo "Subscription: $SUBSCRIPTION_ID"
echo "Location: $LOCATION"

# Login to Azure (if not already logged in)
az account show &>/dev/null || az login

# Set subscription
az account set --subscription "$SUBSCRIPTION_ID"

# Deploy infrastructure
echo "Deploying infrastructure..."
az deployment sub create \
    --location "$LOCATION" \
    --template-file infrastructure/main.bicep \
    --parameters \
        environment="$ENVIRONMENT" \
        appName="udoassistant" \
        primaryRegion="$LOCATION" \
    --name "deploy-$(date +%Y%m%d-%H%M%S)"

echo "Infrastructure deployment complete!"

# Build and deploy applications
echo "Building applications..."
npm run build:frontend
npm run build:api
npm run build:functions

echo "Deploying applications..."
./scripts/deploy-apps.sh "$ENVIRONMENT"

echo "Deployment complete!"

# Run post-deployment checks
echo "Running health checks..."
./scripts/health-check.sh "$ENVIRONMENT"

echo "All deployments successful!"
```

This comprehensive deployment architecture provides a robust, scalable, and maintainable infrastructure foundation using Infrastructure as Code principles with Azure Bicep templates and automated CI/CD pipelines.