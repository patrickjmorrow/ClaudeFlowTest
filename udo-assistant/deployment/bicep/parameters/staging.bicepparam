using '../main.bicep'

// Staging environment parameters
param appName = 'udo-assistant'
param environmentName = 'staging'
param location = 'East US 2'
param appServicePlanSku = 'P1v2'
param adminEmail = 'admin@company.com'
param databaseThroughput = 800
param enableMonitoring = true
param enableBackup = true
param enableAutoScale = true