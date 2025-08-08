@description('Cognitive Services module for OpenAI and AI Search')

// Parameters
param prefix string
param location string
param tags object = {}
param resourceToken string
param enablePrivateEndpoint bool = false
param storageAccountId string

// Variables
var openAiName = '${prefix}-openai-${resourceToken}'
var searchServiceName = '${prefix}-search-${resourceToken}'
var formRecognizerName = '${prefix}-formrec-${resourceToken}'

// Azure OpenAI Service
resource openAiService 'Microsoft.CognitiveServices/accounts@2023-10-01-preview' = {
  name: openAiName
  location: location
  tags: tags
  kind: 'OpenAI'
  sku: {
    name: 'S0'
  }
  properties: {
    customSubDomainName: openAiName
    networkAcls: {
      defaultAction: enablePrivateEndpoint ? 'Deny' : 'Allow'
    }
    publicNetworkAccess: enablePrivateEndpoint ? 'Disabled' : 'Enabled'
  }
}

// GPT-4 deployment
resource gpt4Deployment 'Microsoft.CognitiveServices/accounts/deployments@2023-10-01-preview' = {
  parent: openAiService
  name: 'gpt-4'
  properties: {
    model: {
      format: 'OpenAI'
      name: 'gpt-4'
      version: '0613'
    }
    raiPolicyName: 'Microsoft.Default'
  }
  sku: {
    name: 'Standard'
    capacity: 10
  }
}

// GPT-3.5-turbo deployment
resource gpt35TurboDeployment 'Microsoft.CognitiveServices/accounts/deployments@2023-10-01-preview' = {
  parent: openAiService
  name: 'gpt-35-turbo'
  properties: {
    model: {
      format: 'OpenAI'
      name: 'gpt-35-turbo'
      version: '0613'
    }
    raiPolicyName: 'Microsoft.Default'
  }
  sku: {
    name: 'Standard'
    capacity: 120
  }
  dependsOn: [
    gpt4Deployment
  ]
}

// Text Embedding deployment
resource textEmbeddingDeployment 'Microsoft.CognitiveServices/accounts/deployments@2023-10-01-preview' = {
  parent: openAiService
  name: 'text-embedding-ada-002'
  properties: {
    model: {
      format: 'OpenAI'
      name: 'text-embedding-ada-002'
      version: '2'
    }
    raiPolicyName: 'Microsoft.Default'
  }
  sku: {
    name: 'Standard'
    capacity: 120
  }
  dependsOn: [
    gpt35TurboDeployment
  ]
}

// Azure AI Search Service
resource searchService 'Microsoft.Search/searchServices@2023-11-01' = {
  name: searchServiceName
  location: location
  tags: tags
  sku: {
    name: 'standard'
  }
  properties: {
    replicaCount: 1
    partitionCount: 1
    hostingMode: 'default'
    publicNetworkAccess: enablePrivateEndpoint ? 'disabled' : 'enabled'
    networkRuleSet: {
      ipRules: []
    }
  }
}

// Form Recognizer for document processing
resource formRecognizer 'Microsoft.CognitiveServices/accounts@2023-10-01-preview' = {
  name: formRecognizerName
  location: location
  tags: tags
  kind: 'FormRecognizer'
  sku: {
    name: 'S0'
  }
  properties: {
    customSubDomainName: formRecognizerName
    networkAcls: {
      defaultAction: enablePrivateEndpoint ? 'Deny' : 'Allow'
    }
    publicNetworkAccess: enablePrivateEndpoint ? 'Disabled' : 'Enabled'
  }
}

// Private endpoints (if enabled)
resource openAiPrivateEndpoint 'Microsoft.Network/privateEndpoints@2023-09-01' = if (enablePrivateEndpoint) {
  name: '${openAiName}-pe'
  location: location
  tags: tags
  properties: {
    subnet: {
      id: '/subscriptions/${subscription().subscriptionId}/resourceGroups/${resourceGroup().name}/providers/Microsoft.Network/virtualNetworks/${prefix}-vnet/subnets/private-endpoints'
    }
    privateLinkServiceConnections: [
      {
        name: 'openai-connection'
        properties: {
          privateLinkServiceId: openAiService.id
          groupIds: [
            'account'
          ]
        }
      }
    ]
  }
}

resource searchPrivateEndpoint 'Microsoft.Network/privateEndpoints@2023-09-01' = if (enablePrivateEndpoint) {
  name: '${searchServiceName}-pe'
  location: location
  tags: tags
  properties: {
    subnet: {
      id: '/subscriptions/${subscription().subscriptionId}/resourceGroups/${resourceGroup().name}/providers/Microsoft.Network/virtualNetworks/${prefix}-vnet/subnets/private-endpoints'
    }
    privateLinkServiceConnections: [
      {
        name: 'search-connection'
        properties: {
          privateLinkServiceId: searchService.id
          groupIds: [
            'searchService'
          ]
        }
      }
    ]
  }
}

// Create search indexes and data sources via deployment script (post-deployment)
resource searchIndexCreationScript 'Microsoft.Resources/deploymentScripts@2023-08-01' = {
  name: '${searchServiceName}-index-setup'
  location: location
  tags: tags
  kind: 'AzurePowerShell'
  properties: {
    azPowerShellVersion: '9.7'
    timeout: 'PT30M'
    arguments: '-searchServiceName "${searchService.name}" -searchServiceKey "${searchService.listAdminKeys().primaryKey}" -storageConnectionString "${listConnectionString(storageAccountId, '2023-01-01').connectionStrings[0].connectionString}"'
    scriptContent: loadTextContent('../scripts/setup-search-index.ps1')
    cleanupPreference: 'OnSuccess'
    retentionInterval: 'P1D'
  }
}

// Outputs
output openAiServiceId string = openAiService.id
output openAiServiceName string = openAiService.name
output openAiEndpoint string = openAiService.properties.endpoint
output openAiApiKey string = openAiService.listKeys().key1
output searchServiceId string = searchService.id
output searchServiceName string = searchService.name
output searchServiceEndpoint string = 'https://${searchService.name}.search.windows.net'
output searchServiceAdminKey string = searchService.listAdminKeys().primaryKey
output formRecognizerEndpoint string = formRecognizer.properties.endpoint
output formRecognizerApiKey string = formRecognizer.listKeys().key1