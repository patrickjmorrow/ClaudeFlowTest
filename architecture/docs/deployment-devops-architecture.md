# Deployment and DevOps Architecture

## Overview

The Municipal Document Search System employs a comprehensive DevOps architecture that supports Infrastructure as Code, automated CI/CD pipelines, and multi-environment deployments. This architecture ensures consistent, reliable, and secure deployments across development, staging, and production environments.

## Infrastructure as Code (IaC) Strategy

### Azure Bicep Templates
```bicep
// Main template for municipal search system
targetScope = 'subscription'

param municipalityName string
param environment string = 'prod'
param location string = 'eastus2'

// Resource group
resource rg 'Microsoft.Resources/resourceGroups@2021-04-01' = {
  name: 'rg-municipal-search-${municipalityName}-${environment}'
  location: location
  tags: {
    Environment: environment
    Municipality: municipalityName
    Project: 'MunicipalDocumentSearch'
    CostCenter: 'IT-Infrastructure'
  }
}

// Key Vault for secrets management
module keyVault 'modules/keyvault.bicep' = {
  name: 'keyVault'
  scope: rg
  params: {
    keyVaultName: 'kv-municipal-${municipalityName}-${environment}'
    location: location
    environment: environment
  }
}

// Cognitive Search service
module cognitiveSearch 'modules/cognitive-search.bicep' = {
  name: 'cognitiveSearch'
  scope: rg
  params: {
    searchServiceName: 'srch-municipal-${municipalityName}-${environment}'
    location: location
    sku: environment == 'prod' ? 'standard2' : 'basic'
    replicaCount: environment == 'prod' ? 3 : 1
    partitionCount: environment == 'prod' ? 6 : 1
  }
}

// CosmosDB for metadata storage
module cosmosDb 'modules/cosmosdb.bicep' = {
  name: 'cosmosDb'
  scope: rg
  params: {
    accountName: 'cosmos-municipal-${municipalityName}-${environment}'
    location: location
    throughput: environment == 'prod' ? 4000 : 400
    enableMultiRegion: environment == 'prod'
  }
}

// App Service for backend API
module appService 'modules/app-service.bicep' = {
  name: 'appService'
  scope: rg
  params: {
    appServiceName: 'app-municipal-${municipalityName}-${environment}'
    location: location
    sku: environment == 'prod' ? 'P2v3' : 'S1'
    keyVaultName: keyVault.outputs.keyVaultName
  }
}

// Function App for document processing
module functionApp 'modules/function-app.bicep' = {
  name: 'functionApp'
  scope: rg
  params: {
    functionAppName: 'func-municipal-${municipalityName}-${environment}'
    location: location
    storageAccountName: 'st${municipalityName}${environment}'
  }
}

// Static Web App for frontend
module staticWebApp 'modules/static-web-app.bicep' = {
  name: 'staticWebApp'
  scope: rg
  params: {
    staticWebAppName: 'swa-municipal-${municipalityName}-${environment}'
    location: 'centralus'
    repositoryUrl: 'https://github.com/municipality/municipal-search-frontend'
    branch: environment == 'prod' ? 'main' : 'develop'
  }
}
```

### Modular Architecture Templates
```bicep
// modules/cognitive-search.bicep
param searchServiceName string
param location string
param sku string
param replicaCount int
param partitionCount int

resource searchService 'Microsoft.Search/searchServices@2023-11-01' = {
  name: searchServiceName
  location: location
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
      bypass: 'AzurePortal'
    }
    encryptionWithCmk: {
      enforcement: 'Unspecified'
    }
    disableLocalAuth: false
    authOptions: {
      apiKeyOnly: {}
    }
  }
  tags: {
    Service: 'CognitiveSearch'
    Tier: sku
  }
}

output searchServiceName string = searchService.name
output searchServiceEndpoint string = 'https://${searchService.name}.search.windows.net'
```

## CI/CD Pipeline Architecture

### Azure DevOps Pipeline Configuration
```yaml
# azure-pipelines.yml
trigger:
  branches:
    include:
      - main
      - develop
  paths:
    exclude:
      - docs/*
      - README.md

variables:
  - group: municipal-search-shared
  - name: buildConfiguration
    value: 'Release'
  - name: azureSubscription
    value: 'Municipal-Services-Subscription'

stages:
  - stage: Build
    displayName: 'Build and Test'
    jobs:
      - job: BuildBackend
        displayName: 'Build Backend API'
        pool:
          vmImage: 'ubuntu-latest'
        
        steps:
          - task: UseDotNet@2
            displayName: 'Use .NET 8 SDK'
            inputs:
              version: '8.x'
              
          - task: DotNetCoreCLI@2
            displayName: 'Restore packages'
            inputs:
              command: 'restore'
              projects: 'src/**/*.csproj'
              
          - task: DotNetCoreCLI@2
            displayName: 'Build solution'
            inputs:
              command: 'build'
              projects: 'src/**/*.csproj'
              arguments: '--configuration $(buildConfiguration)'
              
          - task: DotNetCoreCLI@2
            displayName: 'Run unit tests'
            inputs:
              command: 'test'
              projects: 'tests/**/*.csproj'
              arguments: '--configuration $(buildConfiguration) --collect "Code coverage"'
              
          - task: DotNetCoreCLI@2
            displayName: 'Publish API'
            inputs:
              command: 'publish'
              projects: 'src/MunicipalSearch.API/*.csproj'
              arguments: '--configuration $(buildConfiguration) --output $(Build.ArtifactStagingDirectory)/api'
              
          - task: PublishBuildArtifacts@1
            displayName: 'Publish API artifacts'
            inputs:
              pathToPublish: '$(Build.ArtifactStagingDirectory)/api'
              artifactName: 'api'

      - job: BuildFrontend
        displayName: 'Build Frontend'
        pool:
          vmImage: 'ubuntu-latest'
          
        steps:
          - task: NodeTool@0
            displayName: 'Use Node.js 18.x'
            inputs:
              versionSpec: '18.x'
              
          - script: |
              cd frontend
              npm ci
              npm run build
              npm run test:ci
            displayName: 'Build and test frontend'
            
          - task: PublishBuildArtifacts@1
            displayName: 'Publish frontend artifacts'
            inputs:
              pathToPublish: 'frontend/build'
              artifactName: 'frontend'

  - stage: DeployDev
    displayName: 'Deploy to Development'
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/develop'))
    dependsOn: Build
    
    jobs:
      - deployment: DeployInfrastructure
        displayName: 'Deploy Infrastructure'
        environment: 'development'
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureCLI@2
                  displayName: 'Deploy Bicep templates'
                  inputs:
                    azureSubscription: '$(azureSubscription)'
                    scriptType: 'bash'
                    scriptLocation: 'inlineScript'
                    inlineScript: |
                      az deployment sub create \
                        --location eastus2 \
                        --template-file infrastructure/main.bicep \
                        --parameters environment=dev \
                                   municipalityName=testcity \
                                   @infrastructure/parameters/dev.parameters.json

      - deployment: DeployApplication
        displayName: 'Deploy Application'
        environment: 'development'
        dependsOn: DeployInfrastructure
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureWebApp@1
                  displayName: 'Deploy API to App Service'
                  inputs:
                    azureSubscription: '$(azureSubscription)'
                    appType: 'webApp'
                    appName: 'app-municipal-testcity-dev'
                    package: '$(Pipeline.Workspace)/api/**/*.zip'

  - stage: DeployProd
    displayName: 'Deploy to Production'
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    dependsOn: Build
    
    jobs:
      - deployment: DeployProduction
        displayName: 'Deploy to Production'
        environment: 'production'
        strategy:
          rolling:
            maxParallel: 1
            deploy:
              steps:
                - task: AzureCLI@2
                  displayName: 'Blue-Green Deployment'
                  inputs:
                    azureSubscription: '$(azureSubscription)'
                    scriptType: 'powershell'
                    scriptLocation: 'scriptPath'
                    scriptPath: 'scripts/blue-green-deploy.ps1'
```

## Multi-Environment Strategy

### Environment Configuration
```json
{
  "environments": {
    "development": {
      "purpose": "Feature development and integration testing",
      "infrastructure": {
        "appService": "S1 (Shared)",
        "cognitiveSearch": "Basic",
        "cosmosDB": "400 RU/s",
        "storage": "LRS",
        "monitoring": "Basic"
      },
      "deploymentTrigger": "Automatic on develop branch",
      "dataRetention": "30 days",
      "backup": "None"
    },
    "staging": {
      "purpose": "User acceptance testing and performance validation",
      "infrastructure": {
        "appService": "P1v3 (Premium)",
        "cognitiveSearch": "Standard S1",
        "cosmosDB": "1000 RU/s",
        "storage": "GRS",
        "monitoring": "Standard"
      },
      "deploymentTrigger": "Manual approval from develop",
      "dataRetention": "90 days",
      "backup": "Weekly"
    },
    "production": {
      "purpose": "Live municipal services",
      "infrastructure": {
        "appService": "P2v3 (Premium) with scaling",
        "cognitiveSearch": "Standard S2",
        "cosmosDB": "4000 RU/s with autoscale",
        "storage": "GRS with lifecycle policies",
        "monitoring": "Premium with alerts"
      },
      "deploymentTrigger": "Manual approval with change management",
      "dataRetention": "7 years",
      "backup": "Daily with geo-replication"
    }
  }
}
```

### Environment-Specific Parameters
```json
// infrastructure/parameters/prod.parameters.json
{
  "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
  "contentVersion": "1.0.0.0",
  "parameters": {
    "environment": {
      "value": "prod"
    },
    "appServiceSku": {
      "value": "P2v3"
    },
    "appServiceInstanceCount": {
      "value": 3
    },
    "cognitiveSearchSku": {
      "value": "standard2"
    },
    "cognitiveSearchReplicas": {
      "value": 3
    },
    "cognitiveSearchPartitions": {
      "value": 6
    },
    "cosmosDbThroughput": {
      "value": 4000
    },
    "enableMultiRegion": {
      "value": true
    },
    "enableBackup": {
      "value": true
    },
    "monitoringLevel": {
      "value": "premium"
    }
  }
}
```

## Deployment Strategies

### Blue-Green Deployment
```powershell
# scripts/blue-green-deploy.ps1
param(
    [Parameter(Mandatory=$true)]
    [string]$ResourceGroupName,
    
    [Parameter(Mandatory=$true)]
    [string]$AppServiceName,
    
    [Parameter(Mandatory=$true)]
    [string]$ArtifactPath,
    
    [string]$SlotName = "staging"
)

# Deploy to staging slot
Write-Host "Deploying to staging slot..."
az webapp deployment source config-zip `
    --resource-group $ResourceGroupName `
    --name $AppServiceName `
    --src $ArtifactPath `
    --slot $SlotName

# Warm up staging slot
Write-Host "Warming up staging slot..."
$stagingUrl = "https://$AppServiceName-$SlotName.azurewebsites.net"
Invoke-RestMethod -Uri "$stagingUrl/api/health" -Method GET

# Run health checks
Write-Host "Running health checks..."
$healthCheck = Invoke-RestMethod -Uri "$stagingUrl/api/health/detailed" -Method GET
if ($healthCheck.status -ne "Healthy") {
    throw "Health check failed for staging slot"
}

# Swap slots
Write-Host "Swapping staging to production..."
az webapp deployment slot swap `
    --resource-group $ResourceGroupName `
    --name $AppServiceName `
    --slot $SlotName `
    --target-slot production

# Verify production health
Write-Host "Verifying production deployment..."
Start-Sleep -Seconds 30
$prodUrl = "https://$AppServiceName.azurewebsites.net"
$prodHealth = Invoke-RestMethod -Uri "$prodUrl/api/health" -Method GET

if ($prodHealth.status -eq "Healthy") {
    Write-Host "Deployment successful!"
} else {
    Write-Host "Rolling back deployment..."
    az webapp deployment slot swap `
        --resource-group $ResourceGroupName `
        --name $AppServiceName `
        --slot $SlotName `
        --target-slot production
    throw "Production health check failed - deployment rolled back"
}
```

### Canary Deployment with Traffic Manager
```json
{
  "canaryDeployment": {
    "trafficManagerProfile": {
      "name": "municipal-search-canary",
      "endpoints": [
        {
          "name": "production",
          "target": "municipal-search-prod.azurewebsites.net",
          "weight": 90,
          "priority": 1
        },
        {
          "name": "canary",
          "target": "municipal-search-canary.azurewebsites.net", 
          "weight": 10,
          "priority": 2
        }
      ],
      "monitoringConfiguration": {
        "protocol": "HTTPS",
        "port": 443,
        "path": "/api/health",
        "intervalInSeconds": 30,
        "toleratedNumberOfFailures": 3
      }
    },
    "rolloutStrategy": [
      { "stage": 1, "traffic": 5, "duration": "30m", "successCriteria": "errorRate < 1%" },
      { "stage": 2, "traffic": 25, "duration": "1h", "successCriteria": "errorRate < 0.5%" },
      { "stage": 3, "traffic": 50, "duration": "2h", "successCriteria": "errorRate < 0.1%" },
      { "stage": 4, "traffic": 100, "duration": "permanent", "successCriteria": "full rollout" }
    ]
  }
}
```

## Configuration Management

### Azure App Configuration
```csharp
// Configuration service integration
public class ConfigurationService
{
    private readonly IConfigurationRefresher _refresher;
    private readonly IConfiguration _configuration;
    
    public ConfigurationService(IConfiguration configuration, IConfigurationRefresher refresher)
    {
        _configuration = configuration;
        _refresher = refresher;
    }
    
    public async Task<T> GetConfigurationAsync<T>(string key) where T : class
    {
        await _refresher.TryRefreshAsync();
        return _configuration.GetSection(key).Get<T>();
    }
}

// Feature flag configuration
public class FeatureFlags
{
    public const string SemanticSearch = "SemanticSearch";
    public const string MultiFileUpload = "MultiFileUpload";
    public const string AdvancedAnalytics = "AdvancedAnalytics";
    public const string BetaFeatures = "BetaFeatures";
}
```

### Environment-Specific Configuration
```json
{
  "configurations": {
    "shared": {
      "ApplicationSettings": {
        "DocumentProcessing:MaxFileSizeMB": "50",
        "Search:DefaultPageSize": "20",
        "Search:MaxPageSize": "100",
        "Caching:DefaultTTLMinutes": "15"
      }
    },
    "development": {
      "ApplicationSettings": {
        "Logging:LogLevel": "Debug",
        "Features:SemanticSearch": "false",
        "Features:BetaFeatures": "true",
        "OpenAI:Model": "gpt-3.5-turbo"
      },
      "ConnectionStrings": {
        "CosmosDB": "@Microsoft.KeyVault(VaultName=kv-dev;SecretName=cosmosdb-dev)",
        "CognitiveSearch": "@Microsoft.KeyVault(VaultName=kv-dev;SecretName=search-dev)"
      }
    },
    "production": {
      "ApplicationSettings": {
        "Logging:LogLevel": "Information",
        "Features:SemanticSearch": "true",
        "Features:BetaFeatures": "false",
        "OpenAI:Model": "gpt-4"
      },
      "ConnectionStrings": {
        "CosmosDB": "@Microsoft.KeyVault(VaultName=kv-prod;SecretName=cosmosdb-prod)",
        "CognitiveSearch": "@Microsoft.KeyVault(VaultName=kv-prod;SecretName=search-prod)"
      }
    }
  }
}
```

## Security and Compliance in DevOps

### Security Scanning Pipeline
```yaml
# Security scanning stage
- stage: SecurityScan
  displayName: 'Security and Compliance Scanning'
  dependsOn: Build
  
  jobs:
    - job: StaticAnalysis
      displayName: 'Static Code Analysis'
      steps:
        - task: CodeQL@1
          displayName: 'CodeQL Analysis'
          inputs:
            language: 'csharp'
            
        - task: SonarCloudPrepare@1
          displayName: 'Prepare SonarCloud analysis'
          inputs:
            SonarCloud: 'SonarCloud-Connection'
            organization: 'municipal-services'
            scannerMode: 'MSBuild'
            projectKey: 'municipal-document-search'
            
        - task: SonarCloudAnalyze@1
          displayName: 'Run SonarCloud analysis'
          
        - task: SonarCloudPublish@1
          displayName: 'Publish SonarCloud results'

    - job: DependencyCheck
      displayName: 'Dependency Vulnerability Scan'
      steps:
        - task: dependency-check-build-task@6
          displayName: 'OWASP Dependency Check'
          inputs:
            projectName: 'MunicipalDocumentSearch'
            scanPath: 'src/**/*.csproj'
            format: 'ALL'
            
    - job: ContainerScan
      displayName: 'Container Security Scan'
      steps:
        - task: AzureCLI@2
          displayName: 'Scan container images'
          inputs:
            azureSubscription: '$(azureSubscription)'
            scriptType: 'bash'
            scriptLocation: 'inlineScript'
            inlineScript: |
              # Scan Docker images with Trivy
              trivy image --severity HIGH,CRITICAL municipal-search-api:latest
```

### Infrastructure Security Validation
```yaml
- job: InfrastructureSecurity
  displayName: 'Infrastructure Security Validation'
  steps:
    - task: AzureCLI@2
      displayName: 'Run Checkov security scan'
      inputs:
        azureSubscription: '$(azureSubscription)'
        scriptType: 'bash'
        scriptLocation: 'inlineScript'
        inlineScript: |
          # Install Checkov
          pip install checkov
          
          # Scan Bicep templates
          checkov -f infrastructure/ --framework bicep --soft-fail
          
    - task: AzureCLI@2
      displayName: 'Validate Azure Security Center compliance'
      inputs:
        azureSubscription: '$(azureSubscription)'
        scriptType: 'bash'
        scriptLocation: 'inlineScript'
        inlineScript: |
          # Check Security Center compliance
          az security assessment list --output table
```

## Monitoring and Observability

### Application Performance Monitoring
```csharp
// Application Insights configuration
public class TelemetryService
{
    private readonly TelemetryClient _telemetryClient;
    
    public TelemetryService(TelemetryClient telemetryClient)
    {
        _telemetryClient = telemetryClient;
    }
    
    public void TrackSearchQuery(string municipality, string query, double responseTime, int resultCount)
    {
        _telemetryClient.TrackEvent("SearchQuery", new Dictionary<string, string>
        {
            ["Municipality"] = municipality,
            ["Query"] = query,
            ["ResultCount"] = resultCount.ToString()
        }, new Dictionary<string, double>
        {
            ["ResponseTime"] = responseTime
        });
    }
    
    public void TrackDocumentProcessing(string municipality, string fileName, bool success, double processingTime)
    {
        _telemetryClient.TrackEvent("DocumentProcessing", new Dictionary<string, string>
        {
            ["Municipality"] = municipality,
            ["FileName"] = fileName,
            ["Success"] = success.ToString()
        }, new Dictionary<string, double>
        {
            ["ProcessingTime"] = processingTime
        });
    }
}
```

### Infrastructure Monitoring
```json
{
  "monitoringConfiguration": {
    "logAnalyticsWorkspace": {
      "name": "law-municipal-search",
      "retentionDays": 90,
      "dailyQuotaGb": 5
    },
    "applicationInsights": {
      "samplingPercentage": 100,
      "enableLiveMetrics": true,
      "enableProfiler": true,
      "enableSnapshot": true
    },
    "alertRules": [
      {
        "name": "High Error Rate",
        "severity": 2,
        "condition": "requests/resultCode >= 400 | summarize count() | where count_ > 10",
        "frequency": "PT5M",
        "timeWindow": "PT15M"
      },
      {
        "name": "High Response Time",
        "severity": 3,
        "condition": "requests | summarize avg(duration) | where avg_duration > 2000",
        "frequency": "PT5M",
        "timeWindow": "PT10M"
      }
    ]
  }
}
```

## Automated Testing Strategy

### Test Pipeline Integration
```yaml
- stage: Test
  displayName: 'Comprehensive Testing'
  dependsOn: Build
  
  jobs:
    - job: UnitTests
      displayName: 'Unit Tests'
      steps:
        - task: DotNetCoreCLI@2
          displayName: 'Run unit tests'
          inputs:
            command: 'test'
            projects: 'tests/unit/**/*.csproj'
            arguments: '--collect "Code coverage" --logger trx --results-directory $(Common.TestResultsDirectory)'
            
    - job: IntegrationTests
      displayName: 'Integration Tests'
      services:
        azureTestEnvironment: testEnvironment
      steps:
        - task: DotNetCoreCLI@2
          displayName: 'Run integration tests'
          inputs:
            command: 'test'
            projects: 'tests/integration/**/*.csproj'
            arguments: '--collect "Code coverage" --logger trx'
            
    - job: LoadTests
      displayName: 'Performance Load Tests'
      steps:
        - task: AzureLoadTest@1
          displayName: 'Run load tests'
          inputs:
            azureSubscription: '$(azureSubscription)'
            loadTestConfigFile: 'tests/load/loadtest.yaml'
            resourceGroup: 'rg-municipal-search-test'
            loadTestResource: 'lt-municipal-search'
```

This comprehensive DevOps architecture ensures reliable, secure, and efficient deployment of the Municipal Document Search System across multiple environments with proper monitoring, testing, and compliance measures.