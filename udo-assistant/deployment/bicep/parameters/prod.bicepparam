using '../main.bicep'

// Production environment parameters
param appName = 'udo-assistant'
param environmentName = 'prod'
param location = 'East US 2'
param appServicePlanSku = 'P2v2'
param adminEmail = 'admin@company.com'
param databaseThroughput = 1000
param enableMonitoring = true
param enableBackup = true
param enableAutoScale = true