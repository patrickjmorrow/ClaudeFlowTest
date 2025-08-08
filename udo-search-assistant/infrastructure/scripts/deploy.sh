#!/bin/bash

# UDO Search Assistant Infrastructure Deployment Script
# Usage: ./deploy.sh <environment> [resource-group-name]
# Example: ./deploy.sh dev
#          ./deploy.sh prod udo-prod-custom-rg

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
log() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
    exit 1
}

usage() {
    echo "Usage: $0 <environment> [resource-group-name]"
    echo "Environments: dev, staging, prod"
    echo "Example: $0 dev"
    echo "         $0 prod udo-prod-custom-rg"
    exit 1
}

# Validate parameters
if [ $# -lt 1 ]; then
    usage
fi

ENVIRONMENT=$1
CUSTOM_RG_NAME=${2:-""}

# Validate environment
case $ENVIRONMENT in
    dev|staging|prod)
        ;;
    *)
        error "Invalid environment: $ENVIRONMENT. Use dev, staging, or prod"
        ;;
esac

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(dirname "$SCRIPT_DIR")"
SUBSCRIPTION_ID=$(az account show --query id -o tsv)
LOCATION="East US"
DEPLOYMENT_NAME="udo-search-${ENVIRONMENT}-$(date +%Y%m%d-%H%M%S)"

# Set resource group name
if [ -n "$CUSTOM_RG_NAME" ]; then
    RESOURCE_GROUP_NAME="$CUSTOM_RG_NAME"
else
    RESOURCE_GROUP_NAME="udo-${ENVIRONMENT}-rg"
fi

PARAMETERS_FILE="$INFRA_DIR/parameters/${ENVIRONMENT}.parameters.json"
MAIN_TEMPLATE="$INFRA_DIR/main.bicep"

log "Starting deployment for environment: $ENVIRONMENT"
log "Subscription ID: $SUBSCRIPTION_ID"
log "Resource Group: $RESOURCE_GROUP_NAME"
log "Location: $LOCATION"
log "Deployment Name: $DEPLOYMENT_NAME"

# Verify files exist
if [ ! -f "$PARAMETERS_FILE" ]; then
    error "Parameters file not found: $PARAMETERS_FILE"
fi

if [ ! -f "$MAIN_TEMPLATE" ]; then
    error "Main template not found: $MAIN_TEMPLATE"
fi

# Login check
log "Checking Azure CLI login status..."
if ! az account show &> /dev/null; then
    warn "Not logged in to Azure CLI. Please login:"
    az login
fi

# Set subscription
log "Setting subscription: $SUBSCRIPTION_ID"
az account set --subscription "$SUBSCRIPTION_ID"

# Validate Bicep template
log "Validating Bicep template..."
if ! az bicep build --file "$MAIN_TEMPLATE" --stdout > /dev/null; then
    error "Bicep template validation failed"
fi

# Pre-deployment validation
log "Running pre-deployment validation..."
VALIDATION_RESULT=$(az deployment sub validate \
    --location "$LOCATION" \
    --template-file "$MAIN_TEMPLATE" \
    --parameters "@$PARAMETERS_FILE" \
    --query "error" \
    -o json)

if [ "$VALIDATION_RESULT" != "null" ]; then
    error "Template validation failed: $VALIDATION_RESULT"
fi

log "Template validation successful"

# Confirm deployment for production
if [ "$ENVIRONMENT" = "prod" ]; then
    warn "You are about to deploy to PRODUCTION environment!"
    read -p "Are you sure you want to continue? (yes/no): " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        log "Deployment cancelled"
        exit 0
    fi
fi

# Deploy infrastructure
log "Starting infrastructure deployment..."
log "This may take 15-30 minutes depending on the environment..."

DEPLOYMENT_OUTPUT=$(az deployment sub create \
    --location "$LOCATION" \
    --name "$DEPLOYMENT_NAME" \
    --template-file "$MAIN_TEMPLATE" \
    --parameters "@$PARAMETERS_FILE" \
    --query "properties.outputs" \
    -o json)

if [ $? -eq 0 ]; then
    log "Deployment completed successfully!"
    
    # Extract and display outputs
    echo -e "\n${BLUE}=== Deployment Outputs ===${NC}"
    echo "$DEPLOYMENT_OUTPUT" | jq -r '
        to_entries[] |
        "\(.key): \(.value.value)"
    '
    
    # Save outputs to file
    OUTPUTS_FILE="$INFRA_DIR/outputs/${ENVIRONMENT}-outputs.json"
    mkdir -p "$(dirname "$OUTPUTS_FILE")"
    echo "$DEPLOYMENT_OUTPUT" > "$OUTPUTS_FILE"
    log "Outputs saved to: $OUTPUTS_FILE"
    
    # Display key URLs
    WEB_APP_URL=$(echo "$DEPLOYMENT_OUTPUT" | jq -r '.webAppUrl.value // empty')
    FUNCTION_APP_URL=$(echo "$DEPLOYMENT_OUTPUT" | jq -r '.functionAppUrl.value // empty')
    
    if [ -n "$WEB_APP_URL" ]; then
        echo -e "\n${GREEN}🌐 Web Application URL: $WEB_APP_URL${NC}"
    fi
    
    if [ -n "$FUNCTION_APP_URL" ]; then
        echo -e "${GREEN}⚡ API Endpoint URL: $FUNCTION_APP_URL${NC}"
    fi
    
    # Post-deployment tasks
    log "Running post-deployment tasks..."
    
    # Create deployment summary
    cat > "$INFRA_DIR/deployment-summary-${ENVIRONMENT}.md" << EOF
# UDO Search Assistant - ${ENVIRONMENT^} Environment Deployment

**Deployment Date:** $(date)
**Deployment Name:** $DEPLOYMENT_NAME
**Environment:** $ENVIRONMENT
**Resource Group:** $RESOURCE_GROUP_NAME
**Location:** $LOCATION

## Resources Deployed
- App Service Plan and Web Apps
- Azure Cosmos DB (MongoDB API)
- Azure Cognitive Search
- Azure OpenAI Service
- Azure Key Vault
- Azure Storage Account
- Application Insights & Log Analytics
- Virtual Network with Private Endpoints
EOF
    
    if [ "$ENVIRONMENT" = "prod" ] || [ "$ENVIRONMENT" = "staging" ]; then
        echo "- Application Gateway with WAF" >> "$INFRA_DIR/deployment-summary-${ENVIRONMENT}.md"
    fi
    
    cat >> "$INFRA_DIR/deployment-summary-${ENVIRONMENT}.md" << EOF

## Key URLs
- Web Application: $WEB_APP_URL
- API Endpoint: $FUNCTION_APP_URL

## Next Steps
1. Configure application settings and secrets in Key Vault
2. Deploy application code to Web App and Function App
3. Upload initial UDO documents to storage
4. Configure Cognitive Search indexes
5. Test application functionality

EOF
    
    log "Deployment summary created: deployment-summary-${ENVIRONMENT}.md"
    
    # Display next steps
    echo -e "\n${BLUE}=== Next Steps ===${NC}"
    echo "1. Review the deployment summary file"
    echo "2. Configure secrets in Azure Key Vault"
    echo "3. Deploy your application code"
    echo "4. Configure DNS if using custom domain"
    echo "5. Set up monitoring alerts"
    
else
    error "Deployment failed!"
fi

log "Deployment script completed"