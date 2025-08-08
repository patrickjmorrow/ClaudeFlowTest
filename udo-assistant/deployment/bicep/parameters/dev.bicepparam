using '../main.bicep'

// Development environment parameters
param appName = 'udo-assistant'
param environmentName = 'dev'
param location = 'East US 2'
param appServicePlanSku = 'B1'
param adminEmail = 'admin@company.com'
param databaseThroughput = 400
param enableMonitoring = true
param enableBackup = false
param enableAutoScale = false