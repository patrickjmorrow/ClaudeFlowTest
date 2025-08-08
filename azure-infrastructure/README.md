# UDO Design Manual Assistant - Azure Infrastructure

This repository contains Azure Bicep templates for deploying the UDO Design Manual Assistant webapp infrastructure to Microsoft Azure.

## Architecture Overview

The infrastructure consists of the following Azure resources:

### Core Services
- **App Service Plan & App Service** - Hosts the Node.js backend and React frontend
- **Azure Functions** - Handles background document processing and AI operations
- **CosmosDB** - Stores municipality data, user sessions, and application metadata
- **Storage Account** - Stores documents, processed files, and static assets

### AI & Search Services
- **Azure OpenAI Service** - Provides GPT-4, GPT-3.5-turbo, and text-embedding-ada-002 models
- **Azure AI Search** - Enables vector search and RAG (Retrieval Augmented Generation)
- **Form Recognizer** - Processes and extracts data from documents

### Infrastructure Services
- **Key Vault** - Securely stores API keys, connection strings, and secrets
- **Service Bus** - Manages async processing queues and event messaging
- **Application Insights** - Provides monitoring, logging, and analytics
- **Log Analytics Workspace** - Centralizes log storage and analysis

### Security & Monitoring
- Private endpoints (configurable for production environments)
- Managed identities for secure service-to-service communication
- Comprehensive monitoring and alerting
- Backup and disaster recovery configurations

## Repository Structure

```
azure-infrastructure/
├── main.bicep                     # Main orchestration template
├── modules/                       # Modular Bicep templates
│   ├── app-service.bicep         # App Service and hosting plan
│   ├── cognitive-services.bicep  # OpenAI and AI Search services
│   ├── database.bicep            # CosmosDB configuration
│   ├── functions.bicep           # Azure Functions setup
│   ├── key-vault.bicep           # Key Vault and secrets
│   ├── monitoring.bicep          # Application Insights and alerts
│   ├── service-bus.bicep         # Service Bus queues and topics
│   └── storage.bicep             # Storage account and containers
├── parameters/                   # Environment-specific parameters
│   ├── dev.parameters.json       # Development environment
│   └── prod.parameters.json      # Production environment
├── scripts/                      # Deployment and setup scripts
│   ├── deploy.sh                 # Main deployment script
│   └── setup-search-index.ps1   # Search index configuration
└── README.md                     # This file
```

## Prerequisites

Before deploying, ensure you have:

1. **Azure CLI** installed and logged in
   ```bash
   az login
   ```

2. **Bicep CLI** installed (can be installed via Azure CLI)
   ```bash
   az bicep install
   ```

3. **Required Azure permissions**:
   - Contributor or Owner role on the target subscription/resource group
   - Permission to create service principals (for managed identities)

4. **Secrets prepared**:
   - Database admin password
   - OpenAI API key

## Quick Start

### 1. Clone and Navigate

```bash
git clone <repository-url>
cd azure-infrastructure
```

### 2. Configure Parameters

Edit the parameter files for your environment:

**For Development:**
```bash
cp parameters/dev.parameters.json parameters/dev.parameters.local.json
# Edit dev.parameters.local.json with your specific values
```

**For Production:**
```bash
cp parameters/prod.parameters.json parameters/prod.parameters.local.json
# Edit prod.parameters.local.json with your specific values
```

### 3. Deploy Infrastructure

**Development Environment:**
```bash
./scripts/deploy.sh -e dev -g udo-dev-rg -l eastus2
```

**Production Environment:**
```bash
./scripts/deploy.sh -e prod -g udo-prod-rg -l eastus2 -f
```

## Deployment Options

### Command Line Options

```bash
./scripts/deploy.sh [OPTIONS]

Options:
  -e, --environment ENVIRONMENT    Environment (dev, staging, prod) [default: dev]
  -l, --location LOCATION         Azure region [default: eastus2]
  -g, --resource-group RG_NAME    Resource group name (required)
  -s, --subscription SUBSCRIPTION Subscription ID (optional)
  -w, --skip-what-if              Skip what-if analysis
  -d, --dry-run                   Perform what-if analysis only
  -f, --force                     Force deployment without confirmation
  -h, --help                      Show help message
```

### Environment-Specific Configurations

#### Development Environment
- **App Service Plan**: B1 (Basic)
- **Private Endpoints**: Disabled
- **Auto-scaling**: Disabled
- **Backup Retention**: 7 days
- **Cost Optimized**: Yes

#### Production Environment
- **App Service Plan**: P1v2 (Premium)
- **Private Endpoints**: Enabled
- **Auto-scaling**: Enabled (1-10 instances)
- **Backup Retention**: 30 days
- **High Availability**: Enabled

## Post-Deployment Configuration

After successful deployment, complete these steps:

### 1. Configure Application Settings

Update your application with the following connection strings and endpoints:

```bash
# Get deployment outputs
az deployment group show --resource-group <rg-name> --name <deployment-name> --query properties.outputs
```

### 2. Upload Initial Documents

```bash
# Upload documents to the storage account
az storage blob upload-batch --destination documents --source ./initial-documents --account-name <storage-account-name>
```

### 3. Configure Search Index

The search index is automatically configured during deployment, but you can verify:

```bash
# Check indexer status
az search indexer show --service-name <search-service-name> --name udo-documents-indexer
```

### 4. Deploy Application Code

Deploy your application code to the App Service:

```bash
# Using Azure CLI
az webapp deployment source config-zip --resource-group <rg-name> --name <app-name> --src app.zip

# Or using Git deployment
az webapp deployment source config --resource-group <rg-name> --name <app-name> --repo-url <git-url> --branch main
```

### 5. Configure Custom Domain (Production)

```bash
# Add custom domain
az webapp config hostname add --webapp-name <app-name> --resource-group <rg-name> --hostname <custom-domain>

# Configure SSL
az webapp config ssl bind --certificate-thumbprint <thumbprint> --ssl-type SNI --name <app-name> --resource-group <rg-name>
```

## Monitoring and Maintenance

### Application Insights

The deployment includes comprehensive monitoring:

- Application performance monitoring
- Custom dashboards
- Alerts for high CPU, memory, failures, and response time
- Availability tests

### Access Monitoring Dashboard

1. Go to Azure Portal
2. Navigate to Application Insights resource
3. Open the "UDO Dashboard" from the dashboards section

### Set Up Alerts

Key alerts are automatically configured:
- High CPU usage (>80%)
- High memory usage (>80%)
- Application failures (>10/5min)
- High response time (>5s)
- Availability test failures

### Log Analysis

Query logs using Kusto Query Language (KQL) in Application Insights:

```kusto
// Request volume over time
requests
| where timestamp > ago(1h)
| summarize RequestCount = count() by bin(timestamp, 5m)
| render timechart

// Error analysis
exceptions
| where timestamp > ago(1d)
| summarize ErrorCount = count() by type, bin(timestamp, 1h)
| render columnchart
```

## Cost Optimization

### Development Environment
- Uses Basic App Service Plan (B1)
- Serverless CosmosDB
- Standard Storage (LRS)
- Basic Application Insights

**Estimated Monthly Cost**: $50-100

### Production Environment
- Uses Premium App Service Plan (P1v2)
- Provisioned CosmosDB throughput
- Premium Storage with geo-redundancy
- Enterprise Application Insights

**Estimated Monthly Cost**: $200-500

### Cost Reduction Tips

1. **Use consumption-based pricing** where possible
2. **Set up spending alerts** in Azure Cost Management
3. **Schedule automatic shutdown** for non-production resources
4. **Right-size resources** based on actual usage
5. **Use reserved instances** for predictable workloads

## Security Best Practices

### Implemented Security Features

1. **Managed Identities** - No hardcoded credentials
2. **Key Vault Integration** - Centralized secret management
3. **Private Endpoints** - Secure network communication (prod)
4. **HTTPS Enforcement** - TLS 1.2 minimum
5. **RBAC** - Role-based access control
6. **Monitoring** - Comprehensive audit logging

### Additional Security Recommendations

1. **Enable Azure Defender** for all resource types
2. **Configure Network Security Groups** for additional network isolation
3. **Regular security assessments** using Azure Security Center
4. **Implement backup and disaster recovery** procedures
5. **Keep all services updated** to latest versions

## Troubleshooting

### Common Issues

#### Deployment Failures

1. **Insufficient Permissions**
   ```bash
   # Check current permissions
   az role assignment list --assignee $(az account show --query user.name --output tsv)
   ```

2. **Resource Name Conflicts**
   - Resource names must be globally unique
   - Modify the `resourceToken` in templates if needed

3. **Quota Limits**
   ```bash
   # Check current quotas
   az vm list-usage --location eastus2
   ```

#### Post-Deployment Issues

1. **App Service Not Starting**
   ```bash
   # Check app service logs
   az webapp log download --resource-group <rg-name> --name <app-name>
   ```

2. **Search Index Not Populated**
   ```bash
   # Check indexer status
   az search indexer status --service-name <search-service> --name udo-documents-indexer
   ```

3. **Function App Not Responding**
   ```bash
   # Restart function app
   az functionapp restart --resource-group <rg-name> --name <function-name>
   ```

### Getting Help

1. **Check deployment logs** in Azure Portal
2. **Review Application Insights** for runtime issues
3. **Enable diagnostic settings** for detailed logging
4. **Contact Azure Support** for platform-specific issues

## CI/CD Integration

### Azure DevOps Pipeline

```yaml
# azure-pipelines.yml
trigger:
  branches:
    include:
    - main
  paths:
    include:
    - azure-infrastructure/*

variables:
  azureServiceConnection: 'Azure-Service-Connection'
  resourceGroupName: 'udo-prod-rg'
  location: 'eastus2'

stages:
- stage: Validate
  jobs:
  - job: ValidateBicep
    steps:
    - task: AzureCLI@2
      inputs:
        azureSubscription: $(azureServiceConnection)
        scriptType: bash
        scriptLocation: inlineScript
        inlineScript: |
          az bicep build --file azure-infrastructure/main.bicep

- stage: Deploy
  dependsOn: Validate
  jobs:
  - deployment: DeployInfrastructure
    environment: 'production'
    strategy:
      runOnce:
        deploy:
          steps:
          - task: AzureCLI@2
            inputs:
              azureSubscription: $(azureServiceConnection)
              scriptType: bash
              scriptLocation: scriptPath
              scriptPath: azure-infrastructure/scripts/deploy.sh
              arguments: -e prod -g $(resourceGroupName) -l $(location) -f
```

### GitHub Actions

```yaml
# .github/workflows/deploy-infrastructure.yml
name: Deploy Infrastructure

on:
  push:
    branches: [main]
    paths: ['azure-infrastructure/**']

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    
    - name: Azure Login
      uses: azure/login@v1
      with:
        creds: ${{ secrets.AZURE_CREDENTIALS }}
    
    - name: Deploy Infrastructure
      run: |
        chmod +x azure-infrastructure/scripts/deploy.sh
        ./azure-infrastructure/scripts/deploy.sh -e prod -g udo-prod-rg -f
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly in development environment
5. Create a pull request

### Development Guidelines

- Follow Bicep best practices
- Include parameter descriptions
- Add appropriate tags
- Test all changes in development first
- Update documentation for new features

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:

1. **Issues**: Create GitHub issues for bugs and feature requests
2. **Documentation**: Check Azure Bicep documentation
3. **Community**: Join Azure community forums
4. **Professional Support**: Contact Azure Support for production issues