#!/bin/bash

# UDO Assistant Deployment Script
# This script provides a unified interface for deploying the UDO Assistant to Azure

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
ENVIRONMENT="dev"
RESOURCE_GROUP=""
LOCATION="eastus2"
SUBSCRIPTION_ID=""
FORCE=false
VERBOSE=false
DRY_RUN=false

# Script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

print_usage() {
    cat << EOF
Usage: $0 [OPTIONS]

Deploys the UDO Assistant infrastructure and application to Azure.

OPTIONS:
    -e, --environment ENV       Target environment (dev|staging|prod) [default: dev]
    -g, --resource-group NAME   Resource group name (required)
    -l, --location LOCATION     Azure region [default: eastus2]
    -s, --subscription ID       Azure subscription ID
    -f, --force                 Force deployment without confirmation
    -v, --verbose               Enable verbose output
    -d, --dry-run              Validate templates without deploying
    -h, --help                 Show this help message

EXAMPLES:
    $0 -e dev -g rg-udo-assistant-dev
    $0 -e prod -g rg-udo-assistant-prod -s "12345678-1234-5678-9012-123456789012" -f
    $0 -e staging -g rg-udo-assistant-staging -d

EOF
}

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')] ✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] ⚠️ $1${NC}"
}

log_error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ❌ $1${NC}" >&2
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            shift 2
            ;;
        -g|--resource-group)
            RESOURCE_GROUP="$2"
            shift 2
            ;;
        -l|--location)
            LOCATION="$2"
            shift 2
            ;;
        -s|--subscription)
            SUBSCRIPTION_ID="$2"
            shift 2
            ;;
        -f|--force)
            FORCE=true
            shift
            ;;
        -v|--verbose)
            VERBOSE=true
            shift
            ;;
        -d|--dry-run)
            DRY_RUN=true
            shift
            ;;
        -h|--help)
            print_usage
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            print_usage
            exit 1
            ;;
    esac
done

# Validate required parameters
if [[ -z "$RESOURCE_GROUP" ]]; then
    log_error "Resource group name is required"
    print_usage
    exit 1
fi

if [[ ! "$ENVIRONMENT" =~ ^(dev|staging|prod)$ ]]; then
    log_error "Environment must be one of: dev, staging, prod"
    exit 1
fi

# Set verbose mode
if [[ "$VERBOSE" == true ]]; then
    set -x
fi

check_prerequisites() {
    log "🔍 Checking prerequisites..."
    
    # Check if Azure CLI is installed
    if ! command -v az &> /dev/null; then
        log_error "Azure CLI is not installed. Please install it first."
        exit 1
    fi
    log_success "Azure CLI is installed"
    
    # Check if logged in to Azure
    if ! az account show &> /dev/null; then
        log_error "Not logged in to Azure. Please run 'az login' first."
        exit 1
    fi
    
    local account=$(az account show --query "user.name" -o tsv)
    log_success "Logged in to Azure as: $account"
    
    # Check if Bicep CLI is available
    if ! az bicep version &> /dev/null; then
        log_warning "Bicep CLI is not available. Installing..."
        az bicep install
        log_success "Bicep CLI installed"
    else
        log_success "Bicep CLI is available"
    fi
    
    # Check if jq is available
    if ! command -v jq &> /dev/null; then
        log_error "jq is not installed. Please install it first."
        exit 1
    fi
    log_success "jq is available"
}

set_azure_subscription() {
    if [[ -n "$SUBSCRIPTION_ID" ]]; then
        log "🔄 Setting subscription to: $SUBSCRIPTION_ID"
        az account set --subscription "$SUBSCRIPTION_ID"
        log_success "Subscription set"
    else
        local current_sub=$(az account show --query "name" -o tsv)
        log "ℹ️ Using current subscription: $current_sub"
    fi
}

create_resource_group() {
    log "🔄 Creating resource group: $RESOURCE_GROUP"
    
    if az group exists --name "$RESOURCE_GROUP" | grep -q "true"; then
        log_success "Resource group already exists"
    else
        az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --output table
        log_success "Resource group created"
    fi
}

validate_bicep_templates() {
    log "🔍 Validating Bicep templates..."
    
    local template_path="$ROOT_DIR/deployment/bicep/main.bicep"
    local parameters_path="$ROOT_DIR/deployment/bicep/parameters/$ENVIRONMENT.bicepparam"
    
    if [[ ! -f "$template_path" ]]; then
        log_error "Template file not found: $template_path"
        exit 1
    fi
    
    if [[ ! -f "$parameters_path" ]]; then
        log_error "Parameters file not found: $parameters_path"
        exit 1
    fi
    
    # Validate template
    az deployment group validate \
        --resource-group "$RESOURCE_GROUP" \
        --template-file "$template_path" \
        --parameters "$parameters_path" \
        --output table
    
    log_success "Template validation passed"
}

run_what_if() {
    if [[ "$FORCE" != true ]] && [[ "$DRY_RUN" != true ]]; then
        log "📋 Running what-if deployment..."
        
        az deployment group what-if \
            --resource-group "$RESOURCE_GROUP" \
            --template-file "$ROOT_DIR/deployment/bicep/main.bicep" \
            --parameters "$ROOT_DIR/deployment/bicep/parameters/$ENVIRONMENT.bicepparam" \
            --output table
        
        echo
        read -p "Do you want to continue with the deployment? (y/N): " -n 1 -r
        echo
        
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            log_warning "Deployment cancelled by user"
            exit 0
        fi
    fi
}

deploy_infrastructure() {
    if [[ "$DRY_RUN" == true ]]; then
        log_success "Dry run completed successfully"
        return 0
    fi
    
    log "🚀 Deploying infrastructure..."
    
    local deployment_name="udo-assistant-$ENVIRONMENT-$(date +%Y%m%d-%H%M%S)"
    local template_path="$ROOT_DIR/deployment/bicep/main.bicep"
    local parameters_path="$ROOT_DIR/deployment/bicep/parameters/$ENVIRONMENT.bicepparam"
    
    # Deploy infrastructure
    local deployment_output
    deployment_output=$(az deployment group create \
        --resource-group "$RESOURCE_GROUP" \
        --template-file "$template_path" \
        --parameters "$parameters_path" \
        --name "$deployment_name" \
        --output json)
    
    if [[ $? -eq 0 ]]; then
        log_success "Infrastructure deployment completed"
    else
        log_error "Infrastructure deployment failed"
        exit 1
    fi
    
    # Save deployment outputs
    local outputs_file="$ROOT_DIR/deployment-outputs-$ENVIRONMENT.json"
    echo "$deployment_output" | jq '.properties.outputs' > "$outputs_file"
    log_success "Deployment outputs saved to: $outputs_file"
    
    # Extract and display key outputs
    local web_app_name=$(echo "$deployment_output" | jq -r '.properties.outputs.webAppName.value')
    local web_app_url=$(echo "$deployment_output" | jq -r '.properties.outputs.webAppUrl.value')
    local key_vault_name=$(echo "$deployment_output" | jq -r '.properties.outputs.keyVaultName.value')
    local storage_account=$(echo "$deployment_output" | jq -r '.properties.outputs.storageAccountName.value')
    local cosmos_account=$(echo "$deployment_output" | jq -r '.properties.outputs.cosmosAccountName.value')
    local search_service=$(echo "$deployment_output" | jq -r '.properties.outputs.searchServiceName.value')
    
    echo
    log_success "🎯 Deployment Results:"
    echo "  📱 Web App Name: $web_app_name"
    echo "  🌐 Web App URL: $web_app_url"
    echo "  🔐 Key Vault: $key_vault_name"
    echo "  💾 Storage Account: $storage_account"
    echo "  🗄️  CosmosDB Account: $cosmos_account"
    echo "  🔍 Search Service: $search_service"
    echo
}

set_post_deployment_secrets() {
    log "🔐 Setting up post-deployment configuration..."
    
    local key_vault_name=$(az keyvault list --resource-group "$RESOURCE_GROUP" --query "[0].name" -o tsv)
    
    if [[ -z "$key_vault_name" ]]; then
        log_error "Could not find Key Vault in resource group"
        exit 1
    fi
    
    echo
    log_warning "⚠️ Manual Action Required:"
    echo "  1. Set OpenAI API Key in Key Vault: $key_vault_name"
    echo "     az keyvault secret set --vault-name $key_vault_name --name 'openai-api-key' --value 'YOUR_OPENAI_API_KEY'"
    echo "  2. Configure custom domain (if needed)"
    echo "  3. Set up monitoring alerts"
    echo "  4. Configure SSL certificates (if using custom domain)"
    echo "  5. Set up backup schedules"
    echo
}

run_health_check() {
    log "🏥 Running health checks..."
    
    local web_app_name=$(az webapp list --resource-group "$RESOURCE_GROUP" --query "[0].name" -o tsv)
    
    if [[ -z "$web_app_name" ]]; then
        log_warning "Could not find web app for health check"
        return 0
    fi
    
    local app_url="https://$web_app_name.azurewebsites.net"
    
    log "Waiting for application to start..."
    sleep 30
    
    # Health check with retries
    local max_attempts=5
    local attempt=1
    
    while [[ $attempt -le $max_attempts ]]; do
        log "Health check attempt $attempt/$max_attempts..."
        
        local response_code
        response_code=$(curl -s -o /dev/null -w "%{http_code}" "$app_url/health" || echo "000")
        
        if [[ "$response_code" == "200" ]]; then
            log_success "Health check passed"
            return 0
        else
            log_warning "Health check failed with status: $response_code"
            if [[ $attempt -lt $max_attempts ]]; then
                log "Waiting 30 seconds before retry..."
                sleep 30
            fi
        fi
        
        ((attempt++))
    done
    
    log_error "Health check failed after $max_attempts attempts"
    return 1
}

cleanup() {
    log "🧹 Cleaning up temporary files..."
    # Remove any temporary files created during deployment
    find "$ROOT_DIR" -name "*.tmp" -delete 2>/dev/null || true
    log_success "Cleanup completed"
}

# Main execution
main() {
    echo
    log "🚀 UDO Assistant Infrastructure Deployment"
    echo "Environment: $ENVIRONMENT"
    echo "Resource Group: $RESOURCE_GROUP"
    echo "Location: $LOCATION"
    echo "Dry Run: $DRY_RUN"
    echo
    
    # Set trap for cleanup
    trap cleanup EXIT
    
    check_prerequisites
    set_azure_subscription
    create_resource_group
    validate_bicep_templates
    run_what_if
    deploy_infrastructure
    
    if [[ "$DRY_RUN" != true ]]; then
        set_post_deployment_secrets
        
        # Only run health check for dev/staging (prod has its own pipeline)
        if [[ "$ENVIRONMENT" != "prod" ]]; then
            run_health_check || log_warning "Health check failed, but deployment completed"
        fi
    fi
    
    echo
    log_success "🎉 Deployment completed successfully!"
    echo
    log "Next steps:"
    echo "  1. Configure application secrets in Key Vault"
    echo "  2. Deploy application code using CI/CD pipeline"
    echo "  3. Run post-deployment tests"
    echo "  4. Configure monitoring and alerting"
    echo "  5. Set up backup and disaster recovery procedures"
    echo
}

# Run main function
main "$@"