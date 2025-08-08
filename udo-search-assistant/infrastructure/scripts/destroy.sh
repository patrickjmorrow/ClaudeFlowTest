#!/bin/bash

# UDO Search Assistant Infrastructure Destruction Script
# Usage: ./destroy.sh <environment> [resource-group-name]
# Example: ./destroy.sh dev
#          ./destroy.sh staging udo-staging-custom-rg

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
    echo "         $0 staging udo-staging-custom-rg"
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

# Set resource group name
if [ -n "$CUSTOM_RG_NAME" ]; then
    RESOURCE_GROUP_NAME="$CUSTOM_RG_NAME"
else
    RESOURCE_GROUP_NAME="udo-${ENVIRONMENT}-rg"
fi

log "Starting destruction for environment: $ENVIRONMENT"
log "Subscription ID: $SUBSCRIPTION_ID"
log "Resource Group: $RESOURCE_GROUP_NAME"

# Login check
log "Checking Azure CLI login status..."
if ! az account show &> /dev/null; then
    warn "Not logged in to Azure CLI. Please login:"
    az login
fi

# Set subscription
log "Setting subscription: $SUBSCRIPTION_ID"
az account set --subscription "$SUBSCRIPTION_ID"

# Check if resource group exists
if ! az group show --name "$RESOURCE_GROUP_NAME" &> /dev/null; then
    warn "Resource group '$RESOURCE_GROUP_NAME' does not exist"
    log "Nothing to destroy"
    exit 0
fi

# List resources in the group
log "Resources in $RESOURCE_GROUP_NAME:"
az resource list --resource-group "$RESOURCE_GROUP_NAME" --query "[].{Name:name, Type:type}" --output table

# Confirmation prompts
warn "⚠️  WARNING: This will permanently delete ALL resources in the resource group!"
warn "⚠️  This action cannot be undone!"

if [ "$ENVIRONMENT" = "prod" ]; then
    warn "🚨 YOU ARE ABOUT TO DELETE THE PRODUCTION ENVIRONMENT! 🚨"
    echo ""
    read -p "Type 'DELETE-PRODUCTION' to confirm: " PROD_CONFIRM
    if [ "$PROD_CONFIRM" != "DELETE-PRODUCTION" ]; then
        log "Production destruction cancelled"
        exit 0
    fi
fi

read -p "Are you absolutely sure you want to delete resource group '$RESOURCE_GROUP_NAME'? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
    log "Destruction cancelled"
    exit 0
fi

# Final confirmation
read -p "Last chance! Type the environment name '$ENVIRONMENT' to proceed: " FINAL_CONFIRM
if [ "$FINAL_CONFIRM" != "$ENVIRONMENT" ]; then
    log "Destruction cancelled"
    exit 0
fi

# Special handling for certain resources
log "Performing pre-deletion cleanup..."

# Disable soft delete on Key Vault if it exists
KEY_VAULT_NAME=$(az keyvault list --resource-group "$RESOURCE_GROUP_NAME" --query "[0].name" -o tsv 2>/dev/null || echo "")
if [ -n "$KEY_VAULT_NAME" ] && [ "$KEY_VAULT_NAME" != "null" ]; then
    log "Preparing Key Vault '$KEY_VAULT_NAME' for deletion..."
    az keyvault update --name "$KEY_VAULT_NAME" --enable-soft-delete false --enable-purge-protection false || true
fi

# Check for Cosmos DB accounts and warn about data loss
COSMOS_ACCOUNTS=$(az cosmosdb list --resource-group "$RESOURCE_GROUP_NAME" --query "[].name" -o tsv 2>/dev/null || echo "")
if [ -n "$COSMOS_ACCOUNTS" ]; then
    warn "Found Cosmos DB accounts: $COSMOS_ACCOUNTS"
    warn "All data will be permanently lost!"
fi

# Check for Storage accounts and warn about data loss
STORAGE_ACCOUNTS=$(az storage account list --resource-group "$RESOURCE_GROUP_NAME" --query "[].name" -o tsv 2>/dev/null || echo "")
if [ -n "$STORAGE_ACCOUNTS" ]; then
    warn "Found Storage accounts: $STORAGE_ACCOUNTS"
    warn "All stored files and data will be permanently lost!"
fi

# Create backup of important configurations if requested
read -p "Do you want to export resource configurations before deletion? (y/n): " EXPORT_CONFIG
if [ "$EXPORT_CONFIG" = "y" ] || [ "$EXPORT_CONFIG" = "yes" ]; then
    log "Exporting resource configurations..."
    BACKUP_DIR="$INFRA_DIR/backups/${ENVIRONMENT}-$(date +%Y%m%d-%H%M%S)"
    mkdir -p "$BACKUP_DIR"
    
    # Export resource group template
    az group export --name "$RESOURCE_GROUP_NAME" --output-folder "$BACKUP_DIR" || true
    
    # Export Key Vault secrets list (not values)
    if [ -n "$KEY_VAULT_NAME" ] && [ "$KEY_VAULT_NAME" != "null" ]; then
        az keyvault secret list --vault-name "$KEY_VAULT_NAME" --output json > "$BACKUP_DIR/keyvault-secrets.json" || true
    fi
    
    # Export Cosmos DB collections info
    for COSMOS_ACCOUNT in $COSMOS_ACCOUNTS; do
        az cosmosdb mongodb database list --account-name "$COSMOS_ACCOUNT" --resource-group "$RESOURCE_GROUP_NAME" --output json > "$BACKUP_DIR/cosmos-${COSMOS_ACCOUNT}-databases.json" || true
    done
    
    log "Configurations exported to: $BACKUP_DIR"
fi

# Start deletion
log "Starting resource group deletion..."
log "This may take several minutes..."

# Delete the resource group
if az group delete --name "$RESOURCE_GROUP_NAME" --yes --no-wait; then
    log "Deletion initiated successfully"
    log "Monitor progress with: az group show --name '$RESOURCE_GROUP_NAME'"
    
    # Wait for completion with progress
    log "Waiting for deletion to complete..."
    while az group show --name "$RESOURCE_GROUP_NAME" &> /dev/null; do
        echo -n "."
        sleep 10
    done
    echo ""
    
    log "Resource group '$RESOURCE_GROUP_NAME' has been successfully deleted"
    
    # Clean up any remaining soft-deleted resources
    log "Checking for soft-deleted resources..."
    
    # Purge soft-deleted Key Vaults
    SOFT_DELETED_KV=$(az keyvault list-deleted --query "[?properties.tags.Environment=='$ENVIRONMENT'].name" -o tsv 2>/dev/null || echo "")
    for KV in $SOFT_DELETED_KV; do
        log "Purging soft-deleted Key Vault: $KV"
        az keyvault purge --name "$KV" --no-wait || true
    done
    
    # Clean up deployment history
    log "Cleaning up deployment history..."
    DEPLOYMENTS=$(az deployment sub list --query "[?contains(name, 'udo-search-$ENVIRONMENT')].name" -o tsv 2>/dev/null || echo "")
    for DEPLOYMENT in $DEPLOYMENTS; do
        az deployment sub delete --name "$DEPLOYMENT" --no-wait || true
    done
    
    # Create destruction summary
    cat > "$INFRA_DIR/destruction-summary-${ENVIRONMENT}.md" << EOF
# UDO Search Assistant - ${ENVIRONMENT^} Environment Destruction

**Destruction Date:** $(date)
**Environment:** $ENVIRONMENT
**Resource Group:** $RESOURCE_GROUP_NAME

## Resources Destroyed
- All Azure resources in the resource group
- App Service Plan and Web Apps
- Azure Cosmos DB (MongoDB API) - **Data permanently lost**
- Azure Cognitive Search
- Azure OpenAI Service
- Azure Key Vault
- Azure Storage Account - **Files permanently lost**
- Application Insights & Log Analytics
- Virtual Network and all networking components

## Post-Destruction Status
- Resource group: DELETED
- Soft-deleted resources: PURGED
- Deployment history: CLEANED UP

## Recovery
To recreate this environment, run:
\`\`\`bash
./deploy.sh $ENVIRONMENT
\`\`\`

**Note:** All data and configurations are permanently lost and cannot be recovered.
EOF
    
    log "Destruction completed successfully!"
    log "Summary saved to: destruction-summary-${ENVIRONMENT}.md"
    
    # Final cleanup notice
    echo -e "\n${BLUE}=== Post-Destruction Cleanup ===${NC}"
    echo "1. Verify no unexpected charges in Azure billing"
    echo "2. Remove any DNS records pointing to deleted resources"
    echo "3. Update CI/CD pipelines if they referenced these resources"
    echo "4. Notify team members of environment destruction"
    
else
    error "Failed to initiate resource group deletion"
fi

log "Destruction script completed"