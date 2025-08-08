#!/usr/bin/env pwsh

<#
.SYNOPSIS
    Deploys the UDO Assistant infrastructure to Azure
.DESCRIPTION
    This script deploys the complete infrastructure for the UDO Assistant application
    including all Azure resources using Bicep templates.
.PARAMETER Environment
    The target environment (dev, staging, prod)
.PARAMETER ResourceGroupName
    The name of the resource group to deploy to
.PARAMETER Location
    The Azure region to deploy to
.PARAMETER SubscriptionId
    The Azure subscription ID
.PARAMETER Force
    Force deployment without prompting
.EXAMPLE
    ./deploy.ps1 -Environment "dev" -ResourceGroupName "rg-udo-assistant-dev" -Location "eastus2"
#>

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("dev", "staging", "prod")]
    [string]$Environment,
    
    [Parameter(Mandatory=$true)]
    [string]$ResourceGroupName,
    
    [Parameter(Mandatory=$true)]
    [string]$Location,
    
    [Parameter(Mandatory=$false)]
    [string]$SubscriptionId,
    
    [Parameter(Mandatory=$false)]
    [switch]$Force
)

# Set error action preference
$ErrorActionPreference = "Stop"

# Colors for output
$Green = "`e[32m"
$Yellow = "`e[33m"
$Red = "`e[31m"
$Blue = "`e[34m"
$Reset = "`e[0m"

function Write-ColorOutput {
    param(
        [string]$Message,
        [string]$Color = $Reset
    )
    Write-Host "$Color$Message$Reset"
}

function Test-Prerequisites {
    Write-ColorOutput "🔍 Checking prerequisites..." $Blue
    
    # Check if Azure CLI is installed
    try {
        az version | Out-Null
        Write-ColorOutput "✅ Azure CLI is installed" $Green
    }
    catch {
        Write-ColorOutput "❌ Azure CLI is not installed. Please install it first." $Red
        exit 1
    }
    
    # Check if logged in to Azure
    try {
        $account = az account show --query "user.name" -o tsv 2>$null
        if ($account) {
            Write-ColorOutput "✅ Logged in to Azure as: $account" $Green
        } else {
            Write-ColorOutput "❌ Not logged in to Azure. Please run 'az login' first." $Red
            exit 1
        }
    }
    catch {
        Write-ColorOutput "❌ Error checking Azure login status." $Red
        exit 1
    }
    
    # Check if Bicep CLI is available
    try {
        az bicep version | Out-Null
        Write-ColorOutput "✅ Bicep CLI is available" $Green
    }
    catch {
        Write-ColorOutput "❌ Bicep CLI is not available. Installing..." $Yellow
        az bicep install
        Write-ColorOutput "✅ Bicep CLI installed" $Green
    }
}

function Set-AzureSubscription {
    if ($SubscriptionId) {
        Write-ColorOutput "🔄 Setting subscription to: $SubscriptionId" $Blue
        az account set --subscription $SubscriptionId
        Write-ColorOutput "✅ Subscription set" $Green
    } else {
        $currentSub = az account show --query "name" -o tsv
        Write-ColorOutput "ℹ️ Using current subscription: $currentSub" $Blue
    }
}

function New-ResourceGroup {
    Write-ColorOutput "🔄 Creating resource group: $ResourceGroupName" $Blue
    
    $rgExists = az group exists --name $ResourceGroupName
    if ($rgExists -eq "true") {
        Write-ColorOutput "✅ Resource group already exists" $Green
    } else {
        az group create --name $ResourceGroupName --location $Location
        Write-ColorOutput "✅ Resource group created" $Green
    }
}

function Start-BicepDeployment {
    Write-ColorOutput "🚀 Starting Bicep deployment for environment: $Environment" $Blue
    
    $templatePath = "../bicep/main.bicep"
    $parametersPath = "../bicep/parameters/$Environment.bicepparam"
    
    # Validate template
    Write-ColorOutput "🔍 Validating Bicep template..." $Blue
    az deployment group validate `
        --resource-group $ResourceGroupName `
        --template-file $templatePath `
        --parameters $parametersPath
    
    if ($LASTEXITCODE -eq 0) {
        Write-ColorOutput "✅ Template validation passed" $Green
    } else {
        Write-ColorOutput "❌ Template validation failed" $Red
        exit 1
    }
    
    # What-if deployment (unless force flag is used)
    if (-not $Force) {
        Write-ColorOutput "📋 Running what-if deployment..." $Blue
        az deployment group what-if `
            --resource-group $ResourceGroupName `
            --template-file $templatePath `
            --parameters $parametersPath
        
        $continue = Read-Host "Do you want to continue with the deployment? (y/N)"
        if ($continue -ne "y" -and $continue -ne "Y") {
            Write-ColorOutput "❌ Deployment cancelled by user" $Yellow
            exit 0
        }
    }
    
    # Deploy
    Write-ColorOutput "🚀 Deploying infrastructure..." $Blue
    $deploymentName = "udo-assistant-$Environment-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    
    az deployment group create `
        --resource-group $ResourceGroupName `
        --template-file $templatePath `
        --parameters $parametersPath `
        --name $deploymentName `
        --verbose
    
    if ($LASTEXITCODE -eq 0) {
        Write-ColorOutput "✅ Deployment completed successfully" $Green
    } else {
        Write-ColorOutput "❌ Deployment failed" $Red
        exit 1
    }
    
    return $deploymentName
}

function Get-DeploymentOutputs {
    param(
        [string]$DeploymentName
    )
    
    Write-ColorOutput "📊 Retrieving deployment outputs..." $Blue
    
    $outputs = az deployment group show `
        --resource-group $ResourceGroupName `
        --name $DeploymentName `
        --query "properties.outputs" -o json | ConvertFrom-Json
    
    Write-ColorOutput "🎯 Deployment Results:" $Green
    Write-ColorOutput "  Web App URL: $($outputs.webAppUrl.value)" $Blue
    Write-ColorOutput "  CDN Endpoint: $($outputs.cdnEndpointUrl.value)" $Blue
    Write-ColorOutput "  Key Vault: $($outputs.keyVaultName.value)" $Blue
    Write-ColorOutput "  Storage Account: $($outputs.storageAccountName.value)" $Blue
    Write-ColorOutput "  CosmosDB Account: $($outputs.cosmosAccountName.value)" $Blue
    Write-ColorOutput "  Search Service: $($outputs.searchServiceName.value)" $Blue
    
    # Save outputs to file
    $outputsFile = "deployment-outputs-$Environment.json"
    $outputs | ConvertTo-Json -Depth 10 | Out-File $outputsFile
    Write-ColorOutput "📁 Outputs saved to: $outputsFile" $Blue
}

function Set-PostDeploymentSecrets {
    Write-ColorOutput "🔐 Setting up post-deployment secrets..." $Blue
    
    $keyVaultName = az keyvault list --resource-group $ResourceGroupName --query "[0].name" -o tsv
    
    Write-ColorOutput "⚠️ Manual Action Required:" $Yellow
    Write-ColorOutput "  1. Set OpenAI API Key in Key Vault: $keyVaultName" $Yellow
    Write-ColorOutput "     az keyvault secret set --vault-name $keyVaultName --name 'openai-api-key' --value 'YOUR_OPENAI_API_KEY'" $Yellow
    Write-ColorOutput "  2. Configure custom domain (if needed)" $Yellow
    Write-ColorOutput "  3. Set up monitoring alerts" $Yellow
}

# Main execution
try {
    Write-ColorOutput "🚀 UDO Assistant Infrastructure Deployment" $Green
    Write-ColorOutput "Environment: $Environment" $Blue
    Write-ColorOutput "Resource Group: $ResourceGroupName" $Blue
    Write-ColorOutput "Location: $Location" $Blue
    Write-ColorOutput "" $Reset
    
    Test-Prerequisites
    Set-AzureSubscription
    New-ResourceGroup
    $deploymentName = Start-BicepDeployment
    Get-DeploymentOutputs -DeploymentName $deploymentName
    Set-PostDeploymentSecrets
    
    Write-ColorOutput "" $Reset
    Write-ColorOutput "🎉 Deployment completed successfully!" $Green
    Write-ColorOutput "Next steps:" $Blue
    Write-ColorOutput "  1. Configure application secrets in Key Vault" $Blue
    Write-ColorOutput "  2. Deploy application code using CI/CD pipeline" $Blue
    Write-ColorOutput "  3. Run post-deployment tests" $Blue
}
catch {
    Write-ColorOutput "❌ Deployment failed with error: $($_.Exception.Message)" $Red
    exit 1
}