# Infrastructure Setup Guide

This guide provides comprehensive instructions for setting up the Azure infrastructure required for the UDO Assistant application.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Azure Resource Overview](#azure-resource-overview)
3. [Environment Setup](#environment-setup)
4. [Infrastructure Deployment](#infrastructure-deployment)
5. [Post-Deployment Configuration](#post-deployment-configuration)
6. [Validation and Testing](#validation-and-testing)
7. [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Tools

- **Azure CLI** (version 2.53.0 or later)
- **Bicep CLI** (installed via Azure CLI)
- **PowerShell** 7.0+ (for Windows) or **Bash** (for Linux/macOS)
- **jq** (JSON processor)
- **curl** (for health checks)
- **Git** (for source code management)

### Azure Permissions

Ensure you have the following permissions in your Azure subscription:

- **Contributor** role at the subscription or resource group level
- **Key Vault Administrator** role for secrets management
- **Storage Blob Data Contributor** role for storage operations
- **Cosmos DB Account Reader Role** for database operations

### Installation Commands

```bash
# Install Azure CLI (Ubuntu/Debian)
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

# Install Azure CLI (Windows)
winget install Microsoft.AzureCLI

# Install Azure CLI (macOS)
brew install azure-cli

# Install Bicep CLI
az bicep install

# Install jq (Ubuntu/Debian)
sudo apt-get install jq

# Install jq (Windows)
winget install jqlang.jq

# Install jq (macOS)
brew install jq
```

## Azure Resource Overview

The UDO Assistant infrastructure includes the following Azure resources:

### Core Services

| Service | Purpose | SKU/Tier | Environment Scaling |
|---------|---------|----------|---------------------|
| **App Service Plan** | Web application hosting | B1 (dev) / P1v2 (staging) / P2v2 (prod) | Auto-scaling enabled in prod |
| **Web App** | Node.js application | Linux containers | Blue-green deployment support |
| **Cosmos DB** | Document database | Serverless | Automatic scaling |
| **Azure Storage** | Document and static file storage | Standard_LRS | Geo-redundant in prod |
| **Azure AI Search** | Document search and indexing | Basic (dev) / Standard (prod) | Semantic search enabled |
| **Key Vault** | Secrets management | Standard | Soft delete enabled |
| **Application Insights** | Monitoring and logging | Per-GB pricing | 90-day retention |

### Supporting Services

| Service | Purpose | Configuration |
|---------|---------|---------------|
| **Container Registry** | Docker image storage | Premium (prod) / Basic (dev) |
| **CDN Profile** | Content delivery | Standard Microsoft |
| **API Management** | API gateway (prod only) | Developer tier |
| **Log Analytics** | Centralized logging | 90-day retention |

### Network Architecture

```mermaid
graph TB
    Internet[Internet] --> CDN[Azure CDN]
    Internet --> APIM[API Management]
    CDN --> WebApp[App Service]
    APIM --> WebApp
    WebApp --> KeyVault[Key Vault]
    WebApp --> Storage[Blob Storage]
    WebApp --> Cosmos[Cosmos DB]
    WebApp --> Search[AI Search]
    WebApp --> AppInsights[Application Insights]
    AppInsights --> LogAnalytics[Log Analytics]
```

## Environment Setup

### Development Environment

```bash
# Resource naming convention
APP_NAME="udo-assistant"
ENVIRONMENT="dev"
RESOURCE_GROUP="rg-${APP_NAME}-${ENVIRONMENT}"
LOCATION="eastus2"

# Create resource group
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION
```

### Staging Environment

```bash
# Resource naming convention
APP_NAME="udo-assistant"
ENVIRONMENT="staging"
RESOURCE_GROUP="rg-${APP_NAME}-${ENVIRONMENT}"
LOCATION="eastus2"

# Create resource group
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION
```

### Production Environment

```bash
# Resource naming convention
APP_NAME="udo-assistant"
ENVIRONMENT="prod"
RESOURCE_GROUP="rg-${APP_NAME}-${ENVIRONMENT}"
LOCATION="eastus2"

# Create resource group
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION
```

## Infrastructure Deployment

### Method 1: PowerShell Script (Recommended)

```powershell
# Navigate to deployment directory
cd deployment/scripts

# Deploy development environment
./deploy.ps1 -Environment "dev" -ResourceGroupName "rg-udo-assistant-dev" -Location "eastus2"

# Deploy staging environment
./deploy.ps1 -Environment "staging" -ResourceGroupName "rg-udo-assistant-staging" -Location "eastus2"

# Deploy production environment (with approval)
./deploy.ps1 -Environment "prod" -ResourceGroupName "rg-udo-assistant-prod" -Location "eastus2"
```

### Method 2: Bash Script

```bash
# Navigate to deployment directory
cd deployment/scripts

# Make script executable
chmod +x deploy.sh

# Deploy development environment
./deploy.sh -e dev -g rg-udo-assistant-dev -l eastus2

# Deploy staging environment
./deploy.sh -e staging -g rg-udo-assistant-staging -l eastus2

# Deploy production environment
./deploy.sh -e prod -g rg-udo-assistant-prod -l eastus2 -f
```

### Method 3: Azure CLI Direct

```bash
# Validate template
az deployment group validate \
  --resource-group rg-udo-assistant-dev \
  --template-file deployment/bicep/main.bicep \
  --parameters deployment/bicep/parameters/dev.bicepparam

# Deploy infrastructure
DEPLOYMENT_NAME="udo-assistant-dev-$(date +%Y%m%d-%H%M%S)"
az deployment group create \
  --resource-group rg-udo-assistant-dev \
  --template-file deployment/bicep/main.bicep \
  --parameters deployment/bicep/parameters/dev.bicepparam \
  --name $DEPLOYMENT_NAME
```

### Deployment Validation

```bash
# Check deployment status
az deployment group show \
  --resource-group rg-udo-assistant-dev \
  --name $DEPLOYMENT_NAME \
  --query "properties.provisioningState" -o tsv

# Get deployment outputs
az deployment group show \
  --resource-group rg-udo-assistant-dev \
  --name $DEPLOYMENT_NAME \
  --query "properties.outputs" -o json
```

## Post-Deployment Configuration

### 1. Key Vault Secrets

```bash
# Get Key Vault name
KEY_VAULT_NAME=$(az keyvault list --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)

# Set OpenAI API Key (required)
az keyvault secret set \
  --vault-name $KEY_VAULT_NAME \
  --name "openai-api-key" \
  --value "sk-your-openai-api-key"

# Set additional API keys if needed
az keyvault secret set \
  --vault-name $KEY_VAULT_NAME \
  --name "external-api-key" \
  --value "your-external-api-key"
```

### 2. Database Initialization

```bash
# Get Cosmos DB connection details
COSMOS_ACCOUNT=$(az cosmosdb list --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)
COSMOS_CONNECTION_STRING=$(az cosmosdb keys list \
  --resource-group rg-udo-assistant-dev \
  --name $COSMOS_ACCOUNT \
  --type connection-strings \
  --query "connectionStrings[0].connectionString" -o tsv)

# Initialize database (run from backend directory)
cd backend
npm run migrate -- --connection-string "$COSMOS_CONNECTION_STRING"
npm run seed -- --connection-string "$COSMOS_CONNECTION_STRING"
```

### 3. Search Index Configuration

```bash
# Get Search Service details
SEARCH_SERVICE=$(az search service list --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)
SEARCH_ADMIN_KEY=$(az search admin-key show \
  --resource-group rg-udo-assistant-dev \
  --service-name $SEARCH_SERVICE \
  --query "primaryKey" -o tsv)

# Create search indexes (run from backend directory)
cd backend
npm run create-indexes -- \
  --search-service "$SEARCH_SERVICE" \
  --admin-key "$SEARCH_ADMIN_KEY"
```

### 4. CDN Configuration

```bash
# Get CDN endpoint
CDN_PROFILE=$(az cdn profile list --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)
CDN_ENDPOINT=$(az cdn endpoint list \
  --resource-group rg-udo-assistant-dev \
  --profile-name $CDN_PROFILE \
  --query "[0].name" -o tsv)

# Configure custom domain (optional)
az cdn custom-domain create \
  --resource-group rg-udo-assistant-dev \
  --profile-name $CDN_PROFILE \
  --endpoint-name $CDN_ENDPOINT \
  --name "custom-domain" \
  --hostname "your-domain.com"
```

### 5. SSL Certificate Setup

```bash
# Enable managed certificate for custom domain
az cdn custom-domain enable-https \
  --resource-group rg-udo-assistant-dev \
  --profile-name $CDN_PROFILE \
  --endpoint-name $CDN_ENDPOINT \
  --name "custom-domain" \
  --certificate-source-parameters certificate-type="Dedicated"
```

## Validation and Testing

### Infrastructure Validation

```bash
# Validate all resources are created
az resource list --resource-group rg-udo-assistant-dev --output table

# Check App Service status
WEB_APP_NAME=$(az webapp list --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)
az webapp show --resource-group rg-udo-assistant-dev --name $WEB_APP_NAME --query "state" -o tsv

# Check database connectivity
az cosmosdb database show \
  --account-name $COSMOS_ACCOUNT \
  --resource-group rg-udo-assistant-dev \
  --name "udo-assistant"

# Check storage account
STORAGE_ACCOUNT=$(az storage account list --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)
az storage container list --account-name $STORAGE_ACCOUNT --output table
```

### Health Checks

```bash
# Get application URL
APP_URL="https://$WEB_APP_NAME.azurewebsites.net"

# Health check endpoint
curl -f "$APP_URL/health" || echo "Health check failed"

# API endpoint test
curl -f "$APP_URL/api/v1/municipalities" || echo "API test failed"

# Static content test
curl -f "$APP_URL/" || echo "Static content test failed"
```

### Performance Testing

```bash
# Basic load test using curl
for i in {1..10}; do
  time curl -s "$APP_URL/api/v1/municipalities" > /dev/null
done

# Advanced load testing with k6 (if installed)
k6 run --vus 10 --duration 30s tests/performance/load-test.js
```

## Troubleshooting

### Common Issues

#### 1. Deployment Fails with Resource Conflict

```bash
# Check for existing resources
az resource list --resource-group rg-udo-assistant-dev --output table

# Clean up failed deployment
az deployment group delete \
  --resource-group rg-udo-assistant-dev \
  --name $DEPLOYMENT_NAME

# Retry deployment with unique names
```

#### 2. Key Vault Access Denied

```bash
# Check current user
az account show --query "user.name" -o tsv

# Grant Key Vault access
USER_OBJECT_ID=$(az ad signed-in-user show --query "objectId" -o tsv)
az keyvault set-policy \
  --name $KEY_VAULT_NAME \
  --object-id $USER_OBJECT_ID \
  --secret-permissions get list set delete
```

#### 3. Cosmos DB Connection Issues

```bash
# Check Cosmos DB firewall rules
az cosmosdb show --resource-group rg-udo-assistant-dev --name $COSMOS_ACCOUNT --query "ipRules"

# Add current IP to firewall
CURRENT_IP=$(curl -s https://api.ipify.org)
az cosmosdb network-rule add \
  --resource-group rg-udo-assistant-dev \
  --name $COSMOS_ACCOUNT \
  --ip-address $CURRENT_IP
```

#### 4. App Service Won't Start

```bash
# Check application logs
az webapp log tail --resource-group rg-udo-assistant-dev --name $WEB_APP_NAME

# Check application settings
az webapp config appsettings list --resource-group rg-udo-assistant-dev --name $WEB_APP_NAME

# Restart application
az webapp restart --resource-group rg-udo-assistant-dev --name $WEB_APP_NAME
```

### Diagnostic Commands

```bash
# Check resource health
az resource list --resource-group rg-udo-assistant-dev \
  --query "[].{Name:name,Type:type,Location:location,Status:properties.provisioningState}" \
  --output table

# Monitor deployment progress
az deployment group list --resource-group rg-udo-assistant-dev \
  --query "[].{Name:name,State:properties.provisioningState,Timestamp:properties.timestamp}" \
  --output table

# Check Application Insights for errors
APP_INSIGHTS_NAME=$(az monitor app-insights component list \
  --resource-group rg-udo-assistant-dev --query "[0].name" -o tsv)
az monitor app-insights query \
  --app $APP_INSIGHTS_NAME \
  --analytics-query "exceptions | limit 10"
```

### Support and Documentation

- **Azure CLI Reference**: [docs.microsoft.com/cli/azure](https://docs.microsoft.com/cli/azure)
- **Bicep Documentation**: [docs.microsoft.com/azure/azure-resource-manager/bicep](https://docs.microsoft.com/azure/azure-resource-manager/bicep)
- **App Service Troubleshooting**: [docs.microsoft.com/azure/app-service](https://docs.microsoft.com/azure/app-service)
- **Cosmos DB Troubleshooting**: [docs.microsoft.com/azure/cosmos-db](https://docs.microsoft.com/azure/cosmos-db)

---

**Next Steps**: After successful infrastructure deployment, proceed to [Application Deployment Guide](application-deployment.md) for deploying the application code.