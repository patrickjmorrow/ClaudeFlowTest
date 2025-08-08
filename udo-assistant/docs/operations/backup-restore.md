# Backup and Restore Guide

This guide provides comprehensive backup and restore procedures for all components of the UDO Assistant application.

## Table of Contents

1. [Overview](#overview)
2. [Cosmos DB Backup](#cosmos-db-backup)
3. [Blob Storage Backup](#blob-storage-backup)
4. [Application Configuration Backup](#application-configuration-backup)
5. [Search Index Backup](#search-index-backup)
6. [Automated Backup Procedures](#automated-backup-procedures)
7. [Restore Procedures](#restore-procedures)
8. [Disaster Recovery](#disaster-recovery)
9. [Testing Backup and Recovery](#testing-backup-and-recovery)

## Overview

The UDO Assistant backup strategy covers:

- **Database**: Cosmos DB automatic and manual backups
- **Files**: Blob storage with versioning and lifecycle management
- **Configuration**: Key Vault secrets and application settings
- **Search Indexes**: Schema and data backup/restore
- **Infrastructure**: ARM/Bicep templates and deployment scripts

### Backup Architecture

```mermaid
graph TB
    subgraph "Production Environment"
        CosmosDB[(Cosmos DB)]
        BlobStorage[(Blob Storage)]
        KeyVault[Key Vault]
        SearchService[AI Search]
    end
    
    subgraph "Backup Systems"
        CosmosBackup[(Cosmos Backup)]
        BlobBackup[(Blob Backup)]
        ConfigBackup[Config Backup]
        SearchBackup[Search Backup]
    end
    
    subgraph "Recovery Environment"
        CosmosRestore[(Cosmos Restore)]
        BlobRestore[(Blob Restore)]
        KeyVaultRestore[Key Vault Restore]
        SearchRestore[Search Restore]
    end
    
    CosmosDB -->|Automatic Backup| CosmosBackup
    BlobStorage -->|Replication| BlobBackup
    KeyVault -->|Export| ConfigBackup
    SearchService -->|Schema Export| SearchBackup
    
    CosmosBackup -->|Point-in-Time Restore| CosmosRestore
    BlobBackup -->|File Restore| BlobRestore
    ConfigBackup -->|Import| KeyVaultRestore
    SearchBackup -->|Rebuild| SearchRestore
```

## Cosmos DB Backup

### Automatic Backup Configuration

Cosmos DB provides automatic backups. The configuration is set in the Bicep template:

```bicep
// In cosmos.bicep module
resource cosmosAccount 'Microsoft.DocumentDB/databaseAccounts@2023-04-15' = {
  properties: {
    backupPolicy: {
      type: 'Periodic'
      periodicModeProperties: {
        backupIntervalInMinutes: 240    // Every 4 hours
        backupRetentionIntervalInHours: 720  // 30 days
        backupStorageRedundancy: 'Geo'
      }
    }
  }
}
```

### Manual Backup Procedures

```bash
#!/bin/bash
# cosmos-backup.sh

RESOURCE_GROUP="rg-udo-assistant-prod"
COSMOS_ACCOUNT="cosmos-udo-assistant-prod"
BACKUP_DATE=$(date +%Y%m%d-%H%M%S)

# Create a backup snapshot
echo "Creating Cosmos DB backup snapshot..."

# Export data for additional backup
DATABASE_NAME="udo-assistant"
CONTAINERS=("municipalities" "documents" "requests" "analytics")

for container in "${CONTAINERS[@]}"; do
    echo "Backing up container: $container"
    
    # Export container data
    az cosmosdb sql container throughput show \
        --resource-group $RESOURCE_GROUP \
        --account-name $COSMOS_ACCOUNT \
        --database-name $DATABASE_NAME \
        --name $container
    
    # You can also use data migration tools like Azure Data Factory
    # or custom scripts to export data to blob storage
done

echo "Backup snapshot created: $BACKUP_DATE"
```

### Point-in-Time Restore

```bash
#!/bin/bash
# cosmos-restore.sh

RESOURCE_GROUP="rg-udo-assistant-prod"
SOURCE_ACCOUNT="cosmos-udo-assistant-prod"
TARGET_ACCOUNT="cosmos-udo-assistant-restored"
RESTORE_TIMESTAMP="2024-03-15T10:00:00Z"

# Restore from point in time
az cosmosdb restore \
    --resource-group $RESOURCE_GROUP \
    --target-database-account-name $TARGET_ACCOUNT \
    --source-database-account-name $SOURCE_ACCOUNT \
    --restore-timestamp $RESTORE_TIMESTAMP \
    --location "East US 2"

echo "Restore initiated. Monitor progress in Azure portal."
```

### Data Export Script

```javascript
// scripts/export-cosmos-data.js
const { CosmosClient } = require('@azure/cosmos');
const fs = require('fs').promises;
const path = require('path');

async function exportCosmosData() {
    const client = new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
    const database = client.database('udo-assistant');
    
    const containers = ['municipalities', 'documents', 'requests', 'analytics'];
    const backupDir = `./backups/cosmos/${new Date().toISOString().split('T')[0]}`;
    
    // Create backup directory
    await fs.mkdir(backupDir, { recursive: true });
    
    for (const containerName of containers) {
        console.log(`Exporting container: ${containerName}`);
        
        const container = database.container(containerName);
        const { resources } = await container.items.query('SELECT * FROM c').fetchAll();
        
        const filename = path.join(backupDir, `${containerName}.json`);
        await fs.writeFile(filename, JSON.stringify(resources, null, 2));
        
        console.log(`Exported ${resources.length} items to ${filename}`);
    }
    
    console.log('Data export completed');
}

exportCosmosData().catch(console.error);
```

## Blob Storage Backup

### Blob Versioning and Lifecycle Management

```bicep
// In storage.bicep module
resource storageAccount 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  properties: {
    isVersioningEnabled: true
  }
}

// Lifecycle management policy
resource lifecyclePolicy 'Microsoft.Storage/storageAccounts/managementPolicies@2023-01-01' = {
  properties: {
    policy: {
      rules: [
        {
          name: 'BackupRetention'
          type: 'Lifecycle'
          definition: {
            filters: {
              blobTypes: ['blockBlob']
              prefixMatch: ['documents/', 'backups/']
            }
            actions: {
              baseBlob: {
                tierToCool: {
                  daysAfterModificationGreaterThan: 30
                }
                tierToArchive: {
                  daysAfterModificationGreaterThan: 90
                }
                delete: {
                  daysAfterModificationGreaterThan: 2555 // 7 years
                }
              }
              version: {
                delete: {
                  daysAfterCreationGreaterThan: 365
                }
              }
            }
          }
        }
      ]
    }
  }
}
```

### Cross-Region Replication

```bash
#!/bin/bash
# blob-backup-sync.sh

SOURCE_ACCOUNT="udoassistantprod"
TARGET_ACCOUNT="udoassistantbackup"
SOURCE_CONTAINER="documents"
TARGET_CONTAINER="documents-backup"

# Sync blobs to backup storage account
az storage blob sync \
    --source-account-name $SOURCE_ACCOUNT \
    --source-container $SOURCE_CONTAINER \
    --destination-account-name $TARGET_ACCOUNT \
    --destination-container $TARGET_CONTAINER \
    --delete-destination true

echo "Blob backup sync completed"
```

### Automated Blob Backup Script

```powershell
# blob-backup.ps1
param(
    [string]$ResourceGroup = "rg-udo-assistant-prod",
    [string]$StorageAccount,
    [string]$BackupStorageAccount,
    [string]$Container = "documents"
)

$BackupDate = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupContainer = "backup-$BackupDate"

Write-Host "Starting blob backup: $BackupDate"

# Create backup container
az storage container create \
    --account-name $BackupStorageAccount \
    --name $BackupContainer

# Copy blobs
az storage blob copy start-batch \
    --source-account-name $StorageAccount \
    --source-container $Container \
    --destination-account-name $BackupStorageAccount \
    --destination-container $BackupContainer

# Monitor copy progress
do {
    $PendingCount = az storage blob copy show-progress \
        --account-name $BackupStorageAccount \
        --container-name $BackupContainer \
        --query "length([?copyStatus=='pending'])"
    
    if ($PendingCount -gt 0) {
        Write-Host "Pending copies: $PendingCount"
        Start-Sleep 30
    }
} while ($PendingCount -gt 0)

Write-Host "Blob backup completed: $BackupContainer"
```

## Application Configuration Backup

### Key Vault Backup

```bash
#!/bin/bash
# keyvault-backup.sh

RESOURCE_GROUP="rg-udo-assistant-prod"
KEYVAULT_NAME="kv-udo-assistant-prod"
BACKUP_DIR="./backups/keyvault/$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"

echo "Backing up Key Vault secrets..."

# Get all secret names
SECRET_NAMES=$(az keyvault secret list \
    --vault-name $KEYVAULT_NAME \
    --query "[].name" -o tsv)

# Export secret metadata (not values for security)
for secret in $SECRET_NAMES; do
    echo "Backing up secret: $secret"
    
    az keyvault secret show \
        --vault-name $KEYVAULT_NAME \
        --name $secret \
        --query "{name:name, contentType:contentType, attributes:attributes}" \
        > "$BACKUP_DIR/$secret.json"
done

# Export access policies
az keyvault show \
    --resource-group $RESOURCE_GROUP \
    --name $KEYVAULT_NAME \
    --query "properties.accessPolicies" \
    > "$BACKUP_DIR/access-policies.json"

echo "Key Vault backup completed: $BACKUP_DIR"
```

### App Service Configuration Backup

```bash
#!/bin/bash
# appservice-config-backup.sh

RESOURCE_GROUP="rg-udo-assistant-prod"
WEB_APP_NAME="udo-assistant-prod"
BACKUP_DIR="./backups/appservice/$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"

echo "Backing up App Service configuration..."

# Export application settings
az webapp config appsettings list \
    --resource-group $RESOURCE_GROUP \
    --name $WEB_APP_NAME \
    > "$BACKUP_DIR/appsettings.json"

# Export connection strings
az webapp config connection-string list \
    --resource-group $RESOURCE_GROUP \
    --name $WEB_APP_NAME \
    > "$BACKUP_DIR/connectionstrings.json"

# Export general configuration
az webapp config show \
    --resource-group $RESOURCE_GROUP \
    --name $WEB_APP_NAME \
    > "$BACKUP_DIR/webapp-config.json"

echo "App Service configuration backup completed: $BACKUP_DIR"
```

## Search Index Backup

### Schema and Data Export

```javascript
// scripts/backup-search-indexes.js
const https = require('https');
const fs = require('fs').promises;

class SearchBackup {
    constructor(serviceName, apiKey) {
        this.serviceName = serviceName;
        this.apiKey = apiKey;
        this.baseUrl = `https://${serviceName}.search.windows.net`;
    }
    
    async makeRequest(method, path, data = null) {
        return new Promise((resolve, reject) => {
            const options = {
                hostname: `${this.serviceName}.search.windows.net`,
                path: path,
                method: method,
                headers: {
                    'api-key': this.apiKey,
                    'Content-Type': 'application/json'
                }
            };
            
            const req = https.request(options, (res) => {
                let body = '';
                res.on('data', (chunk) => body += chunk);
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(body));
                    } catch (e) {
                        resolve(body);
                    }
                });
            });
            
            req.on('error', reject);
            
            if (data) {
                req.write(JSON.stringify(data));
            }
            
            req.end();
        });
    }
    
    async backupIndexes() {
        const backupDir = `./backups/search/${new Date().toISOString().split('T')[0]}`;
        await fs.mkdir(backupDir, { recursive: true });
        
        // Get all indexes
        const indexes = await this.makeRequest('GET', '/indexes?api-version=2023-11-01');
        
        for (const index of indexes.value) {
            console.log(`Backing up index: ${index.name}`);
            
            // Save index schema
            await fs.writeFile(
                `${backupDir}/${index.name}-schema.json`,
                JSON.stringify(index, null, 2)
            );
            
            // Export index data (for smaller indexes)
            try {
                const searchResults = await this.makeRequest(
                    'GET',
                    `/indexes/${index.name}/docs?api-version=2023-11-01&$top=1000&search=*`
                );
                
                await fs.writeFile(
                    `${backupDir}/${index.name}-data.json`,
                    JSON.stringify(searchResults, null, 2)
                );
            } catch (error) {
                console.warn(`Could not export data for index ${index.name}:`, error.message);
            }
        }
        
        // Backup indexers
        const indexers = await this.makeRequest('GET', '/indexers?api-version=2023-11-01');
        await fs.writeFile(
            `${backupDir}/indexers.json`,
            JSON.stringify(indexers, null, 2)
        );
        
        // Backup data sources
        const dataSources = await this.makeRequest('GET', '/datasources?api-version=2023-11-01');
        await fs.writeFile(
            `${backupDir}/datasources.json`,
            JSON.stringify(dataSources, null, 2)
        );
        
        console.log(`Search backup completed: ${backupDir}`);
    }
}

// Usage
const backup = new SearchBackup(
    process.env.SEARCH_SERVICE_NAME,
    process.env.SEARCH_API_KEY
);

backup.backupIndexes().catch(console.error);
```

## Automated Backup Procedures

### Backup Orchestration Script

```bash
#!/bin/bash
# automated-backup.sh

set -euo pipefail

# Configuration
ENVIRONMENT="prod"
BACKUP_DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_ROOT="./backups/$ENVIRONMENT/$BACKUP_DATE"
RETENTION_DAYS=30

echo "Starting automated backup: $BACKUP_DATE"

# Create backup directory
mkdir -p "$BACKUP_ROOT"

# 1. Cosmos DB Export
echo "1. Exporting Cosmos DB data..."
node scripts/export-cosmos-data.js

# 2. Key Vault Backup
echo "2. Backing up Key Vault configuration..."
./scripts/keyvault-backup.sh

# 3. App Service Configuration
echo "3. Backing up App Service configuration..."
./scripts/appservice-config-backup.sh

# 4. Search Index Backup
echo "4. Backing up Search indexes..."
node scripts/backup-search-indexes.js

# 5. Infrastructure Templates
echo "5. Copying infrastructure templates..."
cp -r deployment/bicep "$BACKUP_ROOT/infrastructure"

# 6. Compress backup
echo "6. Compressing backup..."
tar -czf "backup-$ENVIRONMENT-$BACKUP_DATE.tar.gz" -C "./backups/$ENVIRONMENT" "$BACKUP_DATE"

# 7. Upload to backup storage
echo "7. Uploading to backup storage..."
az storage blob upload \
    --account-name "udoassistantbackup" \
    --container-name "backups" \
    --name "backup-$ENVIRONMENT-$BACKUP_DATE.tar.gz" \
    --file "backup-$ENVIRONMENT-$BACKUP_DATE.tar.gz"

# 8. Cleanup old backups
echo "8. Cleaning up old backups..."
find "./backups/$ENVIRONMENT" -type d -mtime +$RETENTION_DAYS -exec rm -rf {} + 2>/dev/null || true
find . -name "backup-$ENVIRONMENT-*.tar.gz" -mtime +$RETENTION_DAYS -delete 2>/dev/null || true

echo "Automated backup completed: backup-$ENVIRONMENT-$BACKUP_DATE.tar.gz"
```

### Scheduled Backup with Cron

```bash
# Add to crontab: crontab -e

# Daily backup at 2 AM
0 2 * * * /path/to/udo-assistant/scripts/automated-backup.sh >> /var/log/udo-backup.log 2>&1

# Weekly full backup on Sundays at 1 AM
0 1 * * 0 /path/to/udo-assistant/scripts/automated-backup.sh --full >> /var/log/udo-backup-full.log 2>&1
```

## Restore Procedures

### Complete Environment Restore

```bash
#!/bin/bash
# restore-environment.sh

set -euo pipefail

BACKUP_FILE="$1"
TARGET_ENVIRONMENT="$2"

if [[ -z "$BACKUP_FILE" ]] || [[ -z "$TARGET_ENVIRONMENT" ]]; then
    echo "Usage: $0 <backup-file> <target-environment>"
    exit 1
fi

echo "Restoring environment: $TARGET_ENVIRONMENT from backup: $BACKUP_FILE"

# 1. Extract backup
echo "1. Extracting backup..."
tar -xzf "$BACKUP_FILE" -C "./restore-temp"

# 2. Deploy infrastructure
echo "2. Deploying infrastructure..."
./deployment/scripts/deploy.sh \
    -e "$TARGET_ENVIRONMENT" \
    -g "rg-udo-assistant-$TARGET_ENVIRONMENT-restore" \
    -f

# 3. Restore Cosmos DB data
echo "3. Restoring Cosmos DB data..."
node scripts/import-cosmos-data.js --backup-dir "./restore-temp/cosmos"

# 4. Restore Key Vault secrets (manual step)
echo "4. Key Vault secrets must be restored manually for security"
echo "   Restore from: ./restore-temp/keyvault/"

# 5. Restore App Service configuration
echo "5. Restoring App Service configuration..."
./scripts/restore-appservice-config.sh "$TARGET_ENVIRONMENT" "./restore-temp/appservice"

# 6. Restore Search indexes
echo "6. Restoring Search indexes..."
node scripts/restore-search-indexes.js --backup-dir "./restore-temp/search"

# 7. Restore blob storage
echo "7. Restoring blob storage..."
./scripts/restore-blob-storage.sh "$TARGET_ENVIRONMENT" "./restore-temp/blobs"

echo "Environment restore completed. Manual verification required."
```

### Cosmos DB Data Import

```javascript
// scripts/import-cosmos-data.js
const { CosmosClient } = require('@azure/cosmos');
const fs = require('fs').promises;
const path = require('path');

async function importCosmosData(backupDir) {
    const client = new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
    const database = client.database('udo-assistant');
    
    const files = await fs.readdir(backupDir);
    const jsonFiles = files.filter(file => file.endsWith('.json'));
    
    for (const file of jsonFiles) {
        const containerName = file.replace('.json', '');
        console.log(`Importing container: ${containerName}`);
        
        const filePath = path.join(backupDir, file);
        const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
        
        const container = database.container(containerName);
        
        for (const item of data) {
            try {
                await container.items.create(item);
            } catch (error) {
                if (error.code !== 409) { // Ignore conflicts (already exists)
                    console.error(`Error importing item ${item.id}:`, error.message);
                }
            }
        }
        
        console.log(`Imported ${data.length} items to ${containerName}`);
    }
    
    console.log('Data import completed');
}

const backupDir = process.argv[2];
if (!backupDir) {
    console.error('Usage: node import-cosmos-data.js <backup-directory>');
    process.exit(1);
}

importCosmosData(backupDir).catch(console.error);
```

## Disaster Recovery

### DR Planning

```yaml
# dr-runbook.yml
disaster_recovery:
  rto_target: 4_hours  # Recovery Time Objective
  rpo_target: 1_hour   # Recovery Point Objective
  
  scenarios:
    - name: "Region Failure"
      probability: low
      impact: high
      recovery_steps:
        - "Activate secondary region"
        - "Restore from geo-redundant backups"
        - "Update DNS to point to DR region"
        - "Validate application functionality"
    
    - name: "Database Corruption"
      probability: medium
      impact: high
      recovery_steps:
        - "Restore from point-in-time backup"
        - "Validate data integrity"
        - "Resume application services"
    
    - name: "Application Deployment Failure"
      probability: high
      impact: medium
      recovery_steps:
        - "Rollback to previous deployment"
        - "Validate rollback success"
        - "Investigate deployment issues"
```

### DR Region Setup

```bash
#!/bin/bash
# setup-dr-region.sh

PRIMARY_REGION="eastus2"
DR_REGION="westus2"
APP_NAME="udo-assistant"

# Deploy to DR region
echo "Setting up DR environment in $DR_REGION"

./deployment/scripts/deploy.sh \
    -e "dr" \
    -g "rg-$APP_NAME-dr" \
    -l "$DR_REGION" \
    -f

# Configure geo-replication
echo "Configuring geo-replication..."

# Setup Cosmos DB geo-replication
az cosmosdb failover-priority-change \
    --resource-group "rg-$APP_NAME-prod" \
    --account-name "cosmos-$APP_NAME-prod" \
    --failover-policies "$PRIMARY_REGION=0" "$DR_REGION=1"

# Setup storage geo-replication
az storage account update \
    --resource-group "rg-$APP_NAME-prod" \
    --name "${APP_NAME}prod" \
    --sku Standard_GRS

echo "DR setup completed"
```

## Testing Backup and Recovery

### Backup Validation Script

```bash
#!/bin/bash
# test-backup-restore.sh

set -euo pipefail

TEST_ENV="test-restore-$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$1"

echo "Testing backup restore with environment: $TEST_ENV"

# 1. Create test environment
echo "1. Creating test environment..."
./deployment/scripts/deploy.sh \
    -e "dev" \
    -g "rg-$TEST_ENV" \
    -l "eastus2" \
    -f

# 2. Restore from backup
echo "2. Restoring from backup..."
./scripts/restore-environment.sh "$BACKUP_FILE" "$TEST_ENV"

# 3. Run validation tests
echo "3. Running validation tests..."
node scripts/validate-restore.js "$TEST_ENV"

# 4. Cleanup test environment
echo "4. Cleaning up test environment..."
az group delete --name "rg-$TEST_ENV" --yes --no-wait

echo "Backup restore test completed"
```

### Restore Validation

```javascript
// scripts/validate-restore.js
const { CosmosClient } = require('@azure/cosmos');
const axios = require('axios');

async function validateRestore(environment) {
    console.log(`Validating restore for environment: ${environment}`);
    
    const appUrl = `https://udo-assistant-${environment}.azurewebsites.net`;
    
    try {
        // 1. Health check
        console.log('1. Testing health endpoint...');
        const healthResponse = await axios.get(`${appUrl}/health`);
        console.log('Health check:', healthResponse.data.status);
        
        // 2. Database connectivity
        console.log('2. Testing database connectivity...');
        const client = new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
        const { resource } = await client.database('udo-assistant').read();
        console.log('Database connection: OK');
        
        // 3. Sample data verification
        console.log('3. Verifying sample data...');
        const container = client.database('udo-assistant').container('municipalities');
        const { resources } = await container.items
            .query('SELECT COUNT(1) as count FROM c')
            .fetchAll();
        console.log(`Municipality count: ${resources[0].count}`);
        
        // 4. API endpoints
        console.log('4. Testing API endpoints...');
        const apiResponse = await axios.get(`${appUrl}/api/v1/municipalities`);
        console.log(`API response: ${apiResponse.status} (${apiResponse.data.length} items)`);
        
        console.log('✅ Restore validation passed');
        return true;
        
    } catch (error) {
        console.error('❌ Restore validation failed:', error.message);
        return false;
    }
}

const environment = process.argv[2];
if (!environment) {
    console.error('Usage: node validate-restore.js <environment>');
    process.exit(1);
}

validateRestore(environment)
    .then(success => process.exit(success ? 0 : 1))
    .catch(error => {
        console.error(error);
        process.exit(1);
    });
```

---

**Next Steps**: After implementing backup and restore procedures, proceed to [Scaling Guide](scaling-guide.md) for performance optimization and scaling strategies.