# Security Architecture and Authentication Flows

## Security Overview

### Security Principles
1. **Zero Trust Architecture**: Never trust, always verify
2. **Defense in Depth**: Multiple layers of security controls
3. **Least Privilege Access**: Minimum required permissions
4. **Data Classification**: Sensitive data protection
5. **Audit and Compliance**: Complete activity logging
6. **Secure by Design**: Security built into every component

### Compliance Requirements
- **SOC 2 Type II**: Security, availability, processing integrity
- **GDPR**: Data privacy for EU citizens
- **CCPA**: California consumer privacy
- **HIPAA**: Healthcare data protection (if applicable)
- **State/Local**: Municipal data protection requirements

---

## Authentication Architecture

### Multi-Tier Authentication Flow

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Client App    │    │ Azure AD B2C    │    │  Auth Service   │
│                 │───▶│                 │───▶│                 │
│ • React SPA     │    │ • Social Login  │    │ • Token Validation
│ • Mobile App    │    │ • SAML/OIDC     │    │ • User Context  │
│ • Admin Portal  │    │ • MFA Support   │    │ • Role Resolution
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  JWT Token      │    │  Refresh Token  │    │ Session Store   │
│                 │    │                 │    │                 │
│ • Access Token  │    │ • HttpOnly      │    │ • Redis Cache   │
│ • Short Lived   │    │ • Secure Flag   │    │ • Session TTL   │
│ • Claims Based  │    │ • Rotation      │    │ • Concurrent    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Authentication Flow Implementation

```typescript
interface AuthenticationFlow {
  // Step 1: Initial Authentication
  initiateAuth: {
    endpoint: '/auth/login';
    method: 'POST';
    request: {
      email: string;
      password: string;
      mfaCode?: string;
      deviceId?: string;
    };
    response: {
      accessToken: string;      // JWT, 15-minute expiry
      refreshToken: string;     // HttpOnly cookie, 7-day expiry
      user: UserProfile;
      municipalities: Municipality[];
      mfaRequired?: boolean;
    };
  };

  // Step 2: Token Validation
  validateToken: {
    middleware: 'JWT_VERIFY';
    checks: [
      'signature-validation',
      'expiry-check', 
      'issuer-verification',
      'audience-verification',
      'revocation-check'
    ];
  };

  // Step 3: Token Refresh
  refreshToken: {
    endpoint: '/auth/refresh';
    method: 'POST';
    authentication: 'refresh-token-cookie';
    response: {
      accessToken: string;      // New JWT
      expiresIn: number;
    };
  };
}

// JWT Claims Structure
interface JWTClaims {
  // Standard Claims
  iss: 'udo-search-assistant';           // Issuer
  aud: 'udo-web-app';                   // Audience
  sub: string;                          // User ID
  iat: number;                          // Issued at
  exp: number;                          // Expires at
  jti: string;                          // JWT ID (for revocation)

  // Custom Claims
  email: string;
  firstName: string;
  lastName: string;
  role: 'user' | 'admin' | 'super_admin';
  municipalities: string[];             // Accessible municipalities
  permissions: Permission[];
  sessionId: string;                    // For session tracking
  deviceId?: string;                    // Device fingerprint
}
```

---

## Authorization Framework

### Role-Based Access Control (RBAC)

```typescript
interface AuthorizationModel {
  roles: {
    super_admin: {
      description: 'System administrator with full access';
      permissions: ['*'];                // All permissions
      municipalities: ['*'];             // All municipalities
    };
    
    admin: {
      description: 'Municipality administrator';
      permissions: [
        'municipality.read',
        'municipality.config.update',
        'documents.upload',
        'documents.delete',
        'users.manage',
        'analytics.view'
      ];
      municipalities: string[];          // Assigned municipalities only
    };
    
    user: {
      description: 'Regular user with search access';
      permissions: [
        'documents.search',
        'chat.create',
        'chat.participate',
        'municipality.request'
      ];
      municipalities: string[];          // Accessible municipalities
    };
  };
}

// Permission-based middleware
interface PermissionCheck {
  requirePermissions: (permissions: string[]) => Middleware;
  requireMunicipalityAccess: (municipalityId: string) => Middleware;
  requireRole: (roles: string[]) => Middleware;
}

// Usage examples
app.get('/api/v1/municipalities/:id/config', 
  authenticate,
  requirePermissions(['municipality.config.read']),
  requireMunicipalityAccess(params.id),
  getMunicipalityConfig
);

app.post('/api/v1/documents/upload',
  authenticate,
  requirePermissions(['documents.upload']),
  requireMunicipalityAccess(body.municipalityId),
  uploadDocuments
);
```

### Fine-Grained Permissions

```typescript
interface PermissionSystem {
  permissions: {
    // Municipality Management
    'municipality.create': 'Create new municipalities';
    'municipality.read': 'View municipality information';
    'municipality.update': 'Update municipality details';
    'municipality.delete': 'Delete municipalities';
    'municipality.config.read': 'View municipality configuration';
    'municipality.config.update': 'Update municipality configuration';
    'municipality.request.approve': 'Approve municipality requests';
    
    // Document Management
    'documents.upload': 'Upload new documents';
    'documents.read': 'View document content';
    'documents.delete': 'Delete documents';
    'documents.reprocess': 'Trigger document reprocessing';
    'documents.bulk_operations': 'Perform bulk document operations';
    
    // Search and Chat
    'search.execute': 'Perform searches';
    'search.advanced': 'Use advanced search features';
    'chat.create': 'Create new chat conversations';
    'chat.participate': 'Participate in chat conversations';
    'chat.export': 'Export chat conversations';
    
    // User Management
    'users.read': 'View user information';
    'users.create': 'Create new users';
    'users.update': 'Update user information';
    'users.delete': 'Delete user accounts';
    'users.permissions.manage': 'Manage user permissions';
    
    // Analytics and Reporting
    'analytics.view': 'View system analytics';
    'reports.generate': 'Generate custom reports';
    'logs.access': 'Access system logs';
    
    // System Administration
    'system.config.read': 'View system configuration';
    'system.config.update': 'Update system configuration';
    'system.monitoring': 'Access monitoring tools';
    'system.maintenance': 'Perform system maintenance';
  };
}
```

---

## Data Security and Encryption

### Data Classification

```typescript
interface DataClassification {
  levels: {
    public: {
      description: 'Information intended for public access';
      examples: ['municipality names', 'general contact info'];
      encryption: 'transit-only';
      retention: 'indefinite';
    };
    
    internal: {
      description: 'Information for internal use only';
      examples: ['user preferences', 'system logs'];
      encryption: 'rest-and-transit';
      retention: '7 years';
    };
    
    confidential: {
      description: 'Sensitive information requiring protection';
      examples: ['user PII', 'authentication tokens'];
      encryption: 'rest-and-transit-enhanced';
      retention: '5 years';
    };
    
    restricted: {
      description: 'Highly sensitive data with strict access controls';
      examples: ['admin credentials', 'API keys'];
      encryption: 'rest-and-transit-enhanced';
      access_logging: true;
      retention: '3 years';
    };
  };
}
```

### Encryption Standards

```typescript
interface EncryptionStandards {
  atRest: {
    algorithm: 'AES-256-GCM';
    keyManagement: 'Azure Key Vault';
    keyRotation: 'automatic-yearly';
    services: {
      cosmosDB: 'customer-managed-keys';
      blobStorage: 'customer-managed-keys';
      aiSearch: 'microsoft-managed-keys';
    };
  };
  
  inTransit: {
    protocol: 'TLS 1.3';
    cipher: 'ECDHE-RSA-AES256-GCM-SHA384';
    certificateManagement: 'Azure Key Vault';
    hsts: {
      enabled: true;
      maxAge: 31536000;  // 1 year
      includeSubDomains: true;
    };
  };
  
  applicationLevel: {
    sensitiveFields: {
      algorithm: 'AES-256-GCM';
      keyDerivation: 'PBKDF2-SHA256';
      fields: ['email', 'phone', 'address'];
    };
    tokenEncryption: {
      refreshTokens: 'AES-256-GCM';
      sessionTokens: 'ChaCha20-Poly1305';
    };
  };
}
```

---

## Azure Security Services Integration

### Azure Security Center Configuration

```typescript
interface AzureSecurityConfig {
  keyVault: {
    name: 'udo-assistant-kv';
    secrets: [
      'openai-api-key',
      'cosmosdb-connection-string',
      'storage-account-key',
      'jwt-signing-key',
      'sendgrid-api-key'
    ];
    accessPolicies: {
      applications: ['web-app', 'api-services'];
      users: ['admin-group'];
      permissions: ['get', 'list'];
    };
    monitoring: {
      auditLogging: true;
      alerts: ['unauthorized-access', 'key-near-expiry'];
    };
  };

  applicationGateway: {
    waf: {
      enabled: true;
      mode: 'Prevention';
      ruleSet: 'OWASP 3.2';
      customRules: [
        {
          name: 'RateLimitByIP';
          priority: 100;
          matchConditions: ['RemoteAddr'];
          action: 'Block';
          rateLimit: {
            threshold: 100;
            duration: 60;  // seconds
          };
        }
      ];
    };
    ssl: {
      policy: 'AppGwSslPolicy20220101S';
      certificates: 'key-vault-managed';
      minProtocolVersion: 'TLSv1_2';
    };
  };

  networkSecurity: {
    privateEndpoints: [
      'cosmosdb',
      'storage-account', 
      'key-vault',
      'ai-search'
    ];
    networkSecurityGroups: {
      webTier: {
        inbound: ['HTTPS:443', 'HTTP:80->HTTPS:443'];
        outbound: ['HTTPS:443'];
      };
      apiTier: {
        inbound: ['HTTPS:443 from web-tier'];
        outbound: ['HTTPS:443 to data-tier', 'HTTPS:443 to external-apis'];
      };
      dataTier: {
        inbound: ['TLS:1433 from api-tier'];
        outbound: ['deny-all'];
      };
    };
  };
}
```

### Identity and Access Management

```typescript
interface IAMConfiguration {
  azureAD: {
    tenantId: string;
    applicationId: string;
    clientSecret: 'stored-in-key-vault';
    
    userFlows: {
      signUpSignIn: {
        name: 'B2C_1_signupsignin';
        identityProviders: ['local-account', 'google', 'microsoft'];
        userAttributes: ['email', 'given_name', 'surname'];
        applicationClaims: ['email', 'given_name', 'surname', 'extension_municipality_access'];
      };
      
      profileEdit: {
        name: 'B2C_1_profileedit';
        userAttributes: ['given_name', 'surname', 'phone_number'];
      };
      
      passwordReset: {
        name: 'B2C_1_passwordreset';
        emailVerification: true;
      };
    };
    
    customPolicies: {
      municipalityAccess: {
        description: 'Custom claim for municipality access';
        claim: 'extension_municipality_access';
        source: 'external-api-call';
      };
    };
  };

  conditionalAccess: {
    policies: [
      {
        name: 'RequireMFAForAdmins';
        users: ['admin-group'];
        applications: ['admin-portal'];
        controls: ['mfa'];
      },
      {
        name: 'BlockHighRiskSignIns';
        conditions: ['sign-in-risk-high'];
        controls: ['block'];
      },
      {
        name: 'RequireCompliantDevice';
        users: ['all-users'];
        applications: ['sensitive-data-access'];
        controls: ['compliant-device'];
      }
    ];
  };
}
```

---

## Security Monitoring and Incident Response

### Security Monitoring

```typescript
interface SecurityMonitoring {
  azureSentinel: {
    dataConnectors: [
      'azure-active-directory',
      'application-gateway-waf',
      'key-vault',
      'app-service-logs'
    ];
    
    analyticsRules: [
      {
        name: 'Multiple Failed Login Attempts';
        query: 'SigninLogs | where ResultType != 0 | summarize FailedAttempts = count() by UserPrincipalName, bin(TimeGenerated, 5m)';
        threshold: 5;
        frequency: '5m';
        severity: 'Medium';
      },
      {
        name: 'Unusual File Access Pattern';
        query: 'StorageBlobLogs | where OperationName == "GetBlob" | summarize AccessCount = count() by UserIdentity, bin(TimeGenerated, 1h)';
        threshold: 100;
        frequency: '1h';
        severity: 'High';
      }
    ];
    
    automationRules: [
      {
        trigger: 'high-severity-incident';
        actions: ['notify-security-team', 'create-service-now-ticket'];
      }
    ];
  };

  applicationInsights: {
    securityMetrics: [
      'failed-authentication-count',
      'unauthorized-access-attempts',
      'suspicious-query-patterns',
      'data-access-violations'
    ];
    
    customEvents: {
      'security-violation': {
        properties: ['userId', 'action', 'resource', 'severity'];
        alerting: true;
      };
      'privilege-escalation': {
        properties: ['userId', 'oldRole', 'newRole', 'approver'];
        alerting: true;
      };
    };
  };
}
```

### Incident Response Plan

```typescript
interface IncidentResponsePlan {
  severityLevels: {
    critical: {
      description: 'System compromise, data breach, service unavailable';
      responseTime: '15 minutes';
      escalation: ['security-team', 'management', 'legal'];
      actions: [
        'isolate-affected-systems',
        'preserve-evidence',
        'notify-stakeholders',
        'activate-disaster-recovery'
      ];
    };
    
    high: {
      description: 'Security vulnerability, unauthorized access attempt';
      responseTime: '1 hour';
      escalation: ['security-team', 'it-operations'];
      actions: [
        'investigate-incident',
        'implement-containment',
        'assess-impact',
        'document-findings'
      ];
    };
    
    medium: {
      description: 'Policy violation, suspicious activity';
      responseTime: '4 hours';
      escalation: ['security-team'];
      actions: [
        'analyze-logs',
        'verify-legitimacy',
        'apply-countermeasures',
        'update-monitoring'
      ];
    };
  };

  communicationPlan: {
    internal: {
      channels: ['slack-security', 'email-distribution-list'];
      templates: ['incident-notification', 'status-update', 'resolution-summary'];
    };
    
    external: {
      customers: {
        triggers: ['data-breach', 'service-outage'];
        timeline: 'within 24 hours';
        channels: ['email', 'website-banner', 'status-page'];
      };
      
      regulators: {
        triggers: ['data-breach-with-pii'];
        timeline: 'within 72 hours';
        requirements: ['gdpr-breach-notification', 'state-attorney-general'];
      };
    };
  };
}
```

---

## Security Audit and Compliance

### Audit Logging

```typescript
interface AuditLogging {
  events: {
    authentication: [
      'login-success',
      'login-failure', 
      'logout',
      'password-change',
      'mfa-setup',
      'token-refresh'
    ];
    
    authorization: [
      'permission-check',
      'role-assignment',
      'access-denied',
      'privilege-escalation'
    ];
    
    dataAccess: [
      'document-view',
      'document-download',
      'search-query',
      'chat-conversation',
      'municipality-data-access'
    ];
    
    administration: [
      'user-creation',
      'user-modification',
      'municipality-creation',
      'configuration-change',
      'system-maintenance'
    ];
  };
  
  logFormat: {
    timestamp: 'ISO 8601 UTC';
    userId: string;
    sessionId: string;
    action: string;
    resource: string;
    result: 'success' | 'failure';
    ipAddress: string;
    userAgent: string;
    municipalityId?: string;
    additionalData?: Record<string, any>;
  };
  
  retention: {
    authentication: '2 years';
    dataAccess: '7 years';
    administration: '7 years';
    security: '10 years';
  };
  
  storage: {
    primary: 'azure-log-analytics';
    backup: 'azure-blob-storage-immutable';
    encryption: 'customer-managed-keys';
  };
}
```

### Compliance Framework

```typescript
interface ComplianceFramework {
  controls: {
    accessControl: {
      requirement: 'Implement role-based access control';
      implementation: ['azure-ad-rbac', 'custom-permissions'];
      evidence: ['user-access-reviews', 'permission-matrices'];
      testing: 'quarterly';
    };
    
    dataEncryption: {
      requirement: 'Encrypt sensitive data at rest and in transit';
      implementation: ['azure-key-vault', 'tls-1.3', 'aes-256'];
      evidence: ['encryption-certificates', 'key-management-logs'];
      testing: 'annually';
    };
    
    auditLogging: {
      requirement: 'Log all security-relevant events';
      implementation: ['azure-monitor', 'custom-audit-middleware'];
      evidence: ['audit-log-samples', 'log-retention-policies'];
      testing: 'monthly';
    };
    
    incidentResponse: {
      requirement: 'Maintain incident response procedures';
      implementation: ['documented-procedures', 'response-team'];
      evidence: ['incident-reports', 'training-records'];
      testing: 'semi-annually';
    };
  };
  
  assessments: {
    soc2: {
      frequency: 'annual';
      auditor: 'third-party';
      scope: ['security', 'availability', 'processing-integrity'];
    };
    
    penetrationTesting: {
      frequency: 'quarterly';
      scope: ['web-application', 'infrastructure', 'social-engineering'];
      remediation: 'within-30-days';
    };
    
    vulnerabilityScanning: {
      frequency: 'weekly';
      tools: ['azure-security-center', 'third-party-scanner'];
      remediation: {
        critical: 'within-24-hours';
        high: 'within-7-days';
        medium: 'within-30-days';
      };
    };
  };
}
```

This comprehensive security architecture provides the foundation for a secure, compliant, and monitored system that protects sensitive municipal data while enabling efficient search and retrieval capabilities.