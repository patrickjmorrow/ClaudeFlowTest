# Monitoring and Observability Guide

This guide covers comprehensive monitoring, alerting, and observability practices for the UDO Assistant application.

## Table of Contents

1. [Overview](#overview)
2. [Application Insights Setup](#application-insights-setup)
3. [Custom Metrics and Telemetry](#custom-metrics-and-telemetry)
4. [Log Analytics and Queries](#log-analytics-and-queries)
5. [Alerting and Notifications](#alerting-and-notifications)
6. [Performance Monitoring](#performance-monitoring)
7. [Dashboard Configuration](#dashboard-configuration)
8. [Health Checks](#health-checks)
9. [Troubleshooting](#troubleshooting)

## Overview

The UDO Assistant monitoring stack includes:

- **Application Insights**: Application performance monitoring and diagnostics
- **Log Analytics**: Centralized logging and querying
- **Azure Monitor**: Infrastructure and platform metrics
- **Custom Dashboards**: Business and operational metrics visualization
- **Alert Rules**: Proactive notification system
- **Health Endpoints**: Application health monitoring

### Monitoring Architecture

```mermaid
graph TB
    subgraph "Applications"
        WebApp[Web App]
        API[API Service]
        DB[Cosmos DB]
        Storage[Blob Storage]
        Search[AI Search]
    end
    
    subgraph "Monitoring Layer"
        AppInsights[Application Insights]
        LogAnalytics[Log Analytics]
        Monitor[Azure Monitor]
    end
    
    subgraph "Alerting & Dashboards"
        Alerts[Alert Rules]
        Dashboard[Custom Dashboard]
        ActionGroups[Action Groups]
        Notifications[Notifications]
    end
    
    WebApp --> AppInsights
    API --> AppInsights
    DB --> Monitor
    Storage --> Monitor
    Search --> Monitor
    
    AppInsights --> LogAnalytics
    Monitor --> LogAnalytics
    
    LogAnalytics --> Alerts
    Alerts --> ActionGroups
    ActionGroups --> Notifications
    LogAnalytics --> Dashboard
```

## Application Insights Setup

### Configuration

```javascript
// backend/src/monitoring/appInsights.js
const appInsights = require('applicationinsights');

// Configure Application Insights
appInsights
  .setup(process.env.APPLICATIONINSIGHTS_CONNECTION_STRING)
  .setAutoDependencyCorrelation(true)
  .setAutoCollectRequests(true)
  .setAutoCollectPerformance(true, true)
  .setAutoCollectExceptions(true)
  .setAutoCollectDependencies(true)
  .setAutoCollectConsole(true)
  .setUseDiskRetryCaching(true)
  .setSendLiveMetrics(true)
  .setDistributedTracingMode(appInsights.DistributedTracingModes.AI_AND_W3C)
  .start();

// Configure sampling
appInsights.defaultClient.config.samplingPercentage = 100; // 100% for development, 10-25% for production

// Configure telemetry processors
appInsights.defaultClient.addTelemetryProcessor((envelope) => {
  // Filter out health check requests from telemetry
  if (envelope.data.baseType === 'RequestData') {
    const request = envelope.data.baseData;
    if (request.url && request.url.includes('/health')) {
      return false; // Don't send health check requests
    }
  }
  return true;
});

module.exports = appInsights.defaultClient;
```

### Integration in Express App

```javascript
// backend/src/app.js
const express = require('express');
const appInsights = require('./monitoring/appInsights');

const app = express();

// Custom telemetry middleware
app.use((req, res, next) => {
  // Track custom properties
  appInsights.trackEvent({
    name: 'HTTP Request',
    properties: {
      method: req.method,
      url: req.url,
      userAgent: req.get('User-Agent'),
      ip: req.ip,
      municipality: req.headers['x-municipality-id']
    }
  });
  next();
});

// Error handling with telemetry
app.use((error, req, res, next) => {
  appInsights.trackException({
    exception: error,
    properties: {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode
    }
  });
  
  res.status(500).json({ error: 'Internal Server Error' });
});
```

## Custom Metrics and Telemetry

### Business Metrics

```javascript
// backend/src/services/MetricsService.js
class MetricsService {
  constructor(telemetryClient) {
    this.client = telemetryClient;
  }
  
  // Track document processing
  trackDocumentProcessing(municipalityId, documentType, processingTime, success) {
    this.client.trackMetric({
      name: 'Document Processing Time',
      value: processingTime,
      properties: {
        municipalityId,
        documentType,
        success: success.toString()
      }
    });
    
    this.client.trackEvent({
      name: 'Document Processed',
      properties: {
        municipalityId,
        documentType,
        processingTime: processingTime.toString(),
        success: success.toString()
      }
    });
  }
  
  // Track search queries
  trackSearchQuery(query, resultCount, responseTime) {
    this.client.trackMetric({
      name: 'Search Response Time',
      value: responseTime,
      properties: {
        query: query.substring(0, 100), // Limit query length
        resultCount: resultCount.toString()
      }
    });
  }
  
  // Track user requests
  trackUserRequest(requestType, municipalityId, status) {
    this.client.trackEvent({
      name: 'User Request',
      properties: {
        requestType,
        municipalityId,
        status
      }
    });
  }
  
  // Track API usage
  trackApiUsage(endpoint, method, responseTime, statusCode) {
    this.client.trackDependency({
      name: `API ${method} ${endpoint}`,
      data: `${method} ${endpoint}`,
      duration: responseTime,
      success: statusCode >= 200 && statusCode < 400,
      resultCode: statusCode.toString()
    });
  }
}

module.exports = MetricsService;
```

### Performance Metrics

```javascript
// backend/src/middleware/performanceMiddleware.js
const MetricsService = require('../services/MetricsService');

function createPerformanceMiddleware(metricsService) {
  return (req, res, next) => {
    const startTime = Date.now();
    
    // Override res.end to capture response time
    const originalEnd = res.end;
    res.end = function(chunk, encoding) {
      const responseTime = Date.now() - startTime;
      
      // Track API performance
      metricsService.trackApiUsage(
        req.route ? req.route.path : req.path,
        req.method,
        responseTime,
        res.statusCode
      );
      
      // Track slow requests
      if (responseTime > 2000) {
        metricsService.client.trackEvent({
          name: 'Slow Request',
          properties: {
            endpoint: req.path,
            method: req.method,
            responseTime: responseTime.toString(),
            statusCode: res.statusCode.toString()
          }
        });
      }
      
      originalEnd.call(this, chunk, encoding);
    };
    
    next();
  };
}

module.exports = createPerformanceMiddleware;
```

## Log Analytics and Queries

### Useful KQL Queries

```kql
// Application errors in last 24 hours
exceptions
| where timestamp > ago(24h)
| summarize count() by type, bin(timestamp, 1h)
| order by timestamp desc

// Slow requests (>2 seconds)
requests
| where timestamp > ago(24h) and duration > 2000
| project timestamp, name, url, duration, resultCode
| order by duration desc

// Top 10 most frequent requests
requests
| where timestamp > ago(7d)
| summarize count() by name
| top 10 by count_ desc

// Document processing metrics
customEvents
| where timestamp > ago(24h) and name == "Document Processed"
| extend municipalityId = tostring(customDimensions.municipalityId)
| extend documentType = tostring(customDimensions.documentType)
| extend success = tobool(customDimensions.success)
| summarize 
    total = count(),
    successful = countif(success),
    failed = countif(not(success))
    by municipalityId, documentType
| extend successRate = round(100.0 * successful / total, 2)
| order by total desc

// User activity patterns
customEvents
| where timestamp > ago(7d) and name == "User Request"
| extend requestType = tostring(customDimensions.requestType)
| summarize count() by requestType, bin(timestamp, 1d)
| render timechart

// Database performance
dependencies
| where timestamp > ago(24h) and type == "Azure DocumentDB"
| summarize 
    avg(duration),
    max(duration),
    min(duration),
    count()
    by bin(timestamp, 1h)
| render timechart

// Error rate by municipality
exceptions
| where timestamp > ago(24h)
| extend municipalityId = tostring(customDimensions.municipalityId)
| summarize errorCount = count() by municipalityId
| order by errorCount desc
```

### Saved Queries

Create saved queries in Log Analytics workspace:

```bash
# Create saved queries via Azure CLI
az monitor log-analytics query pack create \
  --resource-group rg-udo-assistant-prod \
  --query-pack-name "UDO Assistant Queries" \
  --location eastus2

# Add queries to the pack
az monitor log-analytics query pack query create \
  --resource-group rg-udo-assistant-prod \
  --query-pack-name "UDO Assistant Queries" \
  --query-id "slow-requests" \
  --display-name "Slow Requests (>2s)" \
  --body "requests | where duration > 2000 | order by timestamp desc"
```

## Alerting and Notifications

### Alert Rules Configuration

```bash
# High error rate alert
az monitor metrics alert create \
  --name "High Error Rate" \
  --resource-group rg-udo-assistant-prod \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/rg-udo-assistant-prod/providers/Microsoft.Web/sites/udo-assistant-prod" \
  --condition "count requests/failed > 10" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --severity 2 \
  --description "Alert when error rate exceeds 10 errors in 5 minutes"

# Slow response time alert
az monitor metrics alert create \
  --name "Slow Response Time" \
  --resource-group rg-udo-assistant-prod \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/rg-udo-assistant-prod/providers/Microsoft.Web/sites/udo-assistant-prod" \
  --condition "avg requests/duration > 3000" \
  --window-size 15m \
  --evaluation-frequency 5m \
  --severity 3 \
  --description "Alert when average response time exceeds 3 seconds"

# Database RU consumption alert
az monitor metrics alert create \
  --name "High Database RU Consumption" \
  --resource-group rg-udo-assistant-prod \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/rg-udo-assistant-prod/providers/Microsoft.DocumentDB/databaseAccounts/cosmos-udo-assistant-prod" \
  --condition "max TotalRequestUnits > 800" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --severity 2
```

### Action Groups

```bash
# Create action group for notifications
az monitor action-group create \
  --name "UDO Assistant Alerts" \
  --resource-group rg-udo-assistant-prod \
  --short-name "UDOAlerts" \
  --email "admin" "admin@company.com" \
  --sms "oncall" "+1234567890" \
  --webhook "slack" "https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK"
```

### Custom Log Alerts

```bash
# Alert for application exceptions
az monitor scheduled-query create \
  --name "Application Exceptions" \
  --resource-group rg-udo-assistant-prod \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/rg-udo-assistant-prod/providers/Microsoft.Insights/components/appinsights-udo-assistant-prod" \
  --condition-query "exceptions | where timestamp > ago(5m) | count" \
  --condition-threshold 5 \
  --condition-operator "GreaterThan" \
  --evaluation-frequency 5m \
  --window-size 5m \
  --severity 2 \
  --description "Alert when more than 5 exceptions occur in 5 minutes"
```

## Performance Monitoring

### Application Performance

```javascript
// backend/src/monitoring/performanceMonitor.js
class PerformanceMonitor {
  constructor(telemetryClient) {
    this.client = telemetryClient;
  }
  
  // Monitor database operations
  async monitorDatabaseOperation(operationName, operation) {
    const startTime = Date.now();
    let success = true;
    let error = null;
    
    try {
      const result = await operation();
      return result;
    } catch (err) {
      success = false;
      error = err;
      throw err;
    } finally {
      const duration = Date.now() - startTime;
      
      this.client.trackDependency({
        name: `Cosmos DB ${operationName}`,
        data: operationName,
        duration,
        success,
        resultCode: success ? '200' : '500'
      });
      
      if (duration > 1000) {
        this.client.trackEvent({
          name: 'Slow Database Operation',
          properties: {
            operation: operationName,
            duration: duration.toString(),
            error: error ? error.message : null
          }
        });
      }
    }
  }
  
  // Monitor external API calls
  async monitorExternalApi(apiName, apiCall) {
    const startTime = Date.now();
    let success = true;
    let statusCode = null;
    
    try {
      const response = await apiCall();
      statusCode = response.status || 200;
      return response;
    } catch (err) {
      success = false;
      statusCode = err.response ? err.response.status : 500;
      throw err;
    } finally {
      const duration = Date.now() - startTime;
      
      this.client.trackDependency({
        name: `External API ${apiName}`,
        data: apiName,
        duration,
        success,
        resultCode: statusCode.toString()
      });
    }
  }
  
  // Monitor memory usage
  trackMemoryUsage() {
    const memoryUsage = process.memoryUsage();
    
    this.client.trackMetric({
      name: 'Memory Usage RSS',
      value: memoryUsage.rss / 1024 / 1024 // Convert to MB
    });
    
    this.client.trackMetric({
      name: 'Memory Usage Heap Used',
      value: memoryUsage.heapUsed / 1024 / 1024
    });
    
    this.client.trackMetric({
      name: 'Memory Usage Heap Total',
      value: memoryUsage.heapTotal / 1024 / 1024
    });
  }
}

module.exports = PerformanceMonitor;
```

### Scheduled Performance Monitoring

```javascript
// backend/src/jobs/monitoringJob.js
const cron = require('node-cron');
const PerformanceMonitor = require('../monitoring/performanceMonitor');

// Run performance monitoring every minute
cron.schedule('* * * * *', async () => {
  const monitor = new PerformanceMonitor(telemetryClient);
  
  try {
    // Track memory usage
    monitor.trackMemoryUsage();
    
    // Test database connectivity
    await monitor.monitorDatabaseOperation('Health Check', async () => {
      const cosmosClient = new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
      const { resource } = await cosmosClient.database('udo-assistant').read();
      return resource;
    });
    
    // Test search service
    await monitor.monitorExternalApi('Azure Search', async () => {
      // Simple search health check
      return { status: 200 };
    });
    
  } catch (error) {
    console.error('Monitoring job failed:', error);
  }
});
```

## Dashboard Configuration

### Azure Dashboard JSON

```json
{
  "lenses": {
    "0": {
      "order": 0,
      "parts": {
        "0": {
          "position": {
            "x": 0,
            "y": 0,
            "colSpan": 4,
            "rowSpan": 3
          },
          "metadata": {
            "inputs": [
              {
                "name": "resourceTypeMode",
                "isOptional": true
              },
              {
                "name": "ComponentId",
                "value": "/subscriptions/{subscription-id}/resourceGroups/rg-udo-assistant-prod/providers/Microsoft.Insights/components/appinsights-udo-assistant-prod",
                "isOptional": true
              },
              {
                "name": "Query",
                "value": "requests\n| where timestamp > ago(24h)\n| summarize count() by bin(timestamp, 1h)\n| render timechart",
                "isOptional": true
              },
              {
                "name": "TimeRange",
                "value": "P1D",
                "isOptional": true
              }
            ],
            "type": "Extension/Microsoft_OperationsManagementSuite_Workspace/PartType/LogsDashboardPart",
            "settings": {
              "content": {
                "Query": "requests\n| where timestamp > ago(24h)\n| summarize count() by bin(timestamp, 1h)\n| render timechart",
                "PartTitle": "Request Volume (24h)"
              }
            }
          }
        }
      }
    }
  },
  "metadata": {
    "model": {
      "timeRange": {
        "value": {
          "relative": {
            "duration": 24,
            "timeUnit": 1
          }
        },
        "type": "MsPortalFx.Composition.Configuration.ValueTypes.TimeRange"
      },
      "filterLocale": {
        "value": "en-us"
      },
      "filters": {
        "value": {
          "MsPortalFx_TimeRange": {
            "model": {
              "format": "local",
              "granularity": "auto",
              "relative": "24h"
            },
            "displayCache": {
              "name": "Local Time",
              "value": "Past 24 hours"
            },
            "filteredPartIds": [
              "StartboardPart-LogsDashboardPart"
            ]
          }
        }
      }
    }
  }
}
```

### Grafana Dashboard (Alternative)

```json
{
  "dashboard": {
    "id": null,
    "title": "UDO Assistant Monitoring",
    "tags": ["udo-assistant", "monitoring"],
    "timezone": "browser",
    "panels": [
      {
        "id": 1,
        "title": "Request Rate",
        "type": "graph",
        "targets": [
          {
            "expr": "rate(http_requests_total[5m])",
            "legendFormat": "{{method}} {{status}}"
          }
        ],
        "gridPos": {"h": 8, "w": 12, "x": 0, "y": 0}
      },
      {
        "id": 2,
        "title": "Response Time",
        "type": "graph",
        "targets": [
          {
            "expr": "histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "95th percentile"
          }
        ],
        "gridPos": {"h": 8, "w": 12, "x": 12, "y": 0}
      }
    ],
    "time": {"from": "now-1h", "to": "now"},
    "refresh": "5s"
  }
}
```

## Health Checks

### Application Health Endpoint

```javascript
// backend/src/routes/health.js
const express = require('express');
const { CosmosClient } = require('@azure/cosmos');
const router = express.Router();

router.get('/health', async (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    checks: {}
  };
  
  let overallStatus = 'healthy';
  
  try {
    // Database health check
    const cosmosClient = new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
    const startTime = Date.now();
    await cosmosClient.database('udo-assistant').read();
    const dbResponseTime = Date.now() - startTime;
    
    health.checks.database = {
      status: 'healthy',
      responseTime: `${dbResponseTime}ms`
    };
    
    if (dbResponseTime > 5000) {
      health.checks.database.status = 'degraded';
      overallStatus = 'degraded';
    }
    
  } catch (error) {
    health.checks.database = {
      status: 'unhealthy',
      error: error.message
    };
    overallStatus = 'unhealthy';
  }
  
  try {
    // Memory check
    const memoryUsage = process.memoryUsage();
    const memoryUsageMB = memoryUsage.heapUsed / 1024 / 1024;
    
    health.checks.memory = {
      status: memoryUsageMB < 500 ? 'healthy' : 'degraded',
      heapUsed: `${Math.round(memoryUsageMB)}MB`,
      heapTotal: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)}MB`
    };
    
    if (memoryUsageMB > 500 && overallStatus === 'healthy') {
      overallStatus = 'degraded';
    }
    
  } catch (error) {
    health.checks.memory = {
      status: 'unhealthy',
      error: error.message
    };
    overallStatus = 'unhealthy';
  }
  
  health.status = overallStatus;
  
  const statusCode = overallStatus === 'healthy' ? 200 : 
                    overallStatus === 'degraded' ? 200 : 503;
  
  res.status(statusCode).json(health);
});

module.exports = router;
```

### External Health Check

```bash
#!/bin/bash
# health-check-external.sh

APP_URL="https://udo-assistant-prod.azurewebsites.net"
HEALTH_ENDPOINT="$APP_URL/health"

# Perform health check
response=$(curl -s -w "HTTPSTATUS:%{http_code}\nRESPONSETIME:%{time_total}" "$HEALTH_ENDPOINT")

# Extract HTTP status and response time
http_code=$(echo "$response" | tr -d '\n' | sed -e 's/.*HTTPSTATUS://' -e 's/RESPONSETIME:.*//')
response_time=$(echo "$response" | tr -d '\n' | sed -e 's/.*RESPONSETIME://')
response_body=$(echo "$response" | sed -e 's/HTTPSTATUS:.*$//')

echo "Health Check Results:"
echo "HTTP Status: $http_code"
echo "Response Time: ${response_time}s"
echo "Response Body: $response_body"

# Evaluate health status
if [ "$http_code" -eq 200 ]; then
    echo "✅ Application is healthy"
    exit 0
else
    echo "❌ Application is unhealthy (Status: $http_code)"
    exit 1
fi
```

## Troubleshooting

### Common Monitoring Issues

#### 1. Missing Telemetry Data

```bash
# Check Application Insights configuration
az monitor app-insights component show \
  --resource-group rg-udo-assistant-prod \
  --app udo-assistant-prod \
  --query "{instrumentationKey:instrumentationKey,connectionString:connectionString}"

# Verify app settings
az webapp config appsettings list \
  --resource-group rg-udo-assistant-prod \
  --name udo-assistant-prod \
  --query "[?name=='APPLICATIONINSIGHTS_CONNECTION_STRING']"
```

#### 2. High Latency Alerts

```kql
// Investigate slow requests
requests
| where timestamp > ago(1h) and duration > 3000
| join kind=leftouter (
    dependencies
    | where timestamp > ago(1h)
    | summarize avg(duration) by operation_Id
) on operation_Id
| project timestamp, name, url, duration, avg_duration
| order by duration desc
```

#### 3. Memory Leaks

```javascript
// Add to monitoring job
setInterval(() => {
  const usage = process.memoryUsage();
  console.log('Memory Usage:', {
    rss: `${Math.round(usage.rss / 1024 / 1024)} MB`,
    heapUsed: `${Math.round(usage.heapUsed / 1024 / 1024)} MB`,
    heapTotal: `${Math.round(usage.heapTotal / 1024 / 1024)} MB`,
    external: `${Math.round(usage.external / 1024 / 1024)} MB`
  });
}, 60000); // Every minute
```

### Performance Optimization Tips

1. **Reduce Telemetry Volume**: Use sampling for high-traffic applications
2. **Optimize Queries**: Use appropriate time ranges and filters
3. **Configure Retention**: Set appropriate retention periods for different data types
4. **Use Live Metrics**: Enable live metrics for real-time monitoring
5. **Implement Circuit Breakers**: Prevent cascading failures

---

**Next Steps**: After setting up monitoring, proceed to [Backup and Restore Guide](backup-restore.md) for data protection strategies.