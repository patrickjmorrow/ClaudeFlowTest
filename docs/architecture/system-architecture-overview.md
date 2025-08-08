# UDO/Design Manual Search Assistant - System Architecture

## High-Level Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        PRESENTATION LAYER                       │
├─────────────────────────────────────────────────────────────────┤
│  React Web App (SPA)                                           │
│  ├── Municipality Selection                                     │
│  ├── Document Search Interface                                 │
│  ├── Chat Interface with RAG                                   │
│  └── Municipality Request System                               │
└─────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTPS/WebSocket
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                       APPLICATION GATEWAY                       │
├─────────────────────────────────────────────────────────────────┤
│  Azure Application Gateway + WAF                               │
│  ├── SSL Termination                                           │
│  ├── Load Balancing                                            │
│  ├── Rate Limiting                                             │
│  └── Security Policies                                         │
└─────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                      MICROSERVICES LAYER                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │   Auth Service  │  │  Search Service │  │  Chat Service   │  │
│  │                 │  │                 │  │                 │  │
│  │ - JWT Auth      │  │ - Vector Search │  │ - OpenAI Int.   │  │
│  │ - User Mgmt     │  │ - Full Text     │  │ - RAG Pipeline  │  │
│  │ - RBAC          │  │ - Faceted       │  │ - Context Mgmt  │  │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘  │
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │Municipality Svc │  │Document Proc.   │  │Notification Svc │  │
│  │                 │  │                 │  │                 │  │
│  │ - CRUD Ops      │  │ - OCR/Extract   │  │ - Email/SMS     │  │
│  │ - Config Mgmt   │  │ - Chunking      │  │ - Status Update │  │
│  │ - Request Queue │  │ - Vectorization │  │ - Admin Alerts  │  │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                        DATA LAYER                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │   CosmosDB      │  │ Azure AI Search │  │  Blob Storage   │  │
│  │                 │  │                 │  │                 │  │
│  │ - User Data     │  │ - Vector Index  │  │ - PDF Files     │  │
│  │ - Municipality  │  │ - Full Text     │  │ - Images        │  │
│  │ - Chat History  │  │ - Metadata      │  │ - Processed     │  │
│  │ - Audit Logs    │  │ - Facets        │  │   Content       │  │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                     EXTERNAL SERVICES                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │Azure OpenAI Svc │  │Document Intel.  │  │  Azure Monitor  │  │
│  │                 │  │                 │  │                 │  │
│  │ - GPT-4 Turbo   │  │ - Layout API    │  │ - App Insights  │  │
│  │ - Text Embed    │  │ - Read API      │  │ - Log Analytics │  │
│  │ - Fine-tuning   │  │ - Custom Models │  │ - Dashboards    │  │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## System Components Overview

### Frontend Layer
- **Technology**: React 18+ with TypeScript
- **State Management**: Redux Toolkit + RTK Query
- **UI Framework**: Material-UI v5 or Chakra UI
- **Routing**: React Router v6
- **Real-time**: Socket.io client for chat

### API Gateway
- **Azure Application Gateway** with Web Application Firewall (WAF)
- SSL termination and certificate management
- Load balancing across service instances
- Rate limiting and DDoS protection
- Request routing to microservices

### Microservices Architecture
- **Authentication Service**: JWT-based auth, user management, RBAC
- **Search Service**: Vector and full-text search orchestration
- **Chat Service**: OpenAI integration with RAG pipeline
- **Municipality Service**: Municipality CRUD, configuration management
- **Document Processing Service**: OCR, text extraction, vectorization
- **Notification Service**: Email, SMS, and in-app notifications

### Data Storage
- **Azure CosmosDB**: User data, municipalities, chat history, audit logs
- **Azure AI Search**: Vector embeddings, full-text indices, faceted search
- **Azure Blob Storage**: Original documents, processed content, media files

### External Services Integration
- **Azure OpenAI Service**: GPT models, embeddings, fine-tuning
- **Azure Document Intelligence**: OCR, layout analysis, form recognition
- **Azure Monitor**: Application insights, logging, metrics, alerting

## Key Architectural Patterns

### 1. Multi-Tenant Architecture
- Municipality-based data isolation
- Separate search indices per municipality
- Tenant-aware routing and authentication

### 2. CQRS (Command Query Responsibility Segregation)
- Separate read and write models
- Optimized query patterns for search
- Event sourcing for audit trails

### 3. Event-Driven Architecture
- Asynchronous document processing
- Event bus for service communication
- Pub/Sub patterns for real-time updates

### 4. Circuit Breaker Pattern
- Resilience for external API calls
- Fallback mechanisms for AI services
- Health checks and automatic recovery

## Technology Stack Summary

**Frontend**:
- React 18+ with TypeScript
- Redux Toolkit for state management
- Material-UI or Chakra UI components
- Socket.io for real-time communication

**Backend**:
- Node.js 20+ with Express.js
- TypeScript for type safety
- Azure Functions for serverless processing
- Socket.io for WebSocket connections

**Data Storage**:
- Azure CosmosDB (SQL API)
- Azure AI Search (cognitive search)
- Azure Blob Storage (hot/cool tiers)

**AI/ML Services**:
- Azure OpenAI Service (GPT-4, Ada embeddings)
- Azure Document Intelligence
- Custom fine-tuned models

**Infrastructure**:
- Azure App Service (containerized)
- Azure Container Registry
- Azure Application Gateway
- Azure Key Vault for secrets

**DevOps**:
- GitHub Actions for CI/CD
- Bicep templates for IaC
- Azure Monitor for observability
- SonarQube for code quality

## Non-Functional Requirements

### Performance
- Search response time: < 2 seconds
- Chat response time: < 5 seconds
- Document processing: < 30 seconds per document
- Support for 1000+ concurrent users

### Scalability
- Horizontal scaling for all services
- Auto-scaling based on CPU/memory metrics
- Support for 100+ municipalities
- Handle 10GB+ documents per municipality

### Security
- OAuth 2.0 / OIDC authentication
- RBAC with fine-grained permissions
- Data encryption at rest and in transit
- SOC 2 Type II compliance ready

### Availability
- 99.9% uptime SLA
- Multi-region deployment capability
- Automated failover and recovery
- Zero-downtime deployments