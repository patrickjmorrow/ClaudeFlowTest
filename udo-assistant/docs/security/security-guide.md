# Security Implementation Guide

Comprehensive security guide for the UDO Assistant application covering all aspects of security implementation, monitoring, and compliance.

## Table of Contents

1. [Security Overview](#security-overview)
2. [Authentication and Authorization](#authentication-and-authorization)
3. [Data Protection](#data-protection)
4. [Network Security](#network-security)
5. [Application Security](#application-security)
6. [Infrastructure Security](#infrastructure-security)
7. [Monitoring and Incident Response](#monitoring-and-incident-response)
8. [Compliance and Governance](#compliance-and-governance)

## Security Overview

The UDO Assistant implements a defense-in-depth security strategy with multiple layers of protection:

### Security Architecture

```mermaid
graph TB
    subgraph "External Layer"
        CDN[Azure CDN + WAF]
        APIM[API Management]
    end
    
    subgraph "Network Layer"
        VNet[Virtual Network]
        NSG[Network Security Groups]
        Firewall[Azure Firewall]
    end
    
    subgraph "Application Layer"
        WebApp[App Service]
        Auth[Authentication]
        RBAC[Role-Based Access]
    end
    
    subgraph "Data Layer"
        KeyVault[Key Vault]
        Cosmos[Cosmos DB]
        Storage[Blob Storage]
        Encrypt[Encryption at Rest]
    end
    
    subgraph "Monitoring Layer"
        Sentinel[Azure Sentinel]
        Monitor[Azure Monitor]
        Defender[Azure Defender]
    end
    
    Internet --> CDN
    CDN --> APIM
    APIM --> VNet
    VNet --> WebApp
    WebApp --> Auth
    Auth --> RBAC
    RBAC --> KeyVault
    RBAC --> Cosmos
    RBAC --> Storage
    
    All --> Monitor
    Monitor --> Sentinel
```

### Security Principles

1. **Zero Trust**: Never trust, always verify
2. **Least Privilege**: Minimum required permissions
3. **Defense in Depth**: Multiple security layers
4. **Encryption Everywhere**: Data in transit and at rest
5. **Continuous Monitoring**: 24/7 security monitoring
6. **Incident Response**: Rapid response to threats

## Authentication and Authorization

### Azure Active Directory Integration

```javascript
// backend/src/middleware/auth.js
const { DefaultAzureCredential } = require('@azure/identity');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

class AuthenticationMiddleware {
    constructor() {
        this.jwksClient = jwksClient({
            jwksUri: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/discovery/v2.0/keys`,
            requestHeaders: {}, // Optional
            timeout: 30000, // Defaults to 30s
            cache: true,
            cacheMaxEntries: 5,
            cacheMaxAge: 600000, // 10 minutes
        });
    }
    
    async verifyToken(token) {
        try {
            const decoded = jwt.decode(token, { complete: true });
            const kid = decoded.header.kid;
            
            const key = await this.getSigningKey(kid);
            const verified = jwt.verify(token, key, {
                audience: process.env.AZURE_CLIENT_ID,
                issuer: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/v2.0`,
                algorithms: ['RS256']
            });
            
            return verified;
        } catch (error) {
            throw new Error('Token validation failed');
        }
    }
    
    async getSigningKey(kid) {
        const key = await this.jwksClient.getSigningKey(kid);
        return key.getPublicKey();
    }
    
    middleware() {
        return async (req, res, next) => {
            try {
                const token = req.headers.authorization?.replace('Bearer ', '');
                
                if (!token) {
                    return res.status(401).json({ error: 'No token provided' });
                }
                
                const user = await this.verifyToken(token);
                req.user = user;
                
                // Log authentication event
                console.log(`User authenticated: ${user.preferred_username}`);
                
                next();
            } catch (error) {
                console.error('Authentication failed:', error.message);
                res.status(401).json({ error: 'Authentication failed' });
            }
        };
    }
}

module.exports = AuthenticationMiddleware;
```

### Role-Based Access Control (RBAC)

```javascript
// backend/src/middleware/authorization.js
class AuthorizationMiddleware {
    constructor() {
        this.roles = {
            SUPER_ADMIN: {
                permissions: ['*']
            },
            ADMIN: {
                permissions: [
                    'municipalities:*',
                    'documents:*',
                    'requests:*',
                    'system:read'
                ]
            },
            MANAGER: {
                permissions: [
                    'municipalities:read',
                    'municipalities:update',
                    'documents:*',
                    'requests:read',
                    'requests:update'
                ]
            },
            EDITOR: {
                permissions: [
                    'documents:read',
                    'documents:create',
                    'documents:update',
                    'requests:read'
                ]
            },
            REVIEWER: {
                permissions: [
                    'documents:read',
                    'documents:approve',
                    'requests:read',
                    'requests:update'
                ]
            },
            VIEWER: {
                permissions: [
                    'municipalities:read',
                    'documents:read',
                    'requests:read'
                ]
            }
        };
    }
    
    hasPermission(userRoles, requiredPermission) {
        for (const role of userRoles) {
            const rolePermissions = this.roles[role]?.permissions || [];
            
            // Check for wildcard permission
            if (rolePermissions.includes('*')) {
                return true;
            }
            
            // Check for exact permission match
            if (rolePermissions.includes(requiredPermission)) {
                return true;
            }
            
            // Check for wildcard resource permission
            const [resource] = requiredPermission.split(':');
            if (rolePermissions.includes(`${resource}:*`)) {
                return true;
            }
        }
        
        return false;
    }
    
    requirePermission(permission) {
        return (req, res, next) => {
            try {
                const userRoles = req.user?.roles || [];
                
                if (this.hasPermission(userRoles, permission)) {
                    // Log authorization success
                    console.log(`Authorization granted: ${req.user.preferred_username} - ${permission}`);
                    next();
                } else {
                    // Log authorization failure
                    console.warn(`Authorization denied: ${req.user.preferred_username} - ${permission}`);
                    res.status(403).json({ error: 'Insufficient permissions' });
                }
            } catch (error) {
                console.error('Authorization error:', error.message);
                res.status(500).json({ error: 'Authorization failed' });
            }
        };
    }
}

module.exports = AuthorizationMiddleware;
```

### API Key Authentication (Public Endpoints)

```javascript
// backend/src/middleware/apiKeyAuth.js
class ApiKeyAuth {
    constructor() {
        this.validApiKeys = new Set(process.env.API_KEYS?.split(',') || []);
        this.rateLimiter = new Map();
    }
    
    validateApiKey(apiKey) {
        return this.validApiKeys.has(apiKey);
    }
    
    checkRateLimit(apiKey, limit = 100, window = 3600000) { // 100 requests per hour
        const now = Date.now();
        const keyData = this.rateLimiter.get(apiKey) || { count: 0, resetTime: now + window };
        
        if (now > keyData.resetTime) {
            keyData.count = 0;
            keyData.resetTime = now + window;
        }
        
        keyData.count++;
        this.rateLimiter.set(apiKey, keyData);
        
        return keyData.count <= limit;
    }
    
    middleware() {
        return (req, res, next) => {
            const apiKey = req.headers['x-api-key'] || req.query.apiKey;
            
            if (!apiKey) {
                return res.status(401).json({ error: 'API key required' });
            }
            
            if (!this.validateApiKey(apiKey)) {
                console.warn(`Invalid API key attempt: ${apiKey.substring(0, 8)}...`);
                return res.status(401).json({ error: 'Invalid API key' });
            }
            
            if (!this.checkRateLimit(apiKey)) {
                console.warn(`Rate limit exceeded for API key: ${apiKey.substring(0, 8)}...`);
                return res.status(429).json({ error: 'Rate limit exceeded' });
            }
            
            req.apiKey = apiKey;
            next();
        };
    }
}

module.exports = ApiKeyAuth;
```

## Data Protection

### Encryption at Rest

```bicep
// Cosmos DB encryption
resource cosmosAccount 'Microsoft.DocumentDB/databaseAccounts@2023-04-15' = {
  properties: {
    encryption: {
      keySource: 'Microsoft.Keyvault'
      keyVaultKeyUri: keyVaultKey.properties.keyUri
    }
  }
}

// Storage Account encryption
resource storageAccount 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  properties: {
    encryption: {
      keySource: 'Microsoft.Keyvault'
      keyVaultProperties: {
        keyName: 'storage-encryption-key'
        keyVaultUri: keyVault.properties.vaultUri
      }
      services: {
        blob: {
          enabled: true
          keyType: 'Account'
        }
        file: {
          enabled: true
          keyType: 'Account'
        }
      }
    }
  }
}
```

### Encryption in Transit

```javascript
// backend/src/middleware/security.js
const helmet = require('helmet');
const compression = require('compression');

function securityMiddleware(app) {
    // Security headers
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                scriptSrc: ["'self'"],
                imgSrc: ["'self'", "data:", "https:"],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"],
                objectSrc: ["'none'"],
                mediaSrc: ["'self'"],
                frameSrc: ["'none'"],
            },
        },
        crossOriginEmbedderPolicy: false,
        hsts: {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true
        }
    }));
    
    // Force HTTPS
    app.use((req, res, next) => {
        if (req.header('x-forwarded-proto') !== 'https') {
            res.redirect(`https://${req.header('host')}${req.url}`);
        } else {
            next();
        }
    });
    
    // Compression
    app.use(compression());
    
    // Request size limits
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ limit: '10mb', extended: true }));
}

module.exports = securityMiddleware;
```

### Secrets Management

```javascript
// backend/src/services/SecretService.js
const { SecretClient } = require('@azure/keyvault-secrets');
const { DefaultAzureCredential } = require('@azure/identity');

class SecretService {
    constructor() {
        const credential = new DefaultAzureCredential();
        this.client = new SecretClient(
            process.env.KEY_VAULT_URL,
            credential
        );
        this.cache = new Map();
        this.cacheTimeout = 300000; // 5 minutes
    }
    
    async getSecret(secretName) {
        // Check cache first
        const cached = this.cache.get(secretName);
        if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
            return cached.value;
        }
        
        try {
            const secret = await this.client.getSecret(secretName);
            
            // Cache the secret
            this.cache.set(secretName, {
                value: secret.value,
                timestamp: Date.now()
            });
            
            return secret.value;
        } catch (error) {
            console.error(`Failed to retrieve secret ${secretName}:`, error.message);
            throw new Error('Secret retrieval failed');
        }
    }
    
    async setSecret(secretName, secretValue, options = {}) {
        try {
            await this.client.setSecret(secretName, secretValue, options);
            
            // Invalidate cache
            this.cache.delete(secretName);
            
            console.log(`Secret ${secretName} updated successfully`);
        } catch (error) {
            console.error(`Failed to set secret ${secretName}:`, error.message);
            throw new Error('Secret storage failed');
        }
    }
    
    clearCache() {
        this.cache.clear();
    }
}

module.exports = SecretService;
```

## Network Security

### Web Application Firewall (WAF)

```bicep
// CDN with WAF
resource cdnProfile 'Microsoft.Cdn/profiles@2023-05-01' = {
  properties: {
    sku: {
      name: 'Standard_Microsoft'
    }
  }
}

resource wafPolicy 'Microsoft.Network/ApplicationGatewayWebApplicationFirewallPolicies@2023-09-01' = {
  properties: {
    policySettings: {
      requestBodyCheck: true
      maxRequestBodySizeInKb: 128
      fileUploadLimitInMb: 100
      state: 'Enabled'
      mode: 'Prevention'
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'OWASP'
          ruleSetVersion: '3.2'
          ruleGroupOverrides: []
        }
        {
          ruleSetType: 'Microsoft_BotManagerRuleSet'
          ruleSetVersion: '0.1'
        }
      ]
    }
    customRules: [
      {
        name: 'RateLimitRule'
        priority: 100
        state: 'Enabled'
        ruleType: 'RateLimitRule'
        rateLimitThreshold: 100
        rateLimitDurationInMinutes: 1
        matchConditions: [
          {
            matchVariables: [
              {
                variableName: 'RemoteAddr'
              }
            ]
            operator: 'IPMatch'
            matchValues: ['0.0.0.0/0']
          }
        ]
        action: 'Block'
      }
    ]
  }
}
```

### Network Security Groups

```bicep
// Network Security Group
resource nsg 'Microsoft.Network/networkSecurityGroups@2023-09-01' = {
  properties: {
    securityRules: [
      {
        name: 'AllowHTTPS'
        properties: {
          protocol: 'Tcp'
          sourcePortRange: '*'
          destinationPortRange: '443'
          sourceAddressPrefix: '*'
          destinationAddressPrefix: '*'
          access: 'Allow'
          priority: 100
          direction: 'Inbound'
        }
      }
      {
        name: 'AllowHTTP'
        properties: {
          protocol: 'Tcp'
          sourcePortRange: '*'
          destinationPortRange: '80'
          sourceAddressPrefix: '*'
          destinationAddressPrefix: '*'
          access: 'Allow'
          priority: 110
          direction: 'Inbound'
        }
      }
      {
        name: 'DenyAll'
        properties: {
          protocol: '*'
          sourcePortRange: '*'
          destinationPortRange: '*'
          sourceAddressPrefix: '*'
          destinationAddressPrefix: '*'
          access: 'Deny'
          priority: 4096
          direction: 'Inbound'
        }
      }
    ]
  }
}
```

### IP Restrictions

```bicep
// App Service IP restrictions
resource webApp 'Microsoft.Web/sites@2023-01-01' = {
  properties: {
    siteConfig: {
      ipSecurityRestrictions: [
        {
          ipAddress: '10.0.0.0/8'
          action: 'Allow'
          priority: 100
          name: 'Internal Network'
        }
        {
          ipAddress: '172.16.0.0/12'
          action: 'Allow'
          priority: 110
          name: 'Private Network'
        }
        {
          ipAddress: '192.168.0.0/16'
          action: 'Allow'
          priority: 120
          name: 'Local Network'
        }
        {
          ipAddress: '0.0.0.0/0'
          action: 'Deny'
          priority: 2147483647
          name: 'Deny All'
        }
      ]
    }
  }
}
```

## Application Security

### Input Validation

```javascript
// backend/src/middleware/validation.js
const Joi = require('joi');
const DOMPurify = require('isomorphic-dompurify');

class ValidationMiddleware {
    static schemas = {
        municipality: Joi.object({
            name: Joi.string().min(1).max(100).required(),
            state: Joi.string().length(2).uppercase().required(),
            population: Joi.number().integer().min(0).max(50000000),
            latitude: Joi.number().min(-90).max(90),
            longitude: Joi.number().min(-180).max(180),
            email: Joi.string().email(),
            phone: Joi.string().pattern(/^\+?[1-9]\d{1,14}$/),
            website: Joi.string().uri()
        }),
        
        document: Joi.object({
            title: Joi.string().min(1).max(200).required(),
            description: Joi.string().max(1000),
            category: Joi.string().valid('udo', 'design-manual', 'zoning', 'building-code', 'other').required(),
            keywords: Joi.array().items(Joi.string().max(50)).max(20),
            municipalityId: Joi.string().guid({ version: 'uuidv4' }).required()
        }),
        
        request: Joi.object({
            requestType: Joi.string().valid('new-municipality', 'document-addition', 'access-request').required(),
            priority: Joi.string().valid('low', 'medium', 'high', 'critical').default('medium'),
            description: Joi.string().min(10).max(2000).required(),
            requesterName: Joi.string().min(1).max(100).required(),
            requesterEmail: Joi.string().email().required()
        })
    };
    
    static validate(schema) {
        return (req, res, next) => {
            const { error, value } = schema.validate(req.body, {
                abortEarly: false,
                stripUnknown: true
            });
            
            if (error) {
                const errors = error.details.map(detail => ({
                    field: detail.path.join('.'),
                    message: detail.message
                }));
                
                return res.status(400).json({
                    error: 'Validation failed',
                    details: errors
                });
            }
            
            // Sanitize input
            req.body = this.sanitizeInput(value);
            next();
        };
    }
    
    static sanitizeInput(input) {
        if (typeof input === 'string') {
            return DOMPurify.sanitize(input);
        }
        
        if (Array.isArray(input)) {
            return input.map(item => this.sanitizeInput(item));
        }
        
        if (typeof input === 'object' && input !== null) {
            const sanitized = {};
            for (const [key, value] of Object.entries(input)) {
                sanitized[key] = this.sanitizeInput(value);
            }
            return sanitized;
        }
        
        return input;
    }
}

module.exports = ValidationMiddleware;
```

### SQL Injection Prevention

```javascript
// backend/src/services/CosmosService.js
class CosmosService {
    constructor(cosmosClient) {
        this.client = cosmosClient;
    }
    
    async queryDocuments(containerName, query, parameters = []) {
        try {
            const container = this.client.database('udo-assistant').container(containerName);
            
            // Use parameterized queries to prevent injection
            const querySpec = {
                query: query,
                parameters: parameters.map((param, index) => ({
                    name: `@param${index}`,
                    value: param
                }))
            };
            
            const { resources } = await container.items.query(querySpec).fetchAll();
            return resources;
        } catch (error) {
            console.error('Query execution failed:', error.message);
            throw new Error('Database query failed');
        }
    }
    
    async getMunicipalities(filters = {}) {
        let query = 'SELECT * FROM c WHERE 1=1';
        const parameters = [];
        
        if (filters.state) {
            query += ' AND c.state = @param' + parameters.length;
            parameters.push(filters.state);
        }
        
        if (filters.population) {
            query += ' AND c.population >= @param' + parameters.length;
            parameters.push(filters.population);
        }
        
        return this.queryDocuments('municipalities', query, parameters);
    }
}

module.exports = CosmosService;
```

### Cross-Site Scripting (XSS) Prevention

```javascript
// frontend/src/utils/sanitization.js
import DOMPurify from 'dompurify';

export class SanitizationService {
    static sanitizeHtml(dirty) {
        return DOMPurify.sanitize(dirty, {
            ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p', 'br'],
            ALLOWED_ATTR: []
        });
    }
    
    static sanitizeText(text) {
        if (typeof text !== 'string') return text;
        
        return text
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/\//g, '&#x2F;');
    }
    
    static sanitizeUrl(url) {
        if (typeof url !== 'string') return '';
        
        try {
            const parsed = new URL(url);
            if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
                return parsed.href;
            }
        } catch (e) {
            // Invalid URL
        }
        
        return '';
    }
}
```

## Infrastructure Security

### Azure Security Center Integration

```bicep
// Security Center workspace
resource logAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 90
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true
      disableLocalAuth: false
    }
  }
}

// Security solution
resource securitySolution 'Microsoft.OperationsManagement/solutions@2015-11-01-preview' = {
  properties: {
    workspaceResourceId: logAnalyticsWorkspace.id
  }
  plan: {
    name: 'Security(${logAnalyticsWorkspace.name})'
    product: 'OMSGallery/Security'
    promotionCode: ''
    publisher: 'Microsoft'
  }
}
```

### Vulnerability Scanning

```yaml
# .github/workflows/security-scan.yml
name: Security Scan

on:
  schedule:
    - cron: '0 2 * * *'  # Daily at 2 AM
  push:
    branches: [main, develop]

jobs:
  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        
      - name: Run Trivy vulnerability scanner
        uses: aquasecurity/trivy-action@master
        with:
          scan-type: 'fs'
          scan-ref: '.'
          format: 'sarif'
          output: 'trivy-results.sarif'
          
      - name: Upload Trivy scan results to GitHub Security tab
        uses: github/codeql-action/upload-sarif@v2
        if: always()
        with:
          sarif_file: 'trivy-results.sarif'
          
      - name: Run Snyk to check for vulnerabilities
        uses: snyk/actions/node@master
        env:
          SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
        with:
          args: --severity-threshold=high
```

## Monitoring and Incident Response

### Security Monitoring

```kql
// Security-related KQL queries for Azure Sentinel

// Failed login attempts
SigninLogs
| where TimeGenerated > ago(1h)
| where ResultType != 0
| summarize FailedAttempts = count() by UserPrincipalName, IPAddress
| where FailedAttempts > 5
| order by FailedAttempts desc

// Suspicious API activity
AppRequests
| where TimeGenerated > ago(1h)
| where ResponseCode in (401, 403, 429)
| summarize SuspiciousRequests = count() by ClientIP, Url
| where SuspiciousRequests > 10
| order by SuspiciousRequests desc

// Anomalous data access patterns
AppTraces
| where TimeGenerated > ago(24h)
| where Message contains "data access"
| extend UserId = tostring(Properties.userId)
| extend ResourceId = tostring(Properties.resourceId)
| summarize AccessCount = count() by UserId, ResourceId
| where AccessCount > 100
| order by AccessCount desc
```

### Incident Response Automation

```javascript
// backend/src/security/incidentResponse.js
class IncidentResponseSystem {
    constructor(alertingService, logService) {
        this.alerting = alertingService;
        this.logger = logService;
    }
    
    async handleSecurityIncident(incident) {
        const severity = this.assessSeverity(incident);
        
        // Log incident
        await this.logger.logSecurityEvent({
            type: 'security_incident',
            severity,
            details: incident,
            timestamp: new Date().toISOString()
        });
        
        // Automatic response based on severity
        switch (severity) {
            case 'CRITICAL':
                await this.handleCriticalIncident(incident);
                break;
            case 'HIGH':
                await this.handleHighIncident(incident);
                break;
            case 'MEDIUM':
                await this.handleMediumIncident(incident);
                break;
            default:
                await this.handleLowIncident(incident);
        }
    }
    
    async handleCriticalIncident(incident) {
        // Immediate containment
        await this.blockSuspiciousIPs(incident.sourceIPs);
        await this.disableSuspiciousAccounts(incident.userAccounts);
        
        // Alert security team
        await this.alerting.sendCriticalAlert({
            title: 'CRITICAL Security Incident',
            message: `Critical security incident detected: ${incident.type}`,
            details: incident,
            contacts: ['security-team@company.com', 'ciso@company.com']
        });
        
        // Initiate incident response procedure
        await this.initiateIncidentResponse(incident);
    }
    
    async blockSuspiciousIPs(ips) {
        for (const ip of ips) {
            try {
                // Add to WAF block list
                await this.updateWAFRules(ip, 'BLOCK');
                console.log(`Blocked suspicious IP: ${ip}`);
            } catch (error) {
                console.error(`Failed to block IP ${ip}:`, error.message);
            }
        }
    }
    
    assessSeverity(incident) {
        const weights = {
            'unauthorized_access': 4,
            'data_breach': 5,
            'privilege_escalation': 4,
            'malware_detected': 3,
            'suspicious_activity': 2,
            'failed_authentication': 1
        };
        
        const baseWeight = weights[incident.type] || 1;
        const impactMultiplier = incident.affectedUsers > 100 ? 1.5 : 1;
        const sensitivityMultiplier = incident.involvesSensitiveData ? 1.5 : 1;
        
        const score = baseWeight * impactMultiplier * sensitivityMultiplier;
        
        if (score >= 7) return 'CRITICAL';
        if (score >= 5) return 'HIGH';
        if (score >= 3) return 'MEDIUM';
        return 'LOW';
    }
}

module.exports = IncidentResponseSystem;
```

## Compliance and Governance

### SOC 2 Compliance

```javascript
// backend/src/compliance/auditLogger.js
class AuditLogger {
    constructor(logAnalyticsClient) {
        this.client = logAnalyticsClient;
    }
    
    async logUserAction(userId, action, resource, details = {}) {
        const auditEvent = {
            timestamp: new Date().toISOString(),
            userId,
            action,
            resource,
            details,
            ipAddress: details.ipAddress,
            userAgent: details.userAgent,
            sessionId: details.sessionId,
            success: details.success !== false,
            compliance: {
                soc2: true,
                gdpr: details.gdprRelevant || false
            }
        };
        
        await this.client.track(auditEvent);
        
        // Store in immutable audit log
        await this.storeAuditRecord(auditEvent);
    }
    
    async logDataAccess(userId, dataType, recordIds, purpose) {
        await this.logUserAction(userId, 'DATA_ACCESS', dataType, {
            recordIds,
            purpose,
            gdprRelevant: true,
            dataClassification: this.classifyData(dataType)
        });
    }
    
    async logDataModification(userId, dataType, recordId, changes) {
        await this.logUserAction(userId, 'DATA_MODIFY', dataType, {
            recordId,
            changes: this.sanitizeChanges(changes),
            gdprRelevant: true
        });
    }
    
    classifyData(dataType) {
        const classifications = {
            'municipalities': 'PUBLIC',
            'documents': 'PUBLIC',
            'users': 'CONFIDENTIAL',
            'requests': 'INTERNAL',
            'system_logs': 'RESTRICTED'
        };
        
        return classifications[dataType] || 'UNKNOWN';
    }
}
```

### GDPR Compliance

```javascript
// backend/src/compliance/gdprService.js
class GDPRService {
    constructor(cosmosService, auditLogger) {
        this.cosmos = cosmosService;
        this.audit = auditLogger;
    }
    
    async handleDataSubjectRequest(requestType, userId, dataSubject) {
        await this.audit.logUserAction(userId, `GDPR_${requestType}`, 'DATA_SUBJECT', {
            dataSubject: dataSubject.email,
            requestType
        });
        
        switch (requestType) {
            case 'ACCESS':
                return await this.handleAccessRequest(dataSubject);
            case 'RECTIFICATION':
                return await this.handleRectificationRequest(dataSubject);
            case 'ERASURE':
                return await this.handleErasureRequest(dataSubject);
            case 'PORTABILITY':
                return await this.handlePortabilityRequest(dataSubject);
            default:
                throw new Error('Unsupported GDPR request type');
        }
    }
    
    async handleAccessRequest(dataSubject) {
        const personalData = await this.findPersonalData(dataSubject.email);
        
        return {
            requestType: 'ACCESS',
            dataSubject: dataSubject.email,
            data: this.anonymizeInternalData(personalData),
            generatedAt: new Date().toISOString(),
            retentionPeriod: '30 days'
        };
    }
    
    async handleErasureRequest(dataSubject) {
        const personalData = await this.findPersonalData(dataSubject.email);
        
        // Check for legal basis to retain data
        const retentionRequired = this.checkRetentionRequirements(personalData);
        
        if (retentionRequired.length > 0) {
            return {
                status: 'PARTIAL_ERASURE',
                message: 'Some data must be retained for legal compliance',
                retainedData: retentionRequired,
                erasedData: personalData.length - retentionRequired.length
            };
        }
        
        // Proceed with erasure
        await this.erasePersonalData(dataSubject.email);
        
        return {
            status: 'COMPLETE_ERASURE',
            erasedRecords: personalData.length,
            completedAt: new Date().toISOString()
        };
    }
    
    async findPersonalData(email) {
        const containers = ['users', 'requests', 'audit_logs'];
        const personalData = [];
        
        for (const container of containers) {
            const records = await this.cosmos.queryDocuments(
                container,
                'SELECT * FROM c WHERE CONTAINS(LOWER(c.email), LOWER(@email)) OR CONTAINS(LOWER(c.requesterEmail), LOWER(@email))',
                [email]
            );
            
            personalData.push(...records.map(record => ({
                container,
                id: record.id,
                data: record
            })));
        }
        
        return personalData;
    }
}
```

### Compliance Reporting

```javascript
// scripts/generate-compliance-report.js
class ComplianceReporter {
    async generateSOC2Report(startDate, endDate) {
        const report = {
            period: { startDate, endDate },
            controls: {
                CC1: await this.assessControlEnvironment(),
                CC2: await this.assessCommunicationControl(),
                CC3: await this.assessRiskAssessment(),
                CC4: await this.assessMonitoringActivities(),
                CC5: await this.assessControlActivities(),
                CC6: await this.assessLogicalAccess(),
                CC7: await this.assessSystemOperations(),
                CC8: await this.assessChangeManagement(),
                CC9: await this.assessRiskMitigation()
            },
            evidence: await this.collectEvidence(startDate, endDate),
            exceptions: await this.identifyExceptions(startDate, endDate)
        };
        
        return report;
    }
    
    async assessLogicalAccess() {
        return {
            control: 'Logical and Physical Access Controls',
            status: 'EFFECTIVE',
            evidence: [
                'Multi-factor authentication implemented',
                'Role-based access controls in place',
                'Regular access reviews conducted',
                'Privileged access monitoring active'
            ],
            metrics: {
                mfaAdoptionRate: '100%',
                accessReviewCompliance: '95%',
                privilegedAccountCount: 12
            }
        };
    }
}
```

---

**Security Contacts:**
- **Security Team**: security@company.com
- **CISO**: ciso@company.com
- **Incident Response**: security-incident@company.com
- **Compliance Officer**: compliance@company.com

**Emergency Security Hotline**: +1-800-SECURITY