# UDO RAG System Technical Specifications

## System Architecture Overview

This document provides detailed technical specifications for implementing an Azure-based RAG system for Unified Development Ordinance (UDO) and Design Manual document search.

## 1. Azure Services Architecture

### 1.1 Core Azure Services

```mermaid
graph TB
    A[Azure Blob Storage] --> B[Azure Document Intelligence]
    B --> C[Azure Cognitive Search]
    C --> D[Azure OpenAI Service]
    D --> E[Azure App Service]
    E --> F[Azure SQL Database]
    G[Azure Functions] --> B
    G --> C
    H[Azure API Management] --> E
```

**Primary Services:**
- **Azure Document Intelligence**: PDF processing and structure extraction
- **Azure Cognitive Search**: Vector and hybrid search capabilities
- **Azure OpenAI Service**: GPT-4 for response generation and embeddings
- **Azure Blob Storage**: Document storage and versioning
- **Azure SQL Database**: Metadata storage and user management
- **Azure Functions**: Document processing pipeline
- **Azure App Service**: Web application hosting
- **Azure API Management**: API gateway and rate limiting

### 1.2 Data Flow Architecture

```
Document Upload → Blob Storage → Document Intelligence → 
Content Extraction → Chunking Service → Embedding Generation → 
Vector Storage → Search Index → Query Processing → 
Response Generation → User Interface
```

## 2. Document Processing Pipeline

### 2.1 PDF Processing Service

```python
# Document Intelligence Configuration
document_analysis_client = DocumentAnalysisClient(
    endpoint=endpoint, 
    credential=AzureKeyCredential(key)
)

# Processing Configuration
analyze_request = {
    "model_id": "prebuilt-layout",
    "features": [
        "OCR_HIGH_RESOLUTION",
        "STYLE_FONT",
        "LANGUAGES"
    ],
    "pages": "1-",
    "output_content_format": "markdown"
}
```

**Processing Stages:**
1. **Structure Detection**: Identify articles, sections, tables, and cross-references
2. **Content Extraction**: Convert to structured markdown with preserved hierarchy
3. **Metadata Extraction**: Extract document properties, dates, and classifications
4. **Quality Validation**: Verify content integrity and completeness

### 2.2 Content Chunking Strategy

```python
class UDOChunker:
    def __init__(self):
        self.max_tokens = 800
        self.overlap_tokens = 100
        self.section_boundaries = True
        
    def chunk_document(self, content, metadata):
        chunks = []
        
        # Primary chunking by section
        sections = self.extract_sections(content)
        
        for section in sections:
            if self.count_tokens(section.content) <= self.max_tokens:
                # Section fits in single chunk
                chunks.append(self.create_chunk(section, metadata))
            else:
                # Split large sections with overlap preservation
                sub_chunks = self.split_with_context(section, metadata)
                chunks.extend(sub_chunks)
                
        return chunks
```

**Chunking Rules:**
- Maintain complete regulatory sections when possible
- Preserve table and list structures
- Include section headers for context
- Maintain cross-reference links
- Maximum chunk size: 800 tokens
- Overlap: 100 tokens for continuity

### 2.3 Metadata Schema Implementation

```json
{
  "chunk_id": "uuid",
  "document_metadata": {
    "municipality": "Charlotte, NC",
    "document_type": "UDO",
    "document_version": "2023.06.01",
    "effective_date": "2023-06-01T00:00:00Z",
    "last_amended": "2023-12-15T00:00:00Z",
    "jurisdiction_type": "city",
    "population_class": "major_city"
  },
  "content_metadata": {
    "article_number": "4",
    "article_title": "Neighborhood 1 Zoning Districts",
    "section_number": "4.2",
    "section_title": "N1-B District Regulations",
    "subsection": "4.2.3",
    "content_type": "dimensional_standards",
    "regulatory_authority": "planning_staff",
    "enforcement_type": "administrative"
  },
  "semantic_metadata": {
    "primary_topics": ["zoning", "residential", "setbacks"],
    "zoning_districts": ["N1-B"],
    "use_categories": ["single_family", "duplex"],
    "target_audience": ["staff", "developer", "architect"],
    "complexity_level": "professional",
    "related_sections": ["4.1", "4.3", "16.2"]
  },
  "search_metadata": {
    "keywords": ["setback", "height", "lot coverage", "N1-B"],
    "searchable_text": "full_text_content",
    "vector_embedding": "embedding_array",
    "last_indexed": "2024-01-15T10:30:00Z"
  }
}
```

## 3. Search Implementation

### 3.1 Azure Cognitive Search Configuration

```json
{
  "name": "udo-search-index",
  "fields": [
    {
      "name": "chunk_id",
      "type": "Edm.String",
      "key": true,
      "searchable": false
    },
    {
      "name": "content",
      "type": "Edm.String", 
      "searchable": true,
      "analyzer": "en.microsoft"
    },
    {
      "name": "content_vector",
      "type": "Collection(Edm.Single)",
      "searchable": true,
      "vectorSearchDimensions": 1536,
      "vectorSearchProfileName": "vector-profile"
    },
    {
      "name": "municipality",
      "type": "Edm.String",
      "filterable": true,
      "facetable": true
    },
    {
      "name": "zoning_districts",
      "type": "Collection(Edm.String)",
      "filterable": true,
      "facetable": true
    }
  ]
}
```

### 3.2 Hybrid Search Implementation

```python
class UDOSearchService:
    def __init__(self, search_client, openai_client):
        self.search_client = search_client
        self.openai_client = openai_client
        
    async def hybrid_search(self, query, user_context):
        # Generate query embedding
        query_vector = await self.generate_embedding(query)
        
        # Build search parameters
        search_params = {
            "search_text": query,
            "vectors": [
                {
                    "value": query_vector,
                    "fields": "content_vector",
                    "k": 50
                }
            ],
            "filter": self.build_filter(user_context),
            "select": [
                "chunk_id", "content", "document_metadata", 
                "content_metadata", "semantic_metadata"
            ],
            "top": 10,
            "query_type": "semantic",
            "semantic_configuration": "udo-semantic-config"
        }
        
        # Execute hybrid search
        results = await self.search_client.search(**search_params)
        
        # Re-rank results based on user context
        ranked_results = self.context_rerank(results, user_context)
        
        return ranked_results
```

### 3.3 Query Processing and Enhancement

```python
class QueryProcessor:
    def __init__(self):
        self.query_patterns = {
            'property_lookup': r'\b\d+\s+[A-Za-z\s]+(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|circle|cir|way|place|pl)\b',
            'zoning_district': r'\b[A-Z]\d*-[A-Z]\b',
            'use_type': r'\b(?:residential|commercial|industrial|mixed.use)\b',
            'dimensional': r'\b(?:setback|height|coverage|parking)\b'
        }
    
    def enhance_query(self, raw_query, user_role):
        enhanced = {
            'original_query': raw_query,
            'detected_patterns': {},
            'suggested_filters': {},
            'complexity_level': self.determine_complexity(user_role)
        }
        
        # Pattern detection
        for pattern_name, regex in self.query_patterns.items():
            matches = re.findall(regex, raw_query, re.IGNORECASE)
            if matches:
                enhanced['detected_patterns'][pattern_name] = matches
                
        # Generate contextual filters
        if user_role == 'citizen':
            enhanced['suggested_filters']['target_audience'] = ['citizen', 'general']
        elif user_role == 'professional':
            enhanced['suggested_filters']['target_audience'] = ['staff', 'professional']
            
        return enhanced
```

## 4. Response Generation System

### 4.1 Context-Aware Response Generation

```python
class ResponseGenerator:
    def __init__(self, openai_client):
        self.openai_client = openai_client
        self.response_templates = {
            'citizen': self.citizen_template,
            'professional': self.professional_template,
            'developer': self.developer_template
        }
    
    async def generate_response(self, query, search_results, user_context):
        # Select appropriate template
        template = self.response_templates.get(
            user_context.get('role', 'citizen')
        )
        
        # Prepare context
        context = self.prepare_context(search_results, user_context)
        
        # Generate response
        response = await self.openai_client.chat.completions.create(
            model="gpt-4-turbo",
            messages=[
                {"role": "system", "content": template},
                {"role": "user", "content": f"Query: {query}\n\nContext: {context}"}
            ],
            temperature=0.1,
            max_tokens=1000
        )
        
        # Post-process response
        return self.post_process_response(response, search_results)
```

### 4.2 Response Templates

```python
def citizen_template(self):
    return """
    You are a helpful assistant for municipal planning questions. 
    
    Guidelines:
    - Use simple, non-technical language
    - Explain regulatory concepts in everyday terms
    - Provide clear next steps and contact information
    - Include relevant warnings about permit requirements
    - Focus on practical implications for property owners
    
    Format:
    1. Direct answer to the question
    2. Simple explanation of relevant regulations
    3. What the citizen should do next
    4. Who to contact for more help
    """

def professional_template(self):
    return """
    You are a technical assistant for planning professionals.
    
    Guidelines:
    - Use precise regulatory language
    - Include specific section references
    - Highlight potential conflicts or exceptions
    - Reference related requirements and cross-dependencies
    - Provide complete regulatory context
    
    Format:
    1. Regulatory answer with section citations
    2. Related requirements and considerations
    3. Potential exceptions or special cases
    4. Cross-references to related sections
    """
```

## 5. Data Models and Database Schema

### 5.1 Document Management Schema

```sql
-- Documents table
CREATE TABLE documents (
    document_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    municipality_id INT NOT NULL,
    document_type VARCHAR(50) NOT NULL, -- 'UDO', 'Design_Manual', 'Zoning_Code'
    document_name NVARCHAR(200) NOT NULL,
    version VARCHAR(20) NOT NULL,
    effective_date DATETIME2 NOT NULL,
    last_amended DATETIME2,
    file_path NVARCHAR(500) NOT NULL,
    file_size BIGINT NOT NULL,
    processing_status VARCHAR(20) DEFAULT 'pending',
    created_date DATETIME2 DEFAULT GETUTCDATE(),
    INDEX IX_documents_municipality_type (municipality_id, document_type)
);

-- Chunks table
CREATE TABLE document_chunks (
    chunk_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    document_id UNIQUEIDENTIFIER NOT NULL,
    article_number VARCHAR(10),
    section_number VARCHAR(20),
    section_title NVARCHAR(300),
    content NVARCHAR(MAX) NOT NULL,
    content_type VARCHAR(50), -- 'regulation', 'procedure', 'definition'
    chunk_order INT NOT NULL,
    token_count INT NOT NULL,
    created_date DATETIME2 DEFAULT GETUTCDATE(),
    FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

-- Metadata table
CREATE TABLE chunk_metadata (
    chunk_id UNIQUEIDENTIFIER NOT NULL,
    metadata_key VARCHAR(100) NOT NULL,
    metadata_value NVARCHAR(500) NOT NULL,
    PRIMARY KEY (chunk_id, metadata_key),
    FOREIGN KEY (chunk_id) REFERENCES document_chunks(chunk_id)
);
```

### 5.2 User and Session Management

```sql
-- Users table
CREATE TABLE users (
    user_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    email NVARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(20) NOT NULL, -- 'citizen', 'professional', 'developer', 'staff'
    municipality_id INT,
    preferences NVARCHAR(MAX), -- JSON preferences
    created_date DATETIME2 DEFAULT GETUTCDATE(),
    last_login DATETIME2
);

-- Search sessions table  
CREATE TABLE search_sessions (
    session_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    user_id UNIQUEIDENTIFIER,
    municipality_id INT NOT NULL,
    session_start DATETIME2 DEFAULT GETUTCDATE(),
    session_end DATETIME2,
    query_count INT DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- Query logs table
CREATE TABLE query_logs (
    log_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    session_id UNIQUEIDENTIFIER NOT NULL,
    query_text NVARCHAR(1000) NOT NULL,
    query_type VARCHAR(20), -- 'natural', 'structured', 'property_lookup'
    results_count INT NOT NULL,
    response_time_ms INT NOT NULL,
    user_rating TINYINT, -- 1-5 scale
    timestamp DATETIME2 DEFAULT GETUTCDATE(),
    FOREIGN KEY (session_id) REFERENCES search_sessions(session_id)
);
```

## 6. API Specifications

### 6.1 Search API

```yaml
openapi: 3.0.0
info:
  title: UDO Search API
  version: 1.0.0
  
paths:
  /api/v1/search:
    post:
      summary: Perform hybrid search
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                query:
                  type: string
                  description: Natural language or structured query
                  example: "What are the setback requirements for N1-B districts?"
                municipality:
                  type: string
                  description: Municipality identifier
                  example: "charlotte-nc"
                user_context:
                  type: object
                  properties:
                    role:
                      type: string
                      enum: [citizen, professional, developer, staff]
                    property_address:
                      type: string
                      example: "123 Main Street"
                filters:
                  type: object
                  properties:
                    document_types:
                      type: array
                      items:
                        type: string
                        enum: [UDO, Design_Manual, Zoning_Code]
                    zoning_districts:
                      type: array
                      items:
                        type: string
                    content_types:
                      type: array  
                      items:
                        type: string
                        enum: [regulation, procedure, definition, standard]
      responses:
        '200':
          description: Search results
          content:
            application/json:
              schema:
                type: object
                properties:
                  query_id:
                    type: string
                  results:
                    type: array
                    items:
                      $ref: '#/components/schemas/SearchResult'
                  response:
                    type: object
                    properties:
                      answer:
                        type: string
                      confidence:
                        type: number
                      sources:
                        type: array
                        items:
                          type: string
                      next_steps:
                        type: array
                        items:
                          type: string

components:
  schemas:
    SearchResult:
      type: object
      properties:
        chunk_id:
          type: string
        relevance_score:
          type: number
        content:
          type: string
        section_title:
          type: string
        document_metadata:
          type: object
        highlights:
          type: array
          items:
            type: string
```

### 6.2 Document Management API

```yaml
paths:
  /api/v1/documents:
    post:
      summary: Upload and process new document
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              properties:
                file:
                  type: string
                  format: binary
                municipality:
                  type: string
                document_type:
                  type: string
                  enum: [UDO, Design_Manual, Zoning_Code]
                version:
                  type: string
                effective_date:
                  type: string
                  format: date
      responses:
        '202':
          description: Document uploaded and processing started
          content:
            application/json:
              schema:
                type: object
                properties:
                  document_id:
                    type: string
                  status:
                    type: string
                    enum: [processing, completed, failed]
                  processing_progress:
                    type: number
```

## 7. Performance and Monitoring

### 7.1 Performance Metrics

**Target Performance:**
- Search response time: < 2 seconds (95th percentile)
- Document processing time: < 5 minutes per 100 pages
- System availability: 99.9%
- Concurrent users: 1000+

**Monitoring Implementation:**
```python
import logging
from azure.monitor.opentelemetry import configure_azure_monitor
from opentelemetry import metrics
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

# Configure Application Insights
configure_azure_monitor(
    connection_string=os.getenv("APPLICATIONINSIGHTS_CONNECTION_STRING")
)

# Custom metrics
meter = metrics.get_meter(__name__)
search_duration = meter.create_histogram(
    "search_duration_seconds",
    description="Time spent processing search queries"
)
search_relevance = meter.create_histogram(
    "search_relevance_score",
    description="Average relevance score of search results"
)
```

### 7.2 Error Handling and Resilience

```python
from azure.core.exceptions import ServiceRequestError
from tenacity import retry, stop_after_attempt, wait_exponential

class UDOSearchError(Exception):
    pass

@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=4, max=10)
)
async def robust_search(query, context):
    try:
        return await search_service.search(query, context)
    except ServiceRequestError as e:
        logging.error(f"Azure service error: {e}")
        raise UDOSearchError("Search service temporarily unavailable")
    except Exception as e:
        logging.error(f"Unexpected error: {e}")
        raise UDOSearchError("Search request failed")
```

## 8. Security and Compliance

### 8.1 Authentication and Authorization

```python
from azure.identity import DefaultAzureCredential
from azure.keyvault.secrets import SecretClient

class SecurityManager:
    def __init__(self):
        self.credential = DefaultAzureCredential()
        self.key_vault_client = SecretClient(
            vault_url="https://udo-keyvault.vault.azure.net/",
            credential=self.credential
        )
    
    def get_user_permissions(self, user_id, municipality):
        # Role-based access control
        user = self.get_user(user_id)
        if user.role == 'staff' and user.municipality == municipality:
            return ['read', 'admin', 'edit']
        elif user.role == 'professional':
            return ['read', 'enhanced_search']
        else:
            return ['read']
```

### 8.2 Data Privacy and Retention

```python
# Data anonymization for analytics
def anonymize_query_logs():
    return {
        'query_text': hash_sensitive_info(query),
        'user_role': user.role,  # Keep role for analytics
        'municipality': municipality,  # Keep for performance analysis
        'timestamp': timestamp,
        'response_quality': rating
        # Remove: user_id, ip_address, personal_identifiers
    }

# Retention policy
RETENTION_POLICIES = {
    'query_logs': timedelta(days=90),
    'search_sessions': timedelta(days=30),
    'document_versions': timedelta(days=2555),  # 7 years
    'user_preferences': timedelta(days=365)
}
```

This technical specification provides the foundation for implementing a robust, scalable UDO search system using Azure services while addressing the specific needs of municipal planning document management and search.