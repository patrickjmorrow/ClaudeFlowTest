@description('Cosmos DB account name')
param accountName string

@description('Location for all resources')
param location string

@description('Environment name')
param environment string

@description('Tags for resources')
param tags object

@description('Database throughput')
param throughput int = 400

@description('Subnet ID for private endpoint')
param subnetId string

// Cosmos DB Account
resource cosmosDbAccount 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: accountName
  location: location
  tags: tags
  kind: 'MongoDB'
  properties: {
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
    }
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: environment == 'prod'
      }
    ]
    databaseAccountOfferType: 'Standard'
    enableAutomaticFailover: environment == 'prod'
    enableMultipleWriteLocations: false
    apiProperties: {
      serverVersion: '4.2'
    }
    capabilities: [
      {
        name: 'EnableMongo'
      }
      {
        name: 'DisableRateLimitingResponses'
      }
    ]
    backupPolicy: {
      type: environment == 'prod' ? 'Continuous' : 'Periodic'
      periodicModeProperties: environment != 'prod' ? {
        backupIntervalInMinutes: 240
        backupRetentionIntervalInHours: 8
      } : null
    }
    networkAcl: {
      defaultAction: 'Deny'
      virtualNetworkRules: []
      ipRules: []
    }
    publicNetworkAccess: 'Disabled'
    isVirtualNetworkFilterEnabled: true
    minimalTlsVersion: 'Tls12'
  }
}

// MongoDB Database
resource mongoDatabase 'Microsoft.DocumentDB/databaseAccounts/mongodbDatabases@2024-05-15' = {
  parent: cosmosDbAccount
  name: 'udo-search-db'
  properties: {
    resource: {
      id: 'udo-search-db'
    }
    options: environment == 'prod' ? {} : {
      throughput: throughput
    }
  }
}

// Collections
resource municipalitiesCollection 'Microsoft.DocumentDB/databaseAccounts/mongodbDatabases/collections@2024-05-15' = {
  parent: mongoDatabase
  name: 'municipalities'
  properties: {
    resource: {
      id: 'municipalities'
      shardKey: {
        _id: 'Hash'
      }
      indexes: [
        {
          key: {
            keys: ['name']
          }
        }
        {
          key: {
            keys: ['state']
          }
        }
      ]
    }
    options: environment == 'prod' ? {
      autoscaleSettings: {
        maxThroughput: 1000
      }
    } : {
      throughput: throughput
    }
  }
}

resource documentsCollection 'Microsoft.DocumentDB/databaseAccounts/mongodbDatabases/collections@2024-05-15' = {
  parent: mongoDatabase
  name: 'documents'
  properties: {
    resource: {
      id: 'documents'
      shardKey: {
        municipalityId: 'Hash'
      }
      indexes: [
        {
          key: {
            keys: ['municipalityId']
          }
        }
        {
          key: {
            keys: ['documentType']
          }
        }
        {
          key: {
            keys: ['uploadedAt']
          }
        }
      ]
    }
    options: environment == 'prod' ? {
      autoscaleSettings: {
        maxThroughput: 2000
      }
    } : {
      throughput: throughput
    }
  }
}

resource searchQueriesCollection 'Microsoft.DocumentDB/databaseAccounts/mongodbDatabases/collections@2024-05-15' = {
  parent: mongoDatabase
  name: 'searchQueries'
  properties: {
    resource: {
      id: 'searchQueries'
      shardKey: {
        municipalityId: 'Hash'
      }
      indexes: [
        {
          key: {
            keys: ['municipalityId']
          }
        }
        {
          key: {
            keys: ['timestamp']
          }
        }
        {
          key: {
            keys: ['userId']
          }
        }
      ]
    }
    options: environment == 'prod' ? {
      autoscaleSettings: {
        maxThroughput: 1000
      }
    } : {
      throughput: throughput
    }
  }
}

// Private Endpoint
resource cosmosPrivateEndpoint 'Microsoft.Network/privateEndpoints@2023-09-01' = {
  name: '${accountName}-pe'
  location: location
  tags: tags
  properties: {
    subnet: {
      id: subnetId
    }
    privateLinkServiceConnections: [
      {
        name: '${accountName}-pls'
        properties: {
          privateLinkServiceId: cosmosDbAccount.id
          groupIds: ['MongoDB']
        }
      }
    ]
  }
}

// Private DNS Zone
resource cosmosDnsZone 'Microsoft.Network/privateDnsZones@2020-06-01' = {
  name: 'privatelink.mongo.cosmos.azure.com'
  location: 'global'
  tags: tags
}

// Private DNS Zone Group
resource cosmosDnsZoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2023-09-01' = {
  parent: cosmosPrivateEndpoint
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'cosmos-config'
        properties: {
          privateDnsZoneId: cosmosDnsZone.id
        }
      }
    ]
  }
}

// Diagnostic settings
resource cosmosDbDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  scope: cosmosDbAccount
  name: 'default'
  properties: {
    logs: [
      {
        category: 'MongoRequests'
        enabled: true
        retentionPolicy: {
          enabled: true
          days: environment == 'prod' ? 90 : 30
        }
      }
      {
        category: 'QueryRuntimeStatistics'
        enabled: true
        retentionPolicy: {
          enabled: true
          days: environment == 'prod' ? 90 : 30
        }
      }
    ]
    metrics: [
      {
        category: 'Requests'
        enabled: true
        retentionPolicy: {
          enabled: true
          days: environment == 'prod' ? 90 : 30
        }
      }
    ]
  }
}

// Outputs
output documentEndpoint string = cosmosDbAccount.properties.documentEndpoint
output connectionString string = cosmosDbAccount.listConnectionStrings().connectionStrings[0].connectionString
output databaseName string = mongoDatabase.name
output accountId string = cosmosDbAccount.id
output accountName string = cosmosDbAccount.name
output privateEndpointId string = cosmosPrivateEndpoint.id