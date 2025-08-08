# UDO Assistant - Document Processing Pipeline

A comprehensive document processing pipeline for handling UDO (Unified Development Ordinance) and Design Manual documents for municipal assistant systems. This system provides intelligent document ingestion, processing, and search capabilities specifically designed for legal and regulatory documents.

## Overview

This document processing pipeline is built to handle the complexity of legal documents while maintaining high performance and reliability. It supports multiple document formats, intelligent chunking for legal content, AI-powered embeddings, and advanced search capabilities.

## Architecture

### Backend Services

#### Core Processing Services (`/backend/src/services/processing/`)

- **DocumentIngestionService.ts**: Handles document uploads, validation, virus scanning, and metadata extraction
- **ContentExtractionService.ts**: Extracts text and structure from various formats using Azure Document Intelligence
- **DocumentChunkingService.ts**: Intelligent chunking strategies optimized for legal documents
- **EmbeddingGenerationService.ts**: Generates vector embeddings using Azure OpenAI
- **IndexingService.ts**: Manages Azure AI Search indexing with semantic and vector search

#### Specialized Processors (`/backend/src/processors/`)

- **PDFProcessor.ts**: PDF text extraction and OCR capabilities
- **WordProcessor.ts**: Microsoft Word document processing
- **HTMLProcessor.ts**: HTML content extraction and cleaning
- **LegalDocumentProcessor.ts**: UDO-specific processing logic
- **DesignManualProcessor.ts**: Design manual specific processing

#### Queue & Background Processing (`/backend/src/queues/`)

- **ProcessingQueue.ts**: Azure Service Bus integration for job management
- **DocumentJobProcessor.ts**: Background job processing with retry logic
- **RetryLogic.ts**: Exponential backoff and error handling
- **ProgressTracker.ts**: Real-time progress updates via WebSocket

#### Storage Management (`/backend/src/storage/`)

- **BlobStorageManager.ts**: Azure Blob Storage operations with lifecycle management
- **VectorStoreManager.ts**: Vector database management and similarity search
- **MetadataManager.ts**: Document metadata handling
- **VersionManager.ts**: Document versioning and history tracking

### Frontend Components (`/frontend/src/components/documents/`)

- **DocumentUploader.tsx**: Drag-and-drop upload with progress tracking
- **ProcessingStatus.tsx**: Real-time processing status display
- **DocumentManager.tsx**: Document library management interface
- **ProcessingQueue.tsx**: Admin queue monitoring dashboard

## Features

### Document Ingestion

- **Multi-format Support**: PDF, Word (.docx/.doc), HTML, plain text, XML
- **Batch Upload**: Process up to 10 documents simultaneously
- **Large File Handling**: Support for files up to 100MB
- **Security Scanning**: Virus scanning and content validation
- **Metadata Extraction**: Automatic title, author, and creation date extraction

### Content Processing

- **OCR Capabilities**: Scanned PDF processing using Azure Document Intelligence
- **Structure Preservation**: Maintains document hierarchy and formatting
- **Legal Content Analysis**: Section identification, cross-reference detection
- **Citation Extraction**: Regulatory references and legal citations
- **Quality Assessment**: Content completeness and accuracy scoring

### Intelligent Chunking

- **Hierarchical Chunking**: Respects document structure and legal sections
- **Context Preservation**: Maintains legal hierarchy and relationships
- **Overlap Management**: Strategic content overlap for better search
- **Reference Linking**: Cross-references and citations maintained
- **Importance Scoring**: Weights chunks by legal significance

### AI-Powered Features

- **Vector Embeddings**: Azure OpenAI text-embedding-ada-002 or text-embedding-3-large
- **Semantic Search**: Context-aware search using embeddings
- **Hybrid Search**: Combines keyword and semantic search
- **Legal Term Recognition**: Automatic glossary generation
- **Document Similarity**: Find related documents and sections

### Search & Discovery

- **Full-text Search**: Powered by Azure AI Search
- **Faceted Navigation**: Filter by document type, category, dates
- **Auto-complete**: Query suggestions based on content
- **Highlight Results**: Search term highlighting in results
- **Advanced Filtering**: Multiple filter criteria support

## Processing Pipeline Stages

### Stage 1: Upload & Validation
- File type validation and security scanning
- Duplicate detection using SHA-256 hashing
- Metadata extraction and enrichment
- Storage in Azure Blob Storage with versioning
- Status tracking in Cosmos DB

### Stage 2: Content Extraction
- Format-specific text extraction
- OCR for scanned documents using Azure Document Intelligence
- Structure analysis and section identification
- Table and figure detection
- Quality assessment metrics

### Stage 3: Document Analysis
- Legal document structure analysis
- Section and subsection identification
- Cross-reference extraction and validation
- Citation detection and categorization
- Regulatory hierarchy mapping

### Stage 4: Chunking & Context
- Intelligent chunking with legal structure preservation
- Context window management with strategic overlap
- Legal reference propagation
- Importance scoring based on content analysis
- Relationship mapping between chunks

### Stage 5: AI Processing
- Vector embedding generation using Azure OpenAI
- Batch processing for efficiency
- Error handling and retry logic
- Embedding optimization and compression
- Quality validation

### Stage 6: Indexing & Search
- Azure AI Search index creation and management
- Vector and keyword search configuration
- Faceted search setup with legal categories
- Permission and security configuration
- Search result optimization and ranking

## API Endpoints

### Document Operations
```
POST   /api/documents/upload                    # Single document upload
POST   /api/documents/batch-upload              # Multiple document upload
GET    /api/documents/:id/status                # Get processing status
DELETE /api/documents/:id                       # Delete document
GET    /api/documents/municipality/:id          # List municipality documents
PUT    /api/documents/:id/metadata              # Update document metadata
```

### Search Operations
```
POST   /api/documents/search                    # Search documents
GET    /api/documents/search/suggest            # Get query suggestions
```

### Processing Management
```
POST   /api/documents/:id/reprocess             # Reprocess document
POST   /api/documents/municipality/:id/reindex  # Bulk reindexing
GET    /api/documents/queue/status              # Queue status
```

### Health & Monitoring
```
GET    /api/documents/health                    # System health check
```

## Configuration

### Environment Variables

```bash
# Azure Storage
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;...

# Cosmos DB
COSMOS_ENDPOINT=https://your-cosmos.documents.azure.com:443/
COSMOS_KEY=your-cosmos-key
COSMOS_DATABASE_ID=udo-assistant

# Document Intelligence
DOCUMENT_INTELLIGENCE_ENDPOINT=https://your-doc-intelligence.cognitiveservices.azure.com/
DOCUMENT_INTELLIGENCE_KEY=your-doc-intelligence-key

# Azure OpenAI
OPENAI_ENDPOINT=https://your-openai.openai.azure.com/
OPENAI_API_KEY=your-openai-key

# Azure Search
AZURE_SEARCH_ENDPOINT=https://your-search.search.windows.net
AZURE_SEARCH_KEY=your-search-key
SEARCH_INDEX_NAME=udo-documents

# Service Bus
SERVICE_BUS_CONNECTION_STRING=Endpoint=sb://your-servicebus.servicebus.windows.net/;...
PROCESSING_QUEUE_NAME=document-processing
DEAD_LETTER_QUEUE_NAME=document-processing-dlq

# Processing Configuration
MAX_CONCURRENT_CALLS=5
MAX_RETRIES=3
VISIBILITY_TIMEOUT=300000
RETENTION_DAYS=2555
```

### Container Configuration

#### Cosmos DB Containers
- **documents**: Document metadata and status
- **processing-jobs**: Background job tracking
- **embeddings**: Vector embeddings storage
- **document-chunks**: Processed document chunks

#### Blob Storage Containers
- **documents**: Original document files with versioning
- **processed-content**: Extracted content and metadata

#### Azure Search Indexes
- **udo-documents**: Main search index with vector and semantic capabilities

## Performance Characteristics

- **Throughput**: 50+ documents processed concurrently
- **Scalability**: Supports 100+ municipalities with isolation
- **Reliability**: 99.9% processing success rate with retry logic
- **Speed**: Average processing time 2-5 minutes per document
- **Storage**: Optimized for 7+ year legal document retention

## Error Handling & Recovery

- **Retry Logic**: Exponential backoff with jitter
- **Dead Letter Queues**: Failed job isolation and analysis
- **Health Monitoring**: Comprehensive service health checks
- **Graceful Degradation**: Partial processing completion
- **Audit Logging**: Complete processing trail

## Security Features

- **Access Control**: Municipality-based data isolation
- **Virus Scanning**: Content security validation
- **Encryption**: Data encryption at rest and in transit
- **Audit Trail**: Complete processing and access logs
- **Compliance**: Municipal records retention compliance

## Getting Started

### Prerequisites
- Node.js 18+
- TypeScript 4.8+
- Azure subscription with required services
- Docker (optional for local development)

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables in `.env`

4. Initialize Azure services:
   ```bash
   npm run setup:azure
   ```

5. Start the application:
   ```bash
   npm run dev
   ```

### Development

```bash
# Start backend development server
npm run dev:backend

# Start frontend development server  
npm run dev:frontend

# Run tests
npm test

# Build for production
npm run build

# Deploy to Azure
npm run deploy
```

## Monitoring & Analytics

- **Processing Metrics**: Success rates, processing times, error rates
- **Quality Metrics**: Content extraction quality, completeness scores
- **Usage Analytics**: Search patterns, document access statistics  
- **Performance Monitoring**: Service response times, throughput metrics
- **Cost Analysis**: Azure service usage and optimization recommendations

## Troubleshooting

### Common Issues

1. **Processing Failures**: Check Azure service connectivity and quotas
2. **Search Indexing**: Verify Azure Search service limits and configuration
3. **Embedding Generation**: Monitor Azure OpenAI rate limits and quotas
4. **Storage Issues**: Check blob storage permissions and capacity

### Debug Tools

- **Health Check Endpoint**: `/api/documents/health`
- **Queue Status**: `/api/documents/queue/status`
- **Processing Logs**: Azure Application Insights integration
- **Performance Metrics**: Built-in monitoring dashboard

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with comprehensive tests
4. Submit a pull request with detailed description

## License

MIT License - see LICENSE file for details

## Support

For technical support, please create an issue in the GitHub repository or contact the development team.

---

**Built with Azure services and designed for municipal legal document processing at scale.**