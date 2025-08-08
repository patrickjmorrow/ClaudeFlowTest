// Main Bicep template for UDO Assistant Azure infrastructure
// This template deploys a complete production-ready environment

@description('The name of the application')
param appName string = 'udo-assistant'

@description('Environment name (dev, staging, prod)')
param environmentName string = 'prod'

@description('Azure region for all resources')
param location string = resourceGroup().location

@description('SKU for App Service Plan')
param appServicePlanSku string = 'P1v2'

@description('Admin email for alerts')
param adminEmail string

@description('Database throughput (RU/s)')
param databaseThroughput int = 1000

@description('Enable monitoring and alerts')
param enableMonitoring bool = true

@description('Enable backup and disaster recovery')
param enableBackup bool = true

@description('Enable auto-scaling')
param enableAutoScale bool = true

// Variables
var uniqueString = substring(uniqueString(resourceGroup().id), 0, 6)
var resourceNamePrefix = '${appName}-${environmentName}-${uniqueString}'
var tags = {
  Application: appName
  Environment: environmentName
  ManagedBy: 'Bicep'
  CreatedDate: utcNow('yyyy-MM-dd')
}

// Storage Account for documents and static files
module storageModule 'modules/storage.bicep' = {
  name: 'storage-deployment'
  params: {
    storageAccountName: '${replace(resourceNamePrefix, '-', '')}stor'
    location: location
    tags: tags
    enableBackup: enableBackup
  }
}

// CosmosDB for application data
module cosmosModule 'modules/cosmos.bicep' = {
  name: 'cosmos-deployment'
  params: {
    cosmosAccountName: '${resourceNamePrefix}-cosmos'
    location: location
    tags: tags
    throughput: databaseThroughput
    enableBackup: enableBackup
  }
}

// Azure AI Search for document indexing
module searchModule 'modules/search.bicep' = {
  name: 'search-deployment'
  params: {
    searchServiceName: '${resourceNamePrefix}-search'
    location: location
    tags: tags
    sku: environmentName == 'prod' ? 'standard' : 'basic'
  }
}

// Application Insights and Log Analytics
module monitoringModule 'modules/monitoring.bicep' = if (enableMonitoring) {
  name: 'monitoring-deployment'
  params: {
    appInsightsName: '${resourceNamePrefix}-appinsights'
    logAnalyticsName: '${resourceNamePrefix}-logs'
    location: location
    tags: tags
    adminEmail: adminEmail
  }
}

// Key Vault for secrets management
module keyVaultModule 'modules/keyvault.bicep' = {
  name: 'keyvault-deployment'
  params: {
    keyVaultName: '${resourceNamePrefix}-kv'
    location: location
    tags: tags
    tenantId: tenant().tenantId
  }
}

// App Service Plan and Web App
module appServiceModule 'modules/appservice.bicep' = {
  name: 'appservice-deployment'
  params: {
    appServicePlanName: '${resourceNamePrefix}-asp'
    webAppName: '${resourceNamePrefix}-app'
    location: location
    tags: tags
    sku: appServicePlanSku
    enableAutoScale: enableAutoScale
    appInsightsConnectionString: enableMonitoring ? monitoringModule.outputs.appInsightsConnectionString : ''
    keyVaultName: keyVaultModule.outputs.keyVaultName
  }
}

// Container Registry for Docker images
module containerRegistryModule 'modules/container-registry.bicep' = {
  name: 'registry-deployment'
  params: {
    registryName: '${replace(resourceNamePrefix, '-', '')}acr'
    location: location
    tags: tags
    sku: environmentName == 'prod' ? 'Premium' : 'Basic'
  }
}

// CDN for static assets
module cdnModule 'modules/cdn.bicep' = {
  name: 'cdn-deployment'
  params: {
    cdnProfileName: '${resourceNamePrefix}-cdn'
    cdnEndpointName: '${resourceNamePrefix}-endpoint'
    location: 'global'
    tags: tags
    originHostName: appServiceModule.outputs.webAppHostName
    storageOriginHostName: storageModule.outputs.primaryWebEndpoint
  }
}

// API Management for external APIs
module apimModule 'modules/apim.bicep' = if (environmentName == 'prod') {
  name: 'apim-deployment'
  params: {
    apimServiceName: '${resourceNamePrefix}-apim'
    location: location
    tags: tags
    publisherEmail: adminEmail
    backendUrl: 'https://${appServiceModule.outputs.webAppHostName}'
  }
}

// Set secrets in Key Vault
module secretsModule 'modules/secrets.bicep' = {
  name: 'secrets-deployment'
  dependsOn: [
    keyVaultModule
    cosmosModule
    storageModule
    searchModule
  ]
  params: {
    keyVaultName: keyVaultModule.outputs.keyVaultName
    cosmosConnectionString: cosmosModule.outputs.connectionString
    cosmosKey: cosmosModule.outputs.primaryKey
    storageConnectionString: storageModule.outputs.connectionString
    searchServiceKey: searchModule.outputs.adminKey
    searchServiceEndpoint: searchModule.outputs.searchServiceEndpoint
  }
}

// Outputs
output resourceGroupName string = resourceGroup().name
output webAppName string = appServiceModule.outputs.webAppName
output webAppUrl string = appServiceModule.outputs.webAppUrl
output keyVaultName string = keyVaultModule.outputs.keyVaultName
output storageAccountName string = storageModule.outputs.storageAccountName
output cosmosAccountName string = cosmosModule.outputs.cosmosAccountName
output searchServiceName string = searchModule.outputs.searchServiceName
output containerRegistryName string = containerRegistryModule.outputs.registryName
output cdnEndpointUrl string = cdnModule.outputs.cdnEndpointUrl
output appInsightsInstrumentationKey string = enableMonitoring ? monitoringModule.outputs.appInsightsInstrumentationKey : ''
output deploymentTimestamp string = utcNow()

// Resource tags for governance
output resourceTags object = tags