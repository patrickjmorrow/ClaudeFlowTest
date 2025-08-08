targetScope = 'subscription'

@description('The name prefix for all resources')
param resourcePrefix string

@description('The Azure region for all resources')
param location string = 'East US'

@description('Environment name (dev, staging, prod)')
@allowed(['dev', 'staging', 'prod'])
param environment string

@description('App Service Plan SKU')
param appServicePlanSku string = 'B1'

@description('Cosmos DB throughput')
param cosmosDbThroughput int = 400

@description('OpenAI model deployment name')
param openAiModelDeploymentName string = 'gpt-4'

@description('Enable Application Gateway')
param enableApplicationGateway bool = false

@description('Tags for all resources')
param tags object = {
  Environment: environment
  Project: 'UDO-Search-Assistant'
  CreatedBy: 'Bicep'
}

// Variables
var resourceGroupName = '${resourcePrefix}-${environment}-rg'
var keyVaultName = '${resourcePrefix}-${environment}-kv'
var appServicePlanName = '${resourcePrefix}-${environment}-asp'
var webAppName = '${resourcePrefix}-${environment}-web'
var functionAppName = '${resourcePrefix}-${environment}-func'
var cosmosDbAccountName = '${resourcePrefix}-${environment}-cosmos'
var searchServiceName = '${resourcePrefix}-${environment}-search'
var openAiAccountName = '${resourcePrefix}-${environment}-openai'
var storageAccountName = replace('${resourcePrefix}${environment}st', '-', '')
var applicationInsightsName = '${resourcePrefix}-${environment}-ai'
var logAnalyticsWorkspaceName = '${resourcePrefix}-${environment}-law'
var vnetName = '${resourcePrefix}-${environment}-vnet'

// Resource Group
resource resourceGroup 'Microsoft.Resources/resourceGroups@2023-07-01' = {
  name: resourceGroupName
  location: location
  tags: tags
}

// Virtual Network Module
module vnet './modules/networking.bicep' = {
  scope: resourceGroup
  name: 'vnet-deployment'
  params: {
    vnetName: vnetName
    location: location
    tags: tags
    environment: environment
  }
}

// Key Vault Module
module keyVault './modules/keyVault.bicep' = {
  scope: resourceGroup
  name: 'keyvault-deployment'
  params: {
    keyVaultName: keyVaultName
    location: location
    tags: tags
    environment: environment
  }
}

// Storage Account Module
module storage './modules/storage.bicep' = {
  scope: resourceGroup
  name: 'storage-deployment'
  params: {
    storageAccountName: storageAccountName
    location: location
    tags: tags
    environment: environment
  }
}

// Monitoring Module
module monitoring './modules/monitoring.bicep' = {
  scope: resourceGroup
  name: 'monitoring-deployment'
  params: {
    applicationInsightsName: applicationInsightsName
    logAnalyticsWorkspaceName: logAnalyticsWorkspaceName
    location: location
    tags: tags
    environment: environment
  }
}

// Cosmos DB Module
module cosmosDb './modules/cosmosDB.bicep' = {
  scope: resourceGroup
  name: 'cosmosdb-deployment'
  params: {
    accountName: cosmosDbAccountName
    location: location
    tags: tags
    throughput: cosmosDbThroughput
    environment: environment
    subnetId: vnet.outputs.privateEndpointSubnetId
  }
}

// Cognitive Search Module
module cognitiveSearch './modules/cognitiveSearch.bicep' = {
  scope: resourceGroup
  name: 'search-deployment'
  params: {
    searchServiceName: searchServiceName
    location: location
    tags: tags
    environment: environment
    subnetId: vnet.outputs.privateEndpointSubnetId
  }
}

// OpenAI Module
module openAi './modules/openAI.bicep' = {
  scope: resourceGroup
  name: 'openai-deployment'
  params: {
    accountName: openAiAccountName
    location: location
    tags: tags
    modelDeploymentName: openAiModelDeploymentName
    environment: environment
    subnetId: vnet.outputs.privateEndpointSubnetId
  }
}

// App Service Module
module appService './modules/appService.bicep' = {
  scope: resourceGroup
  name: 'appservice-deployment'
  params: {
    appServicePlanName: appServicePlanName
    webAppName: webAppName
    functionAppName: functionAppName
    location: location
    tags: tags
    sku: appServicePlanSku
    environment: environment
    applicationInsightsInstrumentationKey: monitoring.outputs.applicationInsightsInstrumentationKey
    applicationInsightsConnectionString: monitoring.outputs.applicationInsightsConnectionString
    keyVaultUri: keyVault.outputs.keyVaultUri
    subnetId: vnet.outputs.appServiceSubnetId
    storageAccountName: storage.outputs.storageAccountName
    storageAccountKey: storage.outputs.storageAccountKey
  }
}

// Application Gateway Module (optional)
module applicationGateway './modules/applicationGateway.bicep' = if (enableApplicationGateway) {
  scope: resourceGroup
  name: 'appgateway-deployment'
  params: {
    applicationGatewayName: '${resourcePrefix}-${environment}-agw'
    location: location
    tags: tags
    environment: environment
    subnetId: vnet.outputs.applicationGatewaySubnetId
    backendFqdn: appService.outputs.webAppDefaultHostName
  }
}

// Outputs
output resourceGroupName string = resourceGroup.name
output webAppUrl string = appService.outputs.webAppUrl
output functionAppUrl string = appService.outputs.functionAppUrl
output cosmosDbEndpoint string = cosmosDb.outputs.documentEndpoint
output searchServiceEndpoint string = cognitiveSearch.outputs.searchServiceEndpoint
output openAiEndpoint string = openAi.outputs.endpoint
output keyVaultUri string = keyVault.outputs.keyVaultUri
output storageAccountName string = storage.outputs.storageAccountName
output applicationInsightsInstrumentationKey string = monitoring.outputs.applicationInsightsInstrumentationKey