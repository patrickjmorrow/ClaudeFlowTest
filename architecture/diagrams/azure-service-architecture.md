# Azure Services Architecture Diagram

## C4 Model - System Context

```mermaid
C4Context
    title Municipal Document Search System - System Context
    
    Person(user, "Municipal Employee", "Searches for UDO and design manual information")
    Person(admin, "System Administrator", "Manages municipalities and documents")
    
    System(municipalSearch, "Municipal Document Search System", "AI-powered search across municipal documents")
    
    System_Ext(openai, "OpenAI API", "GPT models for document analysis")
    System_Ext(municipalities, "Municipality Systems", "Document sources and integrations")
    
    Rel(user, municipalSearch, "Searches documents")
    Rel(admin, municipalSearch, "Manages system")
    Rel(municipalSearch, openai, "Uses AI models")
    Rel(municipalities, municipalSearch, "Provides documents")
```

## C4 Model - Container Diagram

```mermaid
C4Container
    title Municipal Document Search System - Container Diagram
    
    Person(user, "Municipal Employee")
    Person(admin, "System Administrator")
    
    Container(webapp, "Web Application", "React, TypeScript", "Provides search interface and admin portal")
    Container(api, "API Gateway", "Azure API Management", "Routes requests and enforces policies")
    Container(backend, "Backend API", "Azure App Service, .NET Core", "Handles search requests and business logic")
    Container(processor, "Document Processor", "Azure Functions", "Processes and indexes documents")
    
    ContainerDb(search, "Search Index", "Azure Cognitive Search", "Stores indexed documents with AI embeddings")
    ContainerDb(metadata, "Metadata Database", "Azure CosmosDB", "Stores municipality and user data")
    ContainerDb(storage, "Document Storage", "Azure Blob Storage", "Raw document files")
    
    System_Ext(openai, "Azure OpenAI Service", "GPT and embedding models")
    
    Rel(user, webapp, "Uses", "HTTPS")
    Rel(admin, webapp, "Manages", "HTTPS")
    Rel(webapp, api, "API calls", "HTTPS/REST")
    Rel(api, backend, "Routes requests", "HTTPS")
    Rel(backend, search, "Queries", "REST API")
    Rel(backend, metadata, "Reads/Writes", "SDK")
    Rel(processor, storage, "Reads documents", "SDK")
    Rel(processor, search, "Indexes documents", "REST API")
    Rel(processor, openai, "Generates embeddings", "REST API")
    Rel(backend, openai, "AI analysis", "REST API")
```

## Azure Services Integration Architecture

```mermaid
graph TB
    subgraph "Frontend"
        SWA[Azure Static Web Apps<br/>React Frontend]
        CDN[Azure CDN<br/>Global Distribution]
        FD[Azure Front Door<br/>Load Balancer]
    end
    
    subgraph "Security & Identity"
        B2C[Azure AD B2C<br/>Authentication]
        KV[Azure Key Vault<br/>Secrets Management]
        PE[Private Endpoints<br/>Network Security]
    end
    
    subgraph "API Layer"
        APIM[Azure API Management<br/>Gateway & Policies]
        AS[Azure App Service<br/>Backend API]
    end
    
    subgraph "Processing Layer"
        AF[Azure Functions<br/>Document Processing]
        LA[Logic Apps<br/>Workflow Orchestration]
    end
    
    subgraph "Data Layer"
        CS[Azure Cognitive Search<br/>AI-Powered Search]
        CDB[Azure CosmosDB<br/>Metadata & Users]
        BS[Azure Blob Storage<br/>Document Storage]
        OAI[Azure OpenAI<br/>GPT & Embeddings]
    end
    
    subgraph "Monitoring"
        AI[Application Insights<br/>APM]
        MON[Azure Monitor<br/>Infrastructure]
        LA2[Log Analytics<br/>Centralized Logs]
    end
    
    FD --> SWA
    SWA --> CDN
    SWA --> B2C
    SWA --> APIM
    APIM --> AS
    AS --> CS
    AS --> CDB
    AS --> OAI
    AF --> BS
    AF --> CS
    AF --> OAI
    LA --> AF
    KV --> AS
    KV --> AF
    PE --> CS
    PE --> CDB
    PE --> BS
    AI --> AS
    AI --> AF
    MON --> AI
    LA2 --> MON
```

## Data Flow Architecture

```mermaid
sequenceDiagram
    participant User
    participant Frontend as React App
    participant APIM as API Management
    participant Backend as App Service
    participant Search as Cognitive Search
    participant CosmosDB
    participant OpenAI as Azure OpenAI
    
    User->>Frontend: Search Query
    Frontend->>APIM: API Request + JWT
    APIM->>Backend: Validated Request
    Backend->>CosmosDB: Get Municipality Config
    Backend->>Search: Search Documents
    Search->>OpenAI: Semantic Analysis
    OpenAI-->>Search: Enhanced Results
    Search-->>Backend: Search Results
    Backend->>OpenAI: Generate Summary
    OpenAI-->>Backend: AI Summary
    Backend-->>APIM: Formatted Response
    APIM-->>Frontend: Search Results
    Frontend-->>User: Display Results
```

## Multi-Tenant Architecture Pattern

```mermaid
graph TB
    subgraph "Shared Infrastructure"
        APIM[API Management]
        AS[App Service]
        AF[Azure Functions]
    end
    
    subgraph "Municipality A"
        CSA[Search Index A]
        BSA[Blob Container A]
        CDBA[CosmosDB Partition A]
    end
    
    subgraph "Municipality B"
        CSB[Search Index B]
        BSB[Blob Container B]
        CDBB[CosmosDB Partition B]
    end
    
    subgraph "Municipality N"
        CSN[Search Index N]
        BSN[Blob Container N]
        CDBN[CosmosDB Partition N]
    end
    
    APIM --> AS
    AS --> CSA
    AS --> CSB
    AS --> CSN
    AF --> BSA
    AF --> BSB
    AF --> BSN
    AS --> CDBA
    AS --> CDBB
    AS --> CDBN
```

## Security Architecture

```mermaid
graph TB
    subgraph "External"
        User[Users]
        Admin[Administrators]
    end
    
    subgraph "Security Perimeter"
        WAF[Web Application Firewall]
        FD[Azure Front Door]
        B2C[Azure AD B2C]
    end
    
    subgraph "Application Layer"
        APIM[API Management<br/>OAuth Validation]
        AS[App Service<br/>Managed Identity]
    end
    
    subgraph "Data Layer - Private Network"
        CS[Cognitive Search<br/>Private Endpoint]
        CDB[CosmosDB<br/>Private Endpoint]
        BS[Blob Storage<br/>Private Endpoint]
        KV[Key Vault<br/>Private Endpoint]
    end
    
    User --> WAF
    Admin --> WAF
    WAF --> FD
    FD --> B2C
    B2C --> APIM
    APIM --> AS
    AS --> CS
    AS --> CDB
    AS --> BS
    AS --> KV
```

This architecture ensures complete data isolation between municipalities while maintaining shared infrastructure for cost efficiency and operational simplicity.