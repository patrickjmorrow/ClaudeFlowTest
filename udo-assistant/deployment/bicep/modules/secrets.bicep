// Key Vault secrets deployment

@description('Key Vault name')
param keyVaultName string

@description('Cosmos DB connection string')
@secure()
param cosmosConnectionString string

@description('Cosmos DB primary key')
@secure()
param cosmosKey string

@description('Storage account connection string')
@secure()
param storageConnectionString string

@description('Search service admin key')
@secure()
param searchServiceKey string

@description('Search service endpoint')
param searchServiceEndpoint string

// Reference to existing Key Vault
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

// Cosmos DB Connection String Secret
resource cosmosConnectionStringSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'cosmos-connection-string'
  properties: {
    value: cosmosConnectionString
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// Cosmos DB Key Secret
resource cosmosKeySecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'cosmos-key'
  properties: {
    value: cosmosKey
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// Storage Connection String Secret
resource storageConnectionStringSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'storage-connection-string'
  properties: {
    value: storageConnectionString
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// Search Service Key Secret
resource searchServiceKeySecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'search-api-key'
  properties: {
    value: searchServiceKey
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// Search Service Endpoint Secret
resource searchServiceEndpointSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'search-service-endpoint'
  properties: {
    value: searchServiceEndpoint
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// OpenAI API Key placeholder (to be set manually)
resource openaiApiKeySecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'openai-api-key'
  properties: {
    value: 'PLACEHOLDER_SET_MANUALLY'
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// JWT Secret for authentication
resource jwtSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'jwt-secret'
  properties: {
    value: uniqueString(resourceGroup().id, 'jwt-secret')
    contentType: 'text/plain'
    attributes: {
      enabled: true
    }
  }
}

// Outputs
output secretsCreated array = [
  'cosmos-connection-string'
  'cosmos-key'
  'storage-connection-string'
  'search-api-key'
  'search-service-endpoint'
  'openai-api-key'
  'jwt-secret'
]