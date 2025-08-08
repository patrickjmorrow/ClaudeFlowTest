// Azure AI Search Service for document indexing

@description('Search service name')
param searchServiceName string

@description('Location for all resources')
param location string

@description('Resource tags')
param tags object = {}

@description('Search service SKU')
param sku string = 'standard'

@description('Number of replicas')
param replicaCount int = 1

@description('Number of partitions')
param partitionCount int = 1

// Azure AI Search Service
resource searchService 'Microsoft.Search/searchServices@2023-11-01' = {
  name: searchServiceName
  location: location
  tags: tags
  sku: {
    name: sku
  }
  properties: {
    replicaCount: replicaCount
    partitionCount: partitionCount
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
    semanticSearch: sku == 'standard' ? 'standard' : 'disabled'
  }
}

// Outputs
output searchServiceName string = searchService.name
output searchServiceId string = searchService.id
output searchServiceEndpoint string = 'https://${searchService.name}.search.windows.net'
output adminKey string = searchService.listAdminKeys().primaryKey
output queryKey string = searchService.listQueryKeys().value[0].key
output searchServiceHostName string = '${searchService.name}.search.windows.net'