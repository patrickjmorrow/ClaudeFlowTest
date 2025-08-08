@description('Azure Functions module for background document processing')

// Parameters
param prefix string
param location string
param tags object = {}
param resourceToken string
param storageAccountName string
param applicationInsightsInstrumentationKey string
param applicationInsightsConnectionString string
param keyVaultName string
param serviceBusConnectionString string
param cognitiveSearchEndpoint string
param cognitiveSearchAdminKey string

// Variables
var functionAppName = '${prefix}-func-${resourceToken}'
var hostingPlanName = '${prefix}-func-plan-${resourceToken}'

// Consumption Plan for Functions
resource hostingPlan 'Microsoft.Web/serverfarms@2023-01-01' = {
  name: hostingPlanName
  location: location
  tags: tags
  sku: {
    name: 'Y1'
    tier: 'Dynamic'
  }
  properties: {
    reserved: true // Linux
  }
}

// Function App
resource functionApp 'Microsoft.Web/sites@2023-01-01' = {
  name: functionAppName
  location: location
  tags: tags
  kind: 'functionapp,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: hostingPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|18'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      scmMinTlsVersion: '1.2'
      http20Enabled: true
      use32BitWorkerProcess: false
      functionAppScaleLimit: 10
      appSettings: [
        {
          name: 'AzureWebJobsStorage'
          value: 'DefaultEndpointsProtocol=https;AccountName=${storageAccountName};AccountKey=${listKeys(resourceId('Microsoft.Storage/storageAccounts', storageAccountName), '2023-01-01').keys[0].value};EndpointSuffix=core.windows.net'
        }
        {
          name: 'WEBSITE_CONTENTAZUREFILECONNECTIONSTRING'
          value: 'DefaultEndpointsProtocol=https;AccountName=${storageAccountName};AccountKey=${listKeys(resourceId('Microsoft.Storage/storageAccounts', storageAccountName), '2023-01-01').keys[0].value};EndpointSuffix=core.windows.net'
        }
        {
          name: 'WEBSITE_CONTENTSHARE'
          value: toLower(functionAppName)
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
          value: applicationInsightsInstrumentationKey
        }
        {
          name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
          value: applicationInsightsConnectionString
        }
        {
          name: 'KEY_VAULT_NAME'
          value: keyVaultName
        }
        {
          name: 'SERVICE_BUS_CONNECTION_STRING'
          value: serviceBusConnectionString
        }
        {
          name: 'COGNITIVE_SEARCH_ENDPOINT'
          value: cognitiveSearchEndpoint
        }
        {
          name: 'COGNITIVE_SEARCH_ADMIN_KEY'
          value: cognitiveSearchAdminKey
        }
        {
          name: 'NODE_ENV'
          value: 'production'
        }
        {
          name: 'WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED'
          value: '1'
        }
        {
          name: 'WEBSITE_ENABLE_SYNC_UPDATE_SITE'
          value: '1'
        }
      ]
      cors: {
        allowedOrigins: ['*']
        supportCredentials: false
      }
    }
  }
}

// Get reference to Key Vault for access policy
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

// Grant Function App access to Key Vault
resource keyVaultAccessPolicy 'Microsoft.KeyVault/vaults/accessPolicies@2023-07-01' = {
  parent: keyVault
  name: 'add'
  properties: {
    accessPolicies: [
      {
        tenantId: functionApp.identity.tenantId
        objectId: functionApp.identity.principalId
        permissions: {
          secrets: [
            'get'
            'list'
          ]
        }
      }
    ]
  }
}

// Deploy function code via deployment package
resource functionDeployment 'Microsoft.Web/sites/extensions@2023-01-01' = {
  parent: functionApp
  name: 'MSDeploy'
  properties: {
    packageUri: 'https://github.com/Azure-Samples/azure-functions-samples-javascript/releases/download/v1.0.0/function-app-sample.zip'
    dbType: 'None'
    connectionString: ''
    setParameters: {}
  }
}

// Application settings for document processing functions
resource functionAppSettings 'Microsoft.Web/sites/config@2023-01-01' = {
  parent: functionApp
  name: 'appsettings'
  properties: {
    // Storage settings
    AzureWebJobsStorage: 'DefaultEndpointsProtocol=https;AccountName=${storageAccountName};AccountKey=${listKeys(resourceId('Microsoft.Storage/storageAccounts', storageAccountName), '2023-01-01').keys[0].value};EndpointSuffix=core.windows.net'
    WEBSITE_CONTENTAZUREFILECONNECTIONSTRING: 'DefaultEndpointsProtocol=https;AccountName=${storageAccountName};AccountKey=${listKeys(resourceId('Microsoft.Storage/storageAccounts', storageAccountName), '2023-01-01').keys[0].value};EndpointSuffix=core.windows.net'
    WEBSITE_CONTENTSHARE: toLower(functionAppName)
    
    // Function runtime settings
    FUNCTIONS_EXTENSION_VERSION: '~4'
    FUNCTIONS_WORKER_RUNTIME: 'node'
    WEBSITE_NODE_DEFAULT_VERSION: '~18'
    
    // Application Insights
    APPINSIGHTS_INSTRUMENTATIONKEY: applicationInsightsInstrumentationKey
    APPLICATIONINSIGHTS_CONNECTION_STRING: applicationInsightsConnectionString
    
    // Service integrations
    KEY_VAULT_NAME: keyVaultName
    SERVICE_BUS_CONNECTION_STRING: serviceBusConnectionString
    COGNITIVE_SEARCH_ENDPOINT: cognitiveSearchEndpoint
    COGNITIVE_SEARCH_ADMIN_KEY: cognitiveSearchAdminKey
    
    // Document processing settings
    DOCUMENT_CONTAINER_NAME: 'documents'
    PROCESSED_CONTAINER_NAME: 'processed-documents'
    MAX_DOCUMENT_SIZE_MB: '50'
    SUPPORTED_FILE_TYPES: 'pdf,docx,txt,md'
    
    // AI settings
    OPENAI_MAX_TOKENS: '4000'
    EMBEDDING_BATCH_SIZE: '100'
    SEARCH_TOP_K: '10'
    
    // Environment
    NODE_ENV: 'production'
    WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED: '1'
    WEBSITE_ENABLE_SYNC_UPDATE_SITE: '1'
  }
}

// Health check endpoint configuration
resource functionHealthCheck 'Microsoft.Web/sites/config@2023-01-01' = {
  parent: functionApp
  name: 'web'
  properties: {
    healthCheckPath: '/api/health'
    numberOfWorkers: 1
    netFrameworkVersion: 'v6.0'
    phpVersion: 'OFF'
    pythonVersion: 'OFF'
    nodeVersion: '~18'
    powerShellVersion: '~7'
    linuxFxVersion: 'NODE|18'
    requestTracingEnabled: true
    requestTracingExpirationTime: '9999-12-31T23:59:00Z'
    remoteDebuggingEnabled: false
    httpLoggingEnabled: true
    logsDirectorySizeLimit: 100
    detailedErrorLoggingEnabled: true
    publishingUsername: '$${functionAppName}'
    scmType: 'None'
    use32BitWorkerProcess: false
    webSocketsEnabled: false
    alwaysOn: false
    managedPipelineMode: 'Integrated'
    virtualApplications: [
      {
        virtualPath: '/'
        physicalPath: 'site\\wwwroot'
        preloadEnabled: false
      }
    ]
    loadBalancing: 'LeastRequests'
    autoHealEnabled: false
    vnetName: ''
    cors: {
      allowedOrigins: [
        '*'
      ]
      supportCredentials: false
    }
    localMySqlEnabled: false
    ipSecurityRestrictions: [
      {
        ipAddress: 'Any'
        action: 'Allow'
        priority: 1
        name: 'Allow all'
        description: 'Allow all access'
      }
    ]
    scmIpSecurityRestrictions: [
      {
        ipAddress: 'Any'
        action: 'Allow'
        priority: 1
        name: 'Allow all'
        description: 'Allow all access'
      }
    ]
    scmIpSecurityRestrictionsUseMain: false
    http20Enabled: true
    minTlsVersion: '1.2'
    ftpsState: 'Disabled'
    preWarmedInstanceCount: 0
    functionAppScaleLimit: 10
    functionsRuntimeScaleMonitoringEnabled: false
  }
}

// Outputs
output functionAppId string = functionApp.id
output functionAppName string = functionApp.name
output functionAppUrl string = 'https://${functionApp.properties.defaultHostName}'
output functionAppPrincipalId string = functionApp.identity.principalId
output hostingPlanId string = hostingPlan.id