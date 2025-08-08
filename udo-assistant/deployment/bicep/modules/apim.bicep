// Azure API Management for external API exposure

@description('API Management service name')
param apimServiceName string

@description('Location for all resources')
param location string

@description('Resource tags')
param tags object = {}

@description('Publisher email')
param publisherEmail string

@description('Backend URL')
param backendUrl string

@description('API Management SKU')
param sku string = 'Developer'

@description('Capacity')
param capacity int = 1

// API Management Service
resource apimService 'Microsoft.ApiManagement/service@2023-05-01-preview' = {
  name: apimServiceName
  location: location
  tags: tags
  sku: {
    name: sku
    capacity: capacity
  }
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    publisherName: 'UDO Assistant'
    publisherEmail: publisherEmail
    notificationSenderEmail: publisherEmail
    hostnameConfigurations: [
      {
        type: 'Proxy'
        hostName: '${apimServiceName}.azure-api.net'
        negotiateClientCertificate: false
        defaultSslBinding: true
        certificateSource: 'BuiltIn'
      }
    ]
    customProperties: {
      'Microsoft.WindowsAzure.ApiManagement.Gateway.Security.Protocols.Tls11': 'false'
      'Microsoft.WindowsAzure.ApiManagement.Gateway.Security.Protocols.Tls10': 'false'
      'Microsoft.WindowsAzure.ApiManagement.Gateway.Security.Backend.Protocols.Tls11': 'false'
      'Microsoft.WindowsAzure.ApiManagement.Gateway.Security.Backend.Protocols.Tls10': 'false'
      'Microsoft.WindowsAzure.ApiManagement.Gateway.Security.Backend.Protocols.Ssl30': 'false'
      'Microsoft.WindowsAzure.ApiManagement.Gateway.Protocols.Server.Http2': 'false'
    }
    virtualNetworkType: 'None'
    disableGateway: false
    apiVersionConstraint: {
      minApiVersion: '2019-01-01'
    }
    restore: false
    publicNetworkAccess: 'Enabled'
  }
}

// Backend for UDO Assistant API
resource backend 'Microsoft.ApiManagement/service/backends@2023-05-01-preview' = {
  parent: apimService
  name: 'udo-assistant-backend'
  properties: {
    description: 'UDO Assistant Backend'
    url: backendUrl
    protocol: 'http'
    properties: {
      serviceFabricCluster: null
    }
  }
}

// API for UDO Assistant
resource api 'Microsoft.ApiManagement/service/apis@2023-05-01-preview' = {
  parent: apimService
  name: 'udo-assistant-api'
  properties: {
    displayName: 'UDO Assistant API'
    description: 'API for UDO and Design Manual Assistant'
    serviceUrl: backendUrl
    path: 'api'
    protocols: ['https']
    subscriptionRequired: true
    subscriptionKeyParameterNames: {
      header: 'Ocp-Apim-Subscription-Key'
      query: 'subscription-key'
    }
    apiVersion: 'v1'
    apiVersionSetId: null
    apiRevision: '1'
    apiRevisionDescription: null
    apiVersionDescription: null
    authenticationSettings: {
      oAuth2: null
      openid: null
    }
    subscriptionKeyRequired: true
    sourceApiId: null
    displayName: 'UDO Assistant API'
    serviceUrl: backendUrl
    path: 'api'
  }
}

// Product for API access
resource product 'Microsoft.ApiManagement/service/products@2023-05-01-preview' = {
  parent: apimService
  name: 'udo-assistant-product'
  properties: {
    displayName: 'UDO Assistant'
    description: 'Access to UDO and Design Manual Assistant API'
    state: 'published'
    subscriptionRequired: true
    approvalRequired: true
    subscriptionsLimit: 100
  }
}

// Link API to Product
resource productApi 'Microsoft.ApiManagement/service/products/apis@2023-05-01-preview' = {
  parent: product
  name: api.name
}

// Policy for rate limiting
resource policy 'Microsoft.ApiManagement/service/policies@2023-05-01-preview' = {
  parent: apimService
  name: 'policy'
  properties: {
    value: '''
      <policies>
        <inbound>
          <rate-limit-by-key calls="100" renewal-period="60" counter-key="@(context.Request.IpAddress)" />
          <cors allow-credentials="false">
            <allowed-origins>
              <origin>*</origin>
            </allowed-origins>
            <allowed-methods>
              <method>GET</method>
              <method>POST</method>
              <method>PUT</method>
              <method>DELETE</method>
            </allowed-methods>
            <allowed-headers>
              <header>*</header>
            </allowed-headers>
          </cors>
        </inbound>
        <backend>
          <forward-request />
        </backend>
        <outbound>
          <set-header name="X-Powered-By" exists-action="delete" />
        </outbound>
        <on-error>
          <set-status code="500" reason="Internal Server Error" />
          <set-body>{
            "error": "An error occurred",
            "message": "Please try again later"
          }</set-body>
        </on-error>
      </policies>
    '''
    format: 'xml'
  }
}

// Outputs
output apimServiceName string = apimService.name
output apimServiceId string = apimService.id
output apimGatewayUrl string = apimService.properties.gatewayUrl
output apimPortalUrl string = apimService.properties.developerPortalUrl
output apimManagementApiUrl string = apimService.properties.managementApiUrl