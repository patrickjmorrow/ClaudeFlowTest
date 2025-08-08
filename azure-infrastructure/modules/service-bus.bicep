@description('Service Bus module for async processing queues')

// Parameters
param prefix string
param location string
param tags object = {}
param resourceToken string

// Variables
var serviceBusNamespaceName = '${prefix}-sb-${resourceToken}'

// Service Bus Namespace
resource serviceBusNamespace 'Microsoft.ServiceBus/namespaces@2022-10-01-preview' = {
  name: serviceBusNamespaceName
  location: location
  tags: tags
  sku: {
    name: 'Standard'
    tier: 'Standard'
  }
  properties: {
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled'
    disableLocalAuth: false
    zoneRedundant: false
  }
}

// Queue for document processing requests
resource documentProcessingQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'document-processing'
  properties: {
    maxSizeInMegabytes: 1024
    requiresDuplicateDetection: false
    requiresSession: false
    defaultMessageTimeToLive: 'P1D' // 1 day
    deadLetteringOnMessageExpiration: true
    enableBatchedOperations: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    maxDeliveryCount: 3
    status: 'Active'
    enablePartitioning: false
    enableExpress: false
  }
}

// Queue for search index updates
resource searchIndexUpdateQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'search-index-update'
  properties: {
    maxSizeInMegabytes: 1024
    requiresDuplicateDetection: true
    requiresSession: false
    defaultMessageTimeToLive: 'P1D'
    deadLetteringOnMessageExpiration: true
    enableBatchedOperations: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    maxDeliveryCount: 5
    status: 'Active'
    enablePartitioning: false
    enableExpress: false
  }
}

// Queue for notification processing
resource notificationQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'notifications'
  properties: {
    maxSizeInMegabytes: 1024
    requiresDuplicateDetection: false
    requiresSession: false
    defaultMessageTimeToLive: 'PT1H' // 1 hour
    deadLetteringOnMessageExpiration: true
    enableBatchedOperations: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    maxDeliveryCount: 3
    status: 'Active'
    enablePartitioning: false
    enableExpress: false
  }
}

// Topic for system events
resource systemEventsTopic 'Microsoft.ServiceBus/namespaces/topics@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'system-events'
  properties: {
    maxSizeInMegabytes: 1024
    requiresDuplicateDetection: false
    defaultMessageTimeToLive: 'P1D'
    enableBatchedOperations: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    enablePartitioning: false
    enableExpress: false
    supportOrdering: true
    status: 'Active'
  }
}

// Subscription for audit logging
resource auditLogSubscription 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2022-10-01-preview' = {
  parent: systemEventsTopic
  name: 'audit-logs'
  properties: {
    maxDeliveryCount: 3
    defaultMessageTimeToLive: 'P1D'
    deadLetteringOnFilterEvaluationExceptions: true
    deadLetteringOnMessageExpiration: true
    enableBatchedOperations: true
    requiresSession: false
    status: 'Active'
  }
}

// Subscription for analytics
resource analyticsSubscription 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2022-10-01-preview' = {
  parent: systemEventsTopic
  name: 'analytics'
  properties: {
    maxDeliveryCount: 5
    defaultMessageTimeToLive: 'P1D'
    deadLetteringOnFilterEvaluationExceptions: true
    deadLetteringOnMessageExpiration: true
    enableBatchedOperations: true
    requiresSession: false
    status: 'Active'
  }
}

// Authorization rule for sending messages
resource serviceBusSendRule 'Microsoft.ServiceBus/namespaces/authorizationRules@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'SendRule'
  properties: {
    rights: [
      'Send'
    ]
  }
}

// Authorization rule for listening to messages
resource serviceBusListenRule 'Microsoft.ServiceBus/namespaces/authorizationRules@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'ListenRule'
  properties: {
    rights: [
      'Listen'
    ]
  }
}

// Authorization rule for full access (used by functions)
resource serviceBusManageRule 'Microsoft.ServiceBus/namespaces/authorizationRules@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'RootManageSharedAccessKey'
  properties: {
    rights: [
      'Manage'
      'Send'
      'Listen'
    ]
  }
}

// Outputs
output serviceBusNamespaceId string = serviceBusNamespace.id
output serviceBusNamespaceName string = serviceBusNamespace.name
output serviceBusConnectionString string = serviceBusManageRule.listKeys().primaryConnectionString
output documentProcessingQueueName string = documentProcessingQueue.name
output searchIndexUpdateQueueName string = searchIndexUpdateQueue.name
output notificationQueueName string = notificationQueue.name
output systemEventsTopicName string = systemEventsTopic.name