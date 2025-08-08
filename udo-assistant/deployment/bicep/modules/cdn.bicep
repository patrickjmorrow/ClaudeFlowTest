// Azure CDN for content delivery

@description('CDN Profile name')
param cdnProfileName string

@description('CDN Endpoint name')
param cdnEndpointName string

@description('Location for all resources')
param location string

@description('Resource tags')
param tags object = {}

@description('Origin host name for web app')
param originHostName string

@description('Storage origin host name')
param storageOriginHostName string

@description('CDN SKU')
param sku string = 'Standard_Microsoft'

// CDN Profile
resource cdnProfile 'Microsoft.Cdn/profiles@2023-05-01' = {
  name: cdnProfileName
  location: location
  tags: tags
  sku: {
    name: sku
  }
  properties: {
    originResponseTimeoutSeconds: 60
  }
}

// CDN Endpoint for Web App
resource cdnEndpoint 'Microsoft.Cdn/profiles/endpoints@2023-05-01' = {
  parent: cdnProfile
  name: cdnEndpointName
  location: location
  tags: tags
  properties: {
    originHostHeader: originHostName
    isHttpAllowed: false
    isHttpsAllowed: true
    queryStringCachingBehavior: 'IgnoreQueryString'
    origins: [
      {
        name: 'webapp-origin'
        properties: {
          hostName: originHostName
          httpPort: 80
          httpsPort: 443
          originHostHeader: originHostName
          priority: 1
          weight: 1000
          enabled: true
        }
      }
    ]
    originGroups: []
    defaultOriginGroup: null
    contentTypesToCompress: [
      'application/eot'
      'application/font'
      'application/font-sfnt'
      'application/javascript'
      'application/json'
      'application/opentype'
      'application/otf'
      'application/pkcs7-mime'
      'application/truetype'
      'application/ttf'
      'application/vnd.ms-fontobject'
      'application/xhtml+xml'
      'application/xml'
      'application/xml+rss'
      'application/x-font-opentype'
      'application/x-font-truetype'
      'application/x-font-ttf'
      'application/x-httpd-cgi'
      'application/x-javascript'
      'application/x-mpegurl'
      'application/x-opentype'
      'application/x-otf'
      'application/x-perl'
      'application/x-ttf'
      'font/eot'
      'font/ttf'
      'font/otf'
      'font/opentype'
      'image/svg+xml'
      'text/css'
      'text/csv'
      'text/html'
      'text/javascript'
      'text/js'
      'text/plain'
      'text/richtext'
      'text/tab-separated-values'
      'text/xml'
      'text/x-script'
      'text/x-component'
      'text/x-java-source'
    ]
    isCompressionEnabled: true
    optimizationType: 'GeneralWebDelivery'
    probePath: '/health'
    geoFilters: []
    deliveryPolicy: {
      rules: [
        {
          name: 'CacheStaticAssets'
          order: 1
          conditions: [
            {
              name: 'UrlFileExtension'
              parameters: {
                operator: 'Equal'
                negateCondition: false
                matchValues: [
                  'css'
                  'js'
                  'png'
                  'jpg'
                  'jpeg'
                  'gif'
                  'svg'
                  'woff'
                  'woff2'
                  'ttf'
                  'eot'
                ]
                transforms: []
                '@odata.type': '#Microsoft.Azure.Cdn.Models.DeliveryRuleUrlFileExtensionMatchConditionParameters'
              }
            }
          ]
          actions: [
            {
              name: 'CacheExpiration'
              parameters: {
                cacheBehavior: 'Override'
                cacheType: 'All'
                cacheDuration: '30.00:00:00'
                '@odata.type': '#Microsoft.Azure.Cdn.Models.DeliveryRuleCacheExpirationActionParameters'
              }
            }
          ]
        }
        {
          name: 'HTTPSRedirect'
          order: 2
          conditions: [
            {
              name: 'RequestScheme'
              parameters: {
                operator: 'Equal'
                negateCondition: false
                matchValues: [
                  'HTTP'
                ]
                transforms: []
                '@odata.type': '#Microsoft.Azure.Cdn.Models.DeliveryRuleRequestSchemeConditionParameters'
              }
            }
          ]
          actions: [
            {
              name: 'UrlRedirect'
              parameters: {
                redirectType: 'Found'
                destinationProtocol: 'Https'
                '@odata.type': '#Microsoft.Azure.Cdn.Models.DeliveryRuleUrlRedirectActionParameters'
              }
            }
          ]
        }
      ]
    }
    urlSigningKeys: []
  }
}

// CDN Endpoint for Static Storage
resource cdnStorageEndpoint 'Microsoft.Cdn/profiles/endpoints@2023-05-01' = {
  parent: cdnProfile
  name: '${cdnEndpointName}-static'
  location: location
  tags: tags
  properties: {
    originHostHeader: storageOriginHostName
    isHttpAllowed: false
    isHttpsAllowed: true
    queryStringCachingBehavior: 'IgnoreQueryString'
    origins: [
      {
        name: 'storage-origin'
        properties: {
          hostName: storageOriginHostName
          httpPort: 80
          httpsPort: 443
          originHostHeader: storageOriginHostName
          priority: 1
          weight: 1000
          enabled: true
        }
      }
    ]
    contentTypesToCompress: [
      'text/css'
      'text/html'
      'text/javascript'
      'application/javascript'
      'application/json'
      'image/svg+xml'
    ]
    isCompressionEnabled: true
    optimizationType: 'GeneralWebDelivery'
  }
}

// Outputs
output cdnProfileName string = cdnProfile.name
output cdnProfileId string = cdnProfile.id
output cdnEndpointName string = cdnEndpoint.name
output cdnEndpointId string = cdnEndpoint.id
output cdnEndpointUrl string = 'https://${cdnEndpoint.properties.hostName}'
output cdnStorageEndpointUrl string = 'https://${cdnStorageEndpoint.properties.hostName}'