@description('Main Bicep template for UDO Design Manual Assistant WebApp')

// Parameters
@description('The name of the workload that is being deployed. Up to 10 characters long.')
@minLength(2)
@maxLength(10)
param workloadName string = 'udo'

@description('The name of the environment (e.g. "dev", "test", "prod").')
@allowed(['dev', 'test', 'staging', 'prod'])
param environmentName string = 'dev'

@description('The location where the resources will be created.')
param location string = resourceGroup().location

@description('Optional. The tags to be assigned to the created resources.')
param tags object = {}

@description('The administrator login username for the PostgreSQL server.')
param dbAdminUsername string = 'udoadmin'

@description('The administrator login password for the PostgreSQL server.')
@secure()
param dbAdminPassword string

@description('OpenAI API key for the assistant functionality.')
@secure()
param openAiApiKey string

@description('The pricing tier for the App Service plan.')
@allowed(['F1', 'D1', 'B1', 'B2', 'B3', 'S1', 'S2', 'S3', 'P1', 'P2', 'P3', 'P1v2', 'P2v2', 'P3v2'])
param appServicePlanTier string = 'B1'

@description('Enable private endpoints for secure communication.')
param enablePrivateEndpoints bool = false

// Variables
var resourceToken = toLower(uniqueString(subscription().id, resourceGroup().id, location))
var prefix = '${workloadName}-${environmentName}'

var defaultTags = union({
  workload: workloadName
  environment: environmentName
  'deployed-by': 'bicep'
}, tags)

// Key Vault - Deploy first as other resources depend on it
module keyVault 'modules/key-vault.bicep' = {
  name: 'keyVault'
  params: {
    name: '${prefix}-kv-${resourceToken}'
    location: location
    tags: defaultTags
    enablePrivateEndpoint: enablePrivateEndpoints
    dbAdminPassword: dbAdminPassword
    openAiApiKey: openAiApiKey
  }
}

// Storage Account for documents and static assets
module storage 'modules/storage.bicep' = {
  name: 'storage'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
    enablePrivateEndpoint: enablePrivateEndpoints
  }
}

// CosmosDB for application data
module database 'modules/database.bicep' = {
  name: 'database'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
    enablePrivateEndpoint: enablePrivateEndpoints
  }
}

// Azure Cognitive Services (OpenAI and AI Search)
module cognitiveServices 'modules/cognitive-services.bicep' = {
  name: 'cognitiveServices'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
    enablePrivateEndpoint: enablePrivateEndpoints
    storageAccountId: storage.outputs.storageAccountId
  }
}

// Service Bus for async processing
module serviceBus 'modules/service-bus.bicep' = {
  name: 'serviceBus'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
  }
}

// Application Insights and monitoring
module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
  }
}

// Azure Functions for background processing
module functions 'modules/functions.bicep' = {
  name: 'functions'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
    storageAccountName: storage.outputs.storageAccountName
    applicationInsightsInstrumentationKey: monitoring.outputs.applicationInsightsInstrumentationKey
    applicationInsightsConnectionString: monitoring.outputs.applicationInsightsConnectionString
    keyVaultName: keyVault.outputs.keyVaultName
    serviceBusConnectionString: serviceBus.outputs.serviceBusConnectionString
    cognitiveSearchEndpoint: cognitiveServices.outputs.searchServiceEndpoint
    cognitiveSearchAdminKey: cognitiveServices.outputs.searchServiceAdminKey
  }
}

// App Service for web application
module appService 'modules/app-service.bicep' = {
  name: 'appService'
  params: {
    prefix: prefix
    location: location
    tags: defaultTags
    resourceToken: resourceToken
    appServicePlanTier: appServicePlanTier
    applicationInsightsInstrumentationKey: monitoring.outputs.applicationInsightsInstrumentationKey
    applicationInsightsConnectionString: monitoring.outputs.applicationInsightsConnectionString
    keyVaultName: keyVault.outputs.keyVaultName
    cosmosDbEndpoint: database.outputs.cosmosDbEndpoint
    storageAccountConnectionString: storage.outputs.storageConnectionString
    serviceBusConnectionString: serviceBus.outputs.serviceBusConnectionString
    openAiEndpoint: cognitiveServices.outputs.openAiEndpoint
    cognitiveSearchEndpoint: cognitiveServices.outputs.searchServiceEndpoint
  }
}

// Outputs
output resourceGroupName string = resourceGroup().name
output appServiceUrl string = appService.outputs.appServiceUrl
output storageAccountName string = storage.outputs.storageAccountName
output cosmosDbEndpoint string = database.outputs.cosmosDbEndpoint
output keyVaultName string = keyVault.outputs.keyVaultName
output functionAppName string = functions.outputs.functionAppName
output applicationInsightsName string = monitoring.outputs.applicationInsightsName
output searchServiceName string = cognitiveServices.outputs.searchServiceName
output openAiServiceName string = cognitiveServices.outputs.openAiServiceName