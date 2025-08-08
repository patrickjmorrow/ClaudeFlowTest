#!/bin/bash

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
DOCKER_REGISTRY=${DOCKER_REGISTRY:-"your-registry.azurecr.io"}
IMAGE_NAME="udo-backend"
NAMESPACE=${NAMESPACE:-"default"}

# Functions
log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

warn() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING: $1${NC}"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR: $1${NC}"
    exit 1
}

# Parse command line arguments
ENVIRONMENT=""
BUILD_ONLY=false
SKIP_BUILD=false
DRY_RUN=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            shift 2
            ;;
        --build-only)
            BUILD_ONLY=true
            shift
            ;;
        --skip-build)
            SKIP_BUILD=true
            shift
            ;;
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        -h|--help)
            echo "Usage: $0 [OPTIONS]"
            echo "Options:"
            echo "  -e, --environment ENV    Target environment (dev, staging, prod)"
            echo "  --build-only            Only build and push image, don't deploy"
            echo "  --skip-build            Skip build step, only deploy"
            echo "  --dry-run               Show what would be done without executing"
            echo "  -h, --help              Show this help message"
            exit 0
            ;;
        *)
            error "Unknown option: $1"
            ;;
    esac
done

# Validate environment
if [[ -z "$ENVIRONMENT" ]]; then
    error "Environment must be specified with -e or --environment"
fi

if [[ ! "$ENVIRONMENT" =~ ^(dev|staging|prod)$ ]]; then
    error "Environment must be one of: dev, staging, prod"
fi

log "Starting deployment for environment: $ENVIRONMENT"

# Set environment-specific variables
case $ENVIRONMENT in
    dev)
        CLUSTER_NAME="udo-dev-cluster"
        RESOURCE_GROUP="udo-dev-rg"
        ;;
    staging)
        CLUSTER_NAME="udo-staging-cluster"
        RESOURCE_GROUP="udo-staging-rg"
        ;;
    prod)
        CLUSTER_NAME="udo-prod-cluster"
        RESOURCE_GROUP="udo-prod-rg"
        NAMESPACE="production"
        ;;
esac

# Get version/tag
if [[ -n "$GITHUB_SHA" ]]; then
    IMAGE_TAG="${GITHUB_SHA:0:8}"
elif [[ -n "$BUILD_NUMBER" ]]; then
    IMAGE_TAG="build-$BUILD_NUMBER"
else
    IMAGE_TAG=$(git rev-parse --short HEAD)
fi

FULL_IMAGE_NAME="$DOCKER_REGISTRY/$IMAGE_NAME:$IMAGE_TAG"

log "Image: $FULL_IMAGE_NAME"
log "Target cluster: $CLUSTER_NAME"
log "Resource group: $RESOURCE_GROUP"
log "Namespace: $NAMESPACE"

# Pre-deployment checks
check_dependencies() {
    log "Checking dependencies..."
    
    if ! command -v docker &> /dev/null; then
        error "Docker is not installed or not in PATH"
    fi
    
    if ! command -v kubectl &> /dev/null; then
        error "kubectl is not installed or not in PATH"
    fi
    
    if ! command -v az &> /dev/null; then
        error "Azure CLI is not installed or not in PATH"
    fi
    
    log "All dependencies found"
}

# Build and push Docker image
build_and_push() {
    if [[ "$SKIP_BUILD" == true ]]; then
        log "Skipping build step"
        return
    fi
    
    log "Building Docker image..."
    
    if [[ "$DRY_RUN" == true ]]; then
        log "DRY RUN: Would build: docker build -t $FULL_IMAGE_NAME ."
        log "DRY RUN: Would push: docker push $FULL_IMAGE_NAME"
        return
    fi
    
    # Build image
    docker build -t "$FULL_IMAGE_NAME" .
    
    # Login to registry if not already logged in
    if [[ "$DOCKER_REGISTRY" == *"azurecr.io" ]]; then
        log "Logging in to Azure Container Registry..."
        az acr login --name "${DOCKER_REGISTRY%%.*}"
    fi
    
    # Push image
    log "Pushing Docker image..."
    docker push "$FULL_IMAGE_NAME"
    
    log "Image pushed successfully: $FULL_IMAGE_NAME"
}

# Connect to Kubernetes cluster
connect_k8s() {
    log "Connecting to Kubernetes cluster..."
    
    if [[ "$DRY_RUN" == true ]]; then
        log "DRY RUN: Would connect to cluster: $CLUSTER_NAME"
        return
    fi
    
    az aks get-credentials --resource-group "$RESOURCE_GROUP" --name "$CLUSTER_NAME" --overwrite-existing
    
    # Verify connection
    kubectl cluster-info || error "Failed to connect to Kubernetes cluster"
    
    log "Successfully connected to cluster"
}

# Deploy to Kubernetes
deploy_k8s() {
    if [[ "$BUILD_ONLY" == true ]]; then
        log "Build-only mode, skipping deployment"
        return
    fi
    
    log "Deploying to Kubernetes..."
    
    # Create namespace if it doesn't exist
    if [[ "$DRY_RUN" == true ]]; then
        log "DRY RUN: Would create namespace: $NAMESPACE"
        log "DRY RUN: Would apply K8s manifests with image: $FULL_IMAGE_NAME"
        return
    fi
    
    kubectl create namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -
    
    # Apply ConfigMap and Secrets (make sure they exist)
    if [[ -f "k8s/configmap.yaml" ]]; then
        kubectl apply -f k8s/configmap.yaml -n "$NAMESPACE"
    fi
    
    if [[ -f "k8s/secrets-$ENVIRONMENT.yaml" ]]; then
        kubectl apply -f "k8s/secrets-$ENVIRONMENT.yaml" -n "$NAMESPACE"
    fi
    
    # Update deployment with new image
    kubectl set image deployment/udo-backend udo-backend="$FULL_IMAGE_NAME" -n "$NAMESPACE"
    
    # Apply other manifests
    kubectl apply -f k8s/deployment.yaml -n "$NAMESPACE"
    kubectl apply -f k8s/ingress.yaml -n "$NAMESPACE"
    
    # Wait for rollout to complete
    log "Waiting for deployment to complete..."
    kubectl rollout status deployment/udo-backend -n "$NAMESPACE" --timeout=600s
    
    # Verify deployment
    kubectl get pods -n "$NAMESPACE" -l app=udo-backend
    
    log "Deployment completed successfully"
}

# Health check
health_check() {
    if [[ "$BUILD_ONLY" == true ]] || [[ "$DRY_RUN" == true ]]; then
        return
    fi
    
    log "Performing health check..."
    
    # Get service endpoint
    EXTERNAL_IP=$(kubectl get service udo-backend-service -n "$NAMESPACE" -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
    
    if [[ -z "$EXTERNAL_IP" ]]; then
        warn "External IP not yet assigned, using port-forward for health check"
        kubectl port-forward service/udo-backend-service 8080:80 -n "$NAMESPACE" &
        PORT_FORWARD_PID=$!
        sleep 5
        HEALTH_URL="http://localhost:8080/api/health"
    else
        HEALTH_URL="http://$EXTERNAL_IP/api/health"
    fi
    
    # Wait for service to be ready
    RETRY_COUNT=0
    MAX_RETRIES=30
    
    while [[ $RETRY_COUNT -lt $MAX_RETRIES ]]; do
        if curl -f -s "$HEALTH_URL" > /dev/null; then
            log "Health check passed"
            break
        fi
        
        ((RETRY_COUNT++))
        log "Health check attempt $RETRY_COUNT/$MAX_RETRIES failed, retrying in 10 seconds..."
        sleep 10
    done
    
    # Cleanup port-forward if used
    if [[ -n "$PORT_FORWARD_PID" ]]; then
        kill $PORT_FORWARD_PID 2>/dev/null || true
    fi
    
    if [[ $RETRY_COUNT -eq $MAX_RETRIES ]]; then
        error "Health check failed after $MAX_RETRIES attempts"
    fi
}

# Rollback function
rollback() {
    log "Rolling back deployment..."
    kubectl rollout undo deployment/udo-backend -n "$NAMESPACE"
    kubectl rollout status deployment/udo-backend -n "$NAMESPACE" --timeout=300s
    log "Rollback completed"
}

# Main deployment flow
main() {
    log "=== UDO Backend Deployment Script ==="
    
    # Trap errors and perform rollback in production
    if [[ "$ENVIRONMENT" == "prod" ]]; then
        trap 'error "Deployment failed, initiating rollback..."; rollback' ERR
    fi
    
    check_dependencies
    build_and_push
    
    if [[ "$BUILD_ONLY" != true ]]; then
        connect_k8s
        deploy_k8s
        health_check
    fi
    
    log "=== Deployment completed successfully! ==="
    
    if [[ "$ENVIRONMENT" == "prod" ]]; then
        log "🎉 Production deployment completed!"
        log "🔍 Monitor the application at: https://api.your-domain.com/api/health"
    fi
}

# Run main function
main "$@"