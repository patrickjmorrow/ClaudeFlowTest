# Authentication and Security Architecture Design

## Security Design Principles

### 1. Zero Trust Architecture
- Verify every request, regardless of source
- Least privilege access controls
- Continuous monitoring and validation

### 2. Defense in Depth
- Multiple layers of security controls
- Network, application, and data layer protection
- Redundant security measures

### 3. Privacy by Design
- GDPR compliance built into architecture
- Data minimization and purpose limitation
- User consent and data portability

## Authentication Flow Architecture

```mermaid
sequenceDiagram
    participant User
    participant Frontend as React App
    participant B2C as Azure AD B2C
    participant APIM as API Management
    participant Backend as App Service
    participant KV as Key Vault
    participant Resources as Azure Resources
    
    User->>Frontend: Login Request
    Frontend->>B2C: Redirect to Login
    B2C->>User: Authentication Challenge
    User->>B2C: Credentials + MFA
    B2C->>Frontend: JWT Token + Claims
    Frontend->>APIM: API Request + JWT
    APIM->>B2C: Validate Token
    B2C-->>APIM: Token Valid + Claims
    APIM->>Backend: Request + User Context
    Backend->>KV: Get Service Credentials
    KV-->>Backend: Credentials
    Backend->>Resources: Access with Managed Identity
    Resources-->>Backend: Data
    Backend-->>APIM: Response
    APIM-->>Frontend: Secure Response
    Frontend-->>User: Display Data
```

## Azure AD B2C Configuration

### User Flows
```json
{
  "userFlows": {
    "signUpSignIn": {
      "name": "B2C_1_municipal_signup_signin",
      "type": "signUpOrSignIn",
      "identityProviders": ["Email", "Microsoft", "Google"],
      "userAttributes": [
        "givenName",
        "surname",
        "emailAddress",
        "municipality",
        "department",
        "jobTitle"
      ],
      "applicationClaims": [
        "email",
        "given_name",
        "family_name",
        "municipality_id",
        "department",
        "roles"
      ],
      "multiFactor": {
        "enabled": true,
        "methods": ["SMS", "Email", "Authenticator"]
      }
    },
    "profileEdit": {
      "name": "B2C_1_profile_edit",
      "type": "profileEditing",
      "userAttributes": [
        "givenName",
        "surname",
        "department",
        "jobTitle"
      ]
    },
    "passwordReset": {
      "name": "B2C_1_password_reset",
      "type": "passwordReset",
      "emailTemplate": "custom_password_reset"
    }
  }
}
```

### Custom Policies for Advanced Scenarios
```xml
<!-- Custom Policy for Municipality Validation -->
<TechnicalProfile Id="Municipality-Validation">
  <DisplayName>Municipality Validation</DisplayName>
  <Protocol Name="Proprietary" Handler="Web.TPEngine.Providers.ClaimsTransformationProtocolProvider" />
  <OutputClaims>
    <OutputClaim ClaimTypeReferenceId="municipality_validated" />
  </OutputClaims>
  <ClaimsTransformations>
    <ClaimsTransformation Id="ValidateMunicipality" TransformationMethod="StringReplace">
      <InputClaims>
        <InputClaim ClaimTypeReferenceId="municipality" TransformationClaimType="inputClaim" />
      </InputClaims>
      <OutputClaims>
        <OutputClaim ClaimTypeReferenceId="municipality_validated" TransformationClaimType="outputClaim" />
      </OutputClaims>
    </ClaimsTransformation>
  </ClaimsTransformations>
</TechnicalProfile>
```

## Role-Based Access Control (RBAC)

### Role Definitions
```json
{
  "roles": {
    "MunicipalEmployee": {
      "permissions": [
        "documents:read",
        "search:execute",
        "profile:update"
      ],
      "scope": "municipality:{municipality_id}"
    },
    "DepartmentAdmin": {
      "permissions": [
        "documents:read",
        "documents:upload",
        "search:execute",
        "users:read",
        "profile:update"
      ],
      "scope": "municipality:{municipality_id}"
    },
    "MunicipalityAdmin": {
      "permissions": [
        "documents:*",
        "search:*",
        "users:*",
        "municipality:configure",
        "reports:read"
      ],
      "scope": "municipality:{municipality_id}"
    },
    "SystemAdmin": {
      "permissions": ["*"],
      "scope": "global"
    }
  }
}
```

### Permission Matrix
| Role | Document Read | Document Upload | User Management | System Config | Analytics |
|------|---------------|-----------------|----------------|---------------|-----------|
| Municipal Employee | ✅ (Own Municipality) | ❌ | ❌ | ❌ | ❌ |
| Department Admin | ✅ (Own Municipality) | ✅ (Own Department) | ✅ (Own Department) | ❌ | ✅ (Department) |
| Municipality Admin | ✅ (Own Municipality) | ✅ (All Departments) | ✅ (All Users) | ✅ (Municipality) | ✅ (Municipality) |
| System Admin | ✅ (All) | ✅ (All) | ✅ (All) | ✅ (All) | ✅ (All) |

## API Security Design

### API Management Policies
```xml
<!-- JWT Validation Policy -->
<policies>
    <inbound>
        <validate-jwt header-name="Authorization" failed-validation-httpcode="401">
            <openid-config url="https://municipalsearch.b2clogin.com/municipalsearch.onmicrosoft.com/v2.0/.well-known/openid_configuration?p=B2C_1_municipal_signup_signin" />
            <audiences>
                <audience>api://municipal-search</audience>
            </audiences>
            <required-claims>
                <claim name="municipality_id" match="any">
                    <value>@(context.Request.Headers.GetValueOrDefault("X-Municipality-ID",""))</value>
                </claim>
            </required-claims>
        </validate-jwt>
        
        <!-- Rate Limiting -->
        <rate-limit-by-key calls="1000" renewal-period="3600" counter-key="@(context.Request.IpAddress)" />
        
        <!-- Municipality Isolation -->
        <set-header name="X-Municipality-ID" exists-action="override">
            <value>@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("municipality_id", ""))</value>
        </set-header>
    </inbound>
    
    <backend>
        <forward-request />
    </backend>
    
    <outbound>
        <!-- Remove sensitive headers -->
        <set-header name="X-Internal-Token" exists-action="delete" />
        <set-header name="X-Database-Connection" exists-action="delete" />
    </outbound>
    
    <on-error>
        <set-status code="500" reason="Internal Server Error" />
        <set-body>{"error": "An error occurred processing your request"}</set-body>
    </on-error>
</policies>
```

## Data Security and Encryption

### Encryption at Rest
```json
{
  "encryptionAtRest": {
    "azureBlobStorage": {
      "encryptionType": "Microsoft-managed keys",
      "customerManagedKeys": {
        "enabled": true,
        "keyVaultUri": "https://municipal-kv.vault.azure.net/",
        "keyName": "blob-encryption-key"
      }
    },
    "azureCosmosDB": {
      "encryptionType": "Service-managed keys",
      "transparentDataEncryption": true
    },
    "azureCognitiveSearch": {
      "encryptionType": "Microsoft-managed keys",
      "doubleEncryption": true
    }
  }
}
```

### Encryption in Transit
- TLS 1.3 for all external communications
- Private endpoints for internal Azure service communication
- Certificate pinning for mobile applications
- HSTS headers for web applications

## Network Security Architecture

### Network Segmentation
```mermaid
graph TB
    subgraph "Public Internet"
        Users[Users]
        Admins[Administrators]
    end
    
    subgraph "DMZ - Web Application Firewall"
        WAF[Azure WAF]
        FD[Front Door]
        CDN[CDN Endpoints]
    end
    
    subgraph "Application Subnet"
        APIM[API Management]
        AS[App Service]
        AF[Azure Functions]
    end
    
    subgraph "Data Subnet - Private Endpoints"
        CS[Cognitive Search]
        CDB[CosmosDB]
        BS[Blob Storage]
        KV[Key Vault]
        OAI[OpenAI Service]
    end
    
    Users --> WAF
    Admins --> WAF
    WAF --> FD
    FD --> CDN
    FD --> APIM
    APIM --> AS
    AS --> AF
    AS -.-> CS
    AS -.-> CDB
    AS -.-> BS
    AF -.-> BS
    AF -.-> CS
    AS -.-> KV
    AS -.-> OAI
```

### Network Security Groups (NSGs)
```json
{
  "networkSecurityGroups": {
    "web-tier-nsg": {
      "rules": [
        {
          "name": "AllowHTTPS",
          "direction": "Inbound",
          "access": "Allow",
          "protocol": "TCP",
          "sourcePortRange": "*",
          "destinationPortRange": "443",
          "sourceAddressPrefix": "Internet",
          "destinationAddressPrefix": "*"
        },
        {
          "name": "DenyAll",
          "direction": "Inbound",
          "access": "Deny",
          "protocol": "*",
          "sourcePortRange": "*",
          "destinationPortRange": "*",
          "sourceAddressPrefix": "*",
          "destinationAddressPrefix": "*"
        }
      ]
    },
    "app-tier-nsg": {
      "rules": [
        {
          "name": "AllowWebTier",
          "direction": "Inbound",
          "access": "Allow",
          "protocol": "TCP",
          "sourcePortRange": "*",
          "destinationPortRange": "443",
          "sourceAddressPrefix": "WebTierSubnet",
          "destinationAddressPrefix": "*"
        }
      ]
    }
  }
}
```

## Compliance and Privacy

### GDPR Compliance Features
1. **Data Minimization**: Only collect necessary user data
2. **Consent Management**: Clear opt-in/opt-out mechanisms
3. **Right to Access**: API endpoints for data export
4. **Right to Rectification**: Profile management interfaces
5. **Right to Erasure**: Secure data deletion procedures
6. **Data Portability**: Standardized export formats
7. **Privacy by Design**: Built-in privacy controls

### Audit and Monitoring
```json
{
  "auditConfiguration": {
    "azureActivityLog": {
      "retentionDays": 365,
      "categories": ["Administrative", "Security", "Policy"]
    },
    "applicationInsights": {
      "customEvents": [
        "UserLogin",
        "DocumentAccess",
        "SearchQuery",
        "AdminAction",
        "DataExport"
      ]
    },
    "securityCenter": {
      "standardTier": true,
      "alertNotifications": "security-team@municipality.gov"
    }
  }
}
```

## Disaster Recovery and Business Continuity

### Backup Strategy
- **Azure CosmosDB**: Automatic backups with 30-day retention
- **Blob Storage**: Geo-redundant storage (GRS) with versioning
- **Key Vault**: Soft delete enabled with 90-day retention
- **Application Configuration**: Infrastructure as Code (ARM/Bicep templates)

### Recovery Procedures
1. **RTO (Recovery Time Objective)**: 4 hours
2. **RPO (Recovery Point Objective)**: 1 hour
3. **Multi-region deployment** with automated failover
4. **Database replication** across availability zones
5. **Application state synchronization** using Azure Service Bus

This security architecture ensures enterprise-grade protection while maintaining usability and compliance with privacy regulations.