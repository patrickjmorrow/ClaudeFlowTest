# UDO Search Assistant - Azure Infrastructure

This directory contains Azure Bicep templates and deployment scripts for the UDO Search Assistant infrastructure.

## Architecture Overview

The infrastructure deploys a complete Azure solution including:

### Core Services
- **App Service Plan**: Hosts web application and API functions
- **Web App**: React-based frontend application
- **Function App**: Node.js backend API with serverless functions
- **Cosmos DB**: MongoDB API for storing municipalities, documents, and search queries
- **Cognitive Search**: AI-powered search service with semantic capabilities
- **OpenAI Service**: GPT-4 and embedding models for intelligent responses

### Security & Networking
- **Key Vault**: Secure storage for secrets and certificates
- **Virtual Network**: Private network with subnet isolation
- **Private Endpoints**: Secure private connectivity to services
- **Application Gateway**: Load balancer with Web Application Firewall (staging/prod)
- **Network Security Groups**: Traffic filtering and security rules

### Monitoring & Management
- **Application Insights**: Application performance monitoring
- **Log Analytics**: Centralized logging and analytics
- **Diagnostic Settings**: Comprehensive logging for all services
- **Alert Rules**: Automated monitoring and notifications

## Directory Structure

```
infrastructure/
├── main.bicep                    # Main deployment template
├── modules/                      # Modular Bicep templates
│   ├── networking.bicep         # VNet, subnets, NSGs
│   ├── keyVault.bicep          # Key Vault configuration
│   ├── storage.bicep           # Storage account and containers
│   ├── monitoring.bicep        # Application Insights & Log Analytics
│   ├── cosmosDB.bicep          # Cosmos DB with MongoDB API
│   ├── cognitiveSearch.bicep   # Azure Cognitive Search
│   ├── openAI.bicep            # OpenAI service and model deployments
│   ├── appService.bicep        # App Service Plan, Web App, Function App
│   └── applicationGateway.bicep # Application Gateway with WAF
├── parameters/                  # Environment-specific parameters
│   ├── dev.parameters.json     # Development environment
│   ├── staging.parameters.json # Staging environment
│   └── prod.parameters.json    # Production environment
├── scripts/                    # Deployment and management scripts
│   ├── deploy.sh              # Infrastructure deployment script
│   └── destroy.sh             # Infrastructure cleanup script
└── README.md                  # This file
```

## Environment Configurations

### Development (dev)
- **SKU**: Basic tier for cost optimization
- **Scale**: Single instance for most services
- **Features**: Basic monitoring, no Application Gateway
- **Cost**: ~$150-200/month

### Staging (staging)
- **SKU**: Standard tier with moderate performance
- **Scale**: Limited redundancy for testing
- **Features**: Application Gateway with WAF, enhanced monitoring
- **Cost**: ~$300-400/month

### Production (prod)
- **SKU**: Premium tier with high availability
- **Scale**: Multi-instance with auto-scaling
- **Features**: Full security, Application Gateway, comprehensive monitoring
- **Cost**: ~$800-1200/month (depends on usage)

## Quick Start

### Prerequisites
- Azure CLI installed and configured
- Azure subscription with Contributor permissions
- Bicep CLI (automatically installed with Azure CLI)

### Deploy Infrastructure

1. **Clone and navigate to infrastructure directory**
   ```bash
   cd udo-search-assistant/infrastructure
   ```

2. **Login to Azure**
   ```bash
   az login
   az account set --subscription "your-subscription-id"
   ```

3. **Deploy to development**
   ```bash
   ./scripts/deploy.sh dev
   ```

4. **Deploy to staging**
   ```bash
   ./scripts/deploy.sh staging
   ```

5. **Deploy to production**
   ```bash
   ./scripts/deploy.sh prod
   ```

### Custom Resource Group
```bash
./scripts/deploy.sh prod my-custom-resource-group
```

## Post-Deployment Configuration

After infrastructure deployment, complete these steps:

### 1. Configure Secrets in Key Vault
```bash
# Add OpenAI API key
az keyvault secret set --vault-name "your-keyvault" --name "OpenAIApiKey" --value "your-api-key"

# Add Cosmos DB connection string
az keyvault secret set --vault-name "your-keyvault" --name "CosmosDBConnectionString" --value "your-connection-string"

# Add Search service admin key
az keyvault secret set --vault-name "your-keyvault" --name "SearchServiceApiKey" --value "your-search-key"
```

### 2. Configure App Service Settings
Update the Function App configuration to reference Key Vault secrets:
```bash
az functionapp config appsettings set --name "your-function-app" --resource-group "your-rg" --settings \
  "OPENAI_API_KEY=@Microsoft.KeyVault(VaultName=your-keyvault;SecretName=OpenAIApiKey)" \
  "COSMOSDB_CONNECTION_STRING=@Microsoft.KeyVault(VaultName=your-keyvault;SecretName=CosmosDBConnectionString)"
```

### 3. Set Up Cognitive Search
- Create search indexes for document retrieval
- Configure semantic search capabilities
- Set up indexers for automated document processing

### 4. Configure Custom Domain (Production)
```bash
# Add custom domain to Application Gateway
az network application-gateway http-listener create --name "custom-listener" \
  --frontend-port "port_443" --host-name "your-domain.com"
```

## Monitoring and Management

### View Deployment Status
```bash
# Check deployment progress
az deployment sub show --name "udo-search-prod-20240101-123456"

# View resource group resources
az resource list --resource-group "udo-prod-rg" --output table
```

### Monitor Application Health
- **Application Insights**: View performance metrics and errors
- **Log Analytics**: Query logs and create custom dashboards
- **Alert Rules**: Automatic notifications for issues

### Cost Management
```bash
# View cost analysis
az consumption usage list --start-date "2024-01-01" --end-date "2024-01-31"

# Set up budget alerts
az consumption budget create --account-name "your-billing-account" \
  --budget-name "udo-monthly-budget" --amount 1000 --time-grain "Monthly"
```

## Cleanup

### Destroy Environment
```bash
# Destroy development environment
./scripts/destroy.sh dev

# Destroy with confirmation prompts
./scripts/destroy.sh prod
```

⚠️ **Warning**: Destruction is permanent and cannot be undone!

## Security Best Practices

### Network Security
- All services use private endpoints when possible
- Network Security Groups restrict traffic flow
- Application Gateway provides WAF protection
- VNet integration isolates application traffic

### Identity and Access
- Managed identities for service-to-service authentication
- Key Vault for secure secret storage
- RBAC for granular access control
- Audit logging for all access attempts

### Data Protection
- Encryption at rest for all storage services
- TLS 1.2+ for all network communications
- Backup and disaster recovery configured
- Soft delete enabled for critical resources

## Troubleshooting

### Common Issues

**1. Deployment Fails with Resource Name Conflicts**
```bash
# Check for existing resources with similar names
az resource list --name "*udo-dev*" --output table
```

**2. Private Endpoint DNS Resolution**
```bash
# Verify private DNS zone configuration
az network private-dns zone list --resource-group "udo-dev-rg"
```

**3. Application Gateway Health Probe Failures**
```bash
# Check backend health
az network application-gateway show-backend-health --name "udo-prod-agw" --resource-group "udo-prod-rg"
```

### Validation Commands
```bash
# Validate Bicep template
az bicep build --file main.bicep --stdout

# Test deployment without creating resources
az deployment sub validate --location "East US" \
  --template-file main.bicep \
  --parameters @parameters/dev.parameters.json
```

## Support and Contributions

### Getting Help
- Review Azure documentation for specific services
- Check deployment logs for error details
- Verify parameter file configurations
- Ensure proper Azure CLI permissions

### Making Changes
1. Test changes in development environment first
2. Validate Bicep templates before deployment
3. Use parameter files for environment differences
4. Document any infrastructure modifications

## Next Steps

After successful infrastructure deployment:
1. Deploy application code to Web App and Function App
2. Configure CI/CD pipelines for automated deployments
3. Set up monitoring dashboards and alerts
4. Test disaster recovery procedures
5. Implement backup strategies
6. Configure scaling policies based on usage patterns

For application deployment instructions, see the main project README.md file.