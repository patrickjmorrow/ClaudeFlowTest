// CosmosDB Account and Database for UDO Assistant

@description('CosmosDB account name')
param cosmosAccountName string

@description('Location for all resources')
param location string

@description('Resource tags')
param tags object = {}

@description('Database throughput (RU/s)')
param throughput int = 1000

@description('Enable automatic backup')
param enableBackup bool = true

@description('Consistency level')
param consistencyLevel string = 'Session'

// CosmosDB Account
resource cosmosAccount 'Microsoft.DocumentDB/databaseAccounts@2023-04-15' = {
  name: cosmosAccountName
  location: location
  tags: tags
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    consistencyPolicy: {
      defaultConsistencyLevel: consistencyLevel
    }
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
    capabilities: [
      {
        name: 'EnableServerless'
      }
    ]
    backupPolicy: enableBackup ? {
      type: 'Periodic'
      periodicModeProperties: {
        backupIntervalInMinutes: 240
        backupRetentionIntervalInHours: 720
        backupStorageRedundancy: 'Geo'
      }
    } : null
    isVirtualNetworkFilterEnabled: false
    enableAutomaticFailover: false
    enableMultipleWriteLocations: false
    enableFreeTier: false
    analyticalStorageConfiguration: {
      schemaType: 'WellDefined'
    }
  }
}

// Database
resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2023-04-15' = {
  parent: cosmosAccount
  name: 'udo-assistant'
  properties: {
    resource: {
      id: 'udo-assistant'
    }
    options: {
      throughput: throughput
    }
  }
}

// Municipalities Container
resource municipalitiesContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2023-04-15' = {
  parent: database
  name: 'municipalities'
  properties: {
    resource: {
      id: 'municipalities'
      partitionKey: {
        paths: ['/state']
        kind: 'Hash'
      }
      indexingPolicy: {
        indexingMode: 'Consistent'
        includedPaths: [
          {
            path: '/*'
          }
        ]
        excludedPaths: [
          {
            path: '/"_etag"/?'
          }
        ]
        compositeIndexes: [
          [
            {
              path: '/status'
              order: 'ascending'
            }
            {
              path: '/state'
              order: 'ascending'
            }
          ]
        ]
      }
      defaultTtl: -1
      uniqueKeyPolicy: {
        uniqueKeys: [
          {
            paths: ['/name', '/state']
          }
        ]
      }
    }
  }
}

// Documents Container
resource documentsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2023-04-15' = {
  parent: database
  name: 'documents'
  properties: {
    resource: {
      id: 'documents'
      partitionKey: {
        paths: ['/municipalityId']
        kind: 'Hash'
      }
      indexingPolicy: {
        indexingMode: 'Consistent'
        includedPaths: [
          {
            path: '/*'
          }
        ]
        excludedPaths: [
          {
            path: '/"_etag"/?'
          }
          {
            path: '/metadata/extractedText/?'
          }
        ]
        compositeIndexes: [
          [
            {
              path: '/status'
              order: 'ascending'
            }
            {
              path: '/createdAt'
              order: 'descending'
            }
          ]
        ]
      }
      defaultTtl: -1
    }
  }
}

// Requests Container
resource requestsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2023-04-15' = {
  parent: database
  name: 'requests'
  properties: {
    resource: {
      id: 'requests'
      partitionKey: {
        paths: ['/requestType']
        kind: 'Hash'
      }
      indexingPolicy: {
        indexingMode: 'Consistent'
        includedPaths: [
          {
            path: '/*'
          }
        ]
        excludedPaths: [
          {
            path: '/"_etag"/?'
          }
        ]
        compositeIndexes: [
          [
            {
              path: '/status'
              order: 'ascending'
            }
            {
              path: '/priority'
              order: 'ascending'
            }
            {
              path: '/createdAt'
              order: 'descending'
            }
          ]
        ]
      }
      defaultTtl: 2592000 // 30 days for completed requests
    }
  }
}

// Analytics Container
resource analyticsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2023-04-15' = {
  parent: database
  name: 'analytics'
  properties: {
    resource: {
      id: 'analytics'
      partitionKey: {
        paths: ['/date']
        kind: 'Hash'
      }
      indexingPolicy: {
        indexingMode: 'Consistent'
        includedPaths: [
          {
            path: '/*'
          }
        ]
        compositeIndexes: [
          [
            {
              path: '/date'
              order: 'descending'
            }
            {
              path: '/type'
              order: 'ascending'
            }
          ]
        ]
      }
      defaultTtl: 7776000 // 90 days
    }
  }
}

// Outputs
output cosmosAccountName string = cosmosAccount.name
output cosmosAccountId string = cosmosAccount.id
output connectionString string = cosmosAccount.listConnectionStrings().connectionStrings[0].connectionString
output primaryKey string = cosmosAccount.listKeys().primaryMasterKey
output databaseName string = database.name
output endpoint string = cosmosAccount.properties.documentEndpoint
output municipalitiesContainerName string = municipalitiesContainer.name
output documentsContainerName string = documentsContainer.name
output requestsContainerName string = requestsContainer.name
output analyticsContainerName string = analyticsContainer.name