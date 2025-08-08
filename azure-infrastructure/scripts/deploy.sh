#!/bin/bash

# Azure Bicep Deployment Script for UDO Design Manual Assistant
# This script deploys the infrastructure to Azure using Azure CLI and Bicep templates

set -e  # Exit on any error

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
ENVIRONMENT="dev"
LOCATION="eastus2"
RESOURCE_GROUP=""
SUBSCRIPTION_ID=""
SKIP_WHAT_IF="false"
DRY_RUN="false"
FORCE_DEPLOYMENT="false"

# Function to print colored output
print_message() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

# Function to show usage
show_usage() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  -e, --environment ENVIRONMENT    Environment to deploy (dev, staging, prod) [default: dev]"
    echo "  -l, --location LOCATION         Azure region [default: eastus2]"
    echo "  -g, --resource-group RG_NAME    Resource group name (required)"
    echo "  -s, --subscription SUBSCRIPTION Subscription ID (optional, uses current if not specified)"
    echo "  -w, --skip-what-if              Skip what-if analysis"
    echo "  -d, --dry-run                   Perform what-if analysis only"
    echo "  -f, --force                     Force deployment without confirmation"
    echo "  -h, --help                      Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 -e dev -g udo-dev-rg"
    echo "  $0 -e prod -g udo-prod-rg -l eastus2 -f"
    echo "  $0 -e staging -g udo-staging-rg --dry-run"
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            shift 2
            ;;
        -l|--location)
            LOCATION="$2"
            shift 2
            ;;
        -g|--resource-group)
            RESOURCE_GROUP="$2"
            shift 2
            ;;
        -s|--subscription)
            SUBSCRIPTION_ID="$2"
            shift 2
            ;;
        -w|--skip-what-if)
            SKIP_WHAT_IF="true"
            shift
            ;;
        -d|--dry-run)
            DRY_RUN="true"
            shift
            ;;
        -f|--force)
            FORCE_DEPLOYMENT="true"
            shift
            ;;
        -h|--help)
            show_usage
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            show_usage
            exit 1
            ;;
    esac
done

# Validate required parameters
if [[ -z "$RESOURCE_GROUP" ]]; then
    print_message $RED "Error: Resource group name is required"
    show_usage
    exit 1
fi

if [[ ! "$ENVIRONMENT" =~ ^(dev|staging|prod)$ ]]; then
    print_message $RED "Error: Environment must be one of: dev, staging, prod"
    exit 1
fi

# Set script directory and paths
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" &> /dev/null && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
MAIN_TEMPLATE="$PROJECT_ROOT/main.bicep"
PARAMETERS_FILE="$PROJECT_ROOT/parameters/${ENVIRONMENT}.parameters.json"

print_message $BLUE "🚀 UDO Design Manual Assistant - Azure Deployment"
print_message $BLUE "=================================================="
echo ""
print_message $YELLOW "Configuration:"
echo "  Environment:      $ENVIRONMENT"
echo "  Location:         $LOCATION"
echo "  Resource Group:   $RESOURCE_GROUP"
echo "  Parameters File:  $PARAMETERS_FILE"
echo "  Main Template:    $MAIN_TEMPLATE"
echo ""

# Check if Azure CLI is installed
if ! command -v az &> /dev/null; then
    print_message $RED "Error: Azure CLI is not installed or not in PATH"
    echo "Please install Azure CLI: https://docs.microsoft.com/en-us/cli/azure/install-azure-cli"
    exit 1
fi

# Check if Bicep CLI is available
if ! az bicep version &> /dev/null; then
    print_message $YELLOW "Installing Bicep CLI..."
    az bicep install
fi

print_message $GREEN "✅ Azure CLI and Bicep are available"

# Check if user is logged in
if ! az account show &> /dev/null; then
    print_message $RED "Error: Not logged in to Azure CLI"
    echo "Please run 'az login' first"
    exit 1
fi

# Set subscription if provided
if [[ -n "$SUBSCRIPTION_ID" ]]; then
    print_message $YELLOW "Setting subscription to $SUBSCRIPTION_ID..."
    az account set --subscription "$SUBSCRIPTION_ID"
fi

# Get current subscription info
CURRENT_SUBSCRIPTION=$(az account show --query "name" -o tsv)
CURRENT_SUBSCRIPTION_ID=$(az account show --query "id" -o tsv)
print_message $GREEN "✅ Using subscription: $CURRENT_SUBSCRIPTION ($CURRENT_SUBSCRIPTION_ID)"

# Check if files exist
if [[ ! -f "$MAIN_TEMPLATE" ]]; then
    print_message $RED "Error: Main template not found at $MAIN_TEMPLATE"
    exit 1
fi

if [[ ! -f "$PARAMETERS_FILE" ]]; then
    print_message $RED "Error: Parameters file not found at $PARAMETERS_FILE"
    exit 1
fi

# Validate Bicep template
print_message $YELLOW "Validating Bicep template..."
if ! az bicep build --file "$MAIN_TEMPLATE" --stdout > /dev/null; then
    print_message $RED "Error: Bicep template validation failed"
    exit 1
fi
print_message $GREEN "✅ Bicep template validation passed"

# Create resource group if it doesn't exist
print_message $YELLOW "Checking if resource group exists..."
if ! az group show --name "$RESOURCE_GROUP" &> /dev/null; then
    print_message $YELLOW "Creating resource group: $RESOURCE_GROUP"
    az group create --name "$RESOURCE_GROUP" --location "$LOCATION"
    print_message $GREEN "✅ Resource group created"
else
    print_message $GREEN "✅ Resource group already exists"
fi

# Generate deployment name
DEPLOYMENT_NAME="udo-deployment-$(date +%Y%m%d-%H%M%S)"

# Perform what-if analysis unless skipped
if [[ "$SKIP_WHAT_IF" != "true" ]]; then
    print_message $YELLOW "Running what-if analysis..."
    echo ""
    
    WHAT_IF_OUTPUT=$(az deployment group what-if \
        --resource-group "$RESOURCE_GROUP" \
        --template-file "$MAIN_TEMPLATE" \
        --parameters "@$PARAMETERS_FILE" \
        --name "$DEPLOYMENT_NAME" 2>&1)
    
    if [[ $? -eq 0 ]]; then
        echo "$WHAT_IF_OUTPUT"
        print_message $GREEN "✅ What-if analysis completed"
    else
        print_message $RED "❌ What-if analysis failed:"
        echo "$WHAT_IF_OUTPUT"
        exit 1
    fi
    
    echo ""
fi

# Exit if dry-run mode
if [[ "$DRY_RUN" == "true" ]]; then
    print_message $BLUE "Dry-run completed. No resources were deployed."
    exit 0
fi

# Confirmation prompt unless force deployment
if [[ "$FORCE_DEPLOYMENT" != "true" ]]; then
    echo ""
    print_message $YELLOW "⚠️  This will deploy resources to Azure which may incur costs."
    read -p "Do you want to continue? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_message $BLUE "Deployment cancelled by user."
        exit 0
    fi
fi

# Start deployment
print_message $BLUE "🚀 Starting deployment..."
echo ""

START_TIME=$(date +%s)

# Run the deployment with detailed output
DEPLOYMENT_OUTPUT=$(az deployment group create \
    --resource-group "$RESOURCE_GROUP" \
    --template-file "$MAIN_TEMPLATE" \
    --parameters "@$PARAMETERS_FILE" \
    --name "$DEPLOYMENT_NAME" \
    --verbose 2>&1)

DEPLOYMENT_STATUS=$?

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""

if [[ $DEPLOYMENT_STATUS -eq 0 ]]; then
    print_message $GREEN "✅ Deployment completed successfully!"
    echo ""
    print_message $BLUE "Deployment Details:"
    echo "  Name:        $DEPLOYMENT_NAME"
    echo "  Duration:    ${DURATION}s"
    echo ""
    
    # Extract and display key outputs
    print_message $BLUE "📋 Deployment Outputs:"
    az deployment group show \
        --resource-group "$RESOURCE_GROUP" \
        --name "$DEPLOYMENT_NAME" \
        --query "properties.outputs" \
        --output table
    
    echo ""
    print_message $GREEN "🎉 UDO Design Manual Assistant infrastructure deployed successfully!"
    print_message $YELLOW "Next steps:"
    echo "  1. Configure custom domains and SSL certificates"
    echo "  2. Upload initial documents to blob storage"
    echo "  3. Deploy application code to App Service"
    echo "  4. Configure CI/CD pipelines"
    echo "  5. Set up monitoring alerts and dashboards"
    
else
    print_message $RED "❌ Deployment failed!"
    echo ""
    echo "$DEPLOYMENT_OUTPUT"
    
    # Show deployment details for troubleshooting
    print_message $YELLOW "🔍 Deployment details for troubleshooting:"
    az deployment group show \
        --resource-group "$RESOURCE_GROUP" \
        --name "$DEPLOYMENT_NAME" \
        --query "properties.error" \
        --output table
    
    exit 1
fi

# Optional: Run post-deployment validation
print_message $YELLOW "Running post-deployment validation..."

# Check if App Service is running
APP_SERVICE_NAME=$(az deployment group show \
    --resource-group "$RESOURCE_GROUP" \
    --name "$DEPLOYMENT_NAME" \
    --query "properties.outputs.appServiceName.value" \
    --output tsv)

if [[ -n "$APP_SERVICE_NAME" ]]; then
    APP_STATE=$(az webapp show --name "$APP_SERVICE_NAME" --resource-group "$RESOURCE_GROUP" --query "state" --output tsv)
    if [[ "$APP_STATE" == "Running" ]]; then
        print_message $GREEN "✅ App Service is running"
    else
        print_message $YELLOW "⚠️  App Service state: $APP_STATE"
    fi
fi

# Check if Function App is running
FUNCTION_APP_NAME=$(az deployment group show \
    --resource-group "$RESOURCE_GROUP" \
    --name "$DEPLOYMENT_NAME" \
    --query "properties.outputs.functionAppName.value" \
    --output tsv)

if [[ -n "$FUNCTION_APP_NAME" ]]; then
    FUNCTION_STATE=$(az functionapp show --name "$FUNCTION_APP_NAME" --resource-group "$RESOURCE_GROUP" --query "state" --output tsv)
    if [[ "$FUNCTION_STATE" == "Running" ]]; then
        print_message $GREEN "✅ Function App is running"
    else
        print_message $YELLOW "⚠️  Function App state: $FUNCTION_STATE"
    fi
fi

print_message $GREEN "🏁 Deployment and validation completed!"