# Document Processing and RAG Pipeline Architecture

## Overview

The document processing pipeline is the core of our RAG (Retrieval-Augmented Generation) system, responsible for ingesting, processing, and indexing municipal documents to enable intelligent search capabilities. This pipeline handles various document formats and ensures optimal search performance through advanced AI techniques.

## Pipeline Architecture

```mermaid
graph TB
    subgraph "Document Ingestion"
        Upload[Document Upload]
        Validate[Format Validation]
        Store[Blob Storage]
    end
    
    subgraph "Processing Pipeline"
        Extract[Text Extraction]
        Clean[Data Cleaning]
        Chunk[Document Chunking]
        Embed[Generate Embeddings]
    end
    
    subgraph "Indexing"
        Index[Cognitive Search Index]
        Metadata[Metadata Enrichment]
        Verify[Quality Verification]
    end
    
    subgraph "AI Services"
        OCR[Azure Form Recognizer<br/>OCR Processing]
        OpenAI[Azure OpenAI<br/>Embeddings & Analysis]
        Translator[Azure Translator<br/>Multi-language Support]
    end
    
    Upload --> Validate
    Validate --> Store
    Store --> Extract
    Extract --> OCR
    Extract --> Clean
    Clean --> Chunk
    Chunk --> Embed
    Embed --> OpenAI
    Embed --> Index
    Index --> Metadata
    Metadata --> Verify
    Translator --> Clean
```

## Document Processing Workflow

```mermaid
sequenceDiagram
    participant Admin as Municipal Admin
    participant Portal as Admin Portal
    participant Storage as Blob Storage
    participant Processor as Azure Functions
    participant FormRec as Form Recognizer
    participant OpenAI as Azure OpenAI
    participant Search as Cognitive Search
    participant CosmosDB
    participant Monitor as App Insights
    
    Admin->>Portal: Upload Document
    Portal->>Storage: Store Original File
    Storage->>Processor: Blob Trigger Event
    Processor->>Monitor: Log Processing Start
    Processor->>FormRec: Extract Text/Tables
    FormRec-->>Processor: Structured Content
    Processor->>Processor: Clean & Validate Text
    Processor->>Processor: Create Chunks
    Processor->>OpenAI: Generate Embeddings
    OpenAI-->>Processor: Vector Embeddings
    Processor->>Search: Index Document
    Processor->>CosmosDB: Store Metadata
    Processor->>Monitor: Log Processing Complete
    Processor-->>Portal: Processing Status
    Portal-->>Admin: Success Notification
```

## Supported Document Formats

### Primary Formats
```json
{
  "supportedFormats": {
    "pdf": {
      "maxSize": "50MB",
      "ocr": true,
      "textExtraction": "Azure Form Recognizer",
      "tableExtraction": true,
      "imageExtraction": true
    },
    "docx": {
      "maxSize": "25MB",
      "textExtraction": "OpenXML SDK",
      "tableExtraction": true,
      "stylePreservation": true
    },
    "doc": {
      "maxSize": "25MB",
      "textExtraction": "Aspose.Words",
      "conversionRequired": true
    },
    "txt": {
      "maxSize": "10MB",
      "encoding": ["UTF-8", "ASCII", "UTF-16"]
    },
    "rtf": {
      "maxSize": "10MB",
      "textExtraction": "RTF Parser"
    },
    "html": {
      "maxSize": "5MB",
      "sanitization": true,
      "linkExtraction": true
    }
  }
}
```

### Document Classification
```csharp
public enum DocumentType
{
    UDO_ZoningOrdinance,
    UDO_DevelopmentStandards,
    UDO_SubdivisionRegulations,
    UDO_SignOrdinance,
    UDO_ParkingRequirements,
    DesignManual_StreetStandards,
    DesignManual_StormwaterManagement,
    DesignManual_Landscaping,
    DesignManual_Architecture,
    Policy_PlanningProcedures,
    Policy_DevelopmentReview,
    Ordinance_General,
    Map_ZoningMap,
    Map_FutureUseMap,
    Reference_CodeAmendment,
    Reference_CaseStudy
}
```

## Text Extraction and Processing

### Azure Functions Implementation
```csharp
[FunctionName("ProcessDocument")]
public async Task<IActionResult> ProcessDocument(
    [BlobTrigger("documents/{municipality}/{filename}", Connection = "BlobConnectionString")] Stream document,
    string municipality,
    string filename,
    ILogger log)
{
    try
    {
        log.LogInformation($"Processing document: {filename} for {municipality}");

        // 1. Determine document type and format
        var documentInfo = await AnalyzeDocumentFormat(document, filename);
        
        // 2. Extract text content
        var extractedContent = await ExtractTextContent(document, documentInfo);
        
        // 3. Clean and normalize text
        var cleanedText = await CleanAndNormalizeText(extractedContent);
        
        // 4. Create semantic chunks
        var chunks = await CreateSemanticChunks(cleanedText, documentInfo);
        
        // 5. Generate embeddings
        var embeddings = await GenerateEmbeddings(chunks);
        
        // 6. Index in Cognitive Search
        await IndexDocumentChunks(chunks, embeddings, municipality, documentInfo);
        
        // 7. Store metadata in CosmosDB
        await StoreDocumentMetadata(municipality, documentInfo, chunks.Count);
        
        log.LogInformation($"Successfully processed {filename}: {chunks.Count} chunks created");
        return new OkObjectResult($"Document processed successfully: {chunks.Count} chunks");
    }
    catch (Exception ex)
    {
        log.LogError(ex, $"Error processing document {filename}");
        return new BadRequestObjectResult($"Error processing document: {ex.Message}");
    }
}
```

### Text Cleaning and Normalization
```csharp
public class DocumentProcessor
{
    public async Task<string> CleanAndNormalizeText(string rawText)
    {
        // Remove extra whitespace and normalize line endings
        var normalized = Regex.Replace(rawText, @"\r\n|\r|\n", "\n");
        normalized = Regex.Replace(normalized, @"\s+", " ");
        
        // Remove page headers/footers patterns
        normalized = Regex.Replace(normalized, @"Page \d+ of \d+", "", RegexOptions.IgnoreCase);
        normalized = Regex.Replace(normalized, @"^\s*\d+\s*$", "", RegexOptions.Multiline);
        
        // Clean up common OCR artifacts
        normalized = normalized.Replace("~", "-");
        normalized = Regex.Replace(normalized, @"([a-z])([A-Z])", "$1 $2");
        
        // Standardize legal references
        normalized = Regex.Replace(normalized, @"§\s*(\d+)", "Section $1");
        normalized = Regex.Replace(normalized, @"Art\.\s*(\d+)", "Article $1");
        
        return normalized.Trim();
    }
}
```

## Document Chunking Strategy

### Semantic Chunking Algorithm
```csharp
public class SemanticChunker
{
    private const int MAX_CHUNK_SIZE = 1000; // tokens
    private const int OVERLAP_SIZE = 100; // tokens
    
    public async Task<List<DocumentChunk>> CreateSemanticChunks(string text, DocumentInfo docInfo)
    {
        var chunks = new List<DocumentChunk>();
        var sentences = SplitIntoSentences(text);
        var currentChunk = new StringBuilder();
        var currentTokenCount = 0;
        var chunkIndex = 0;
        
        foreach (var sentence in sentences)
        {
            var sentenceTokens = CountTokens(sentence);
            
            // Check if adding this sentence would exceed chunk size
            if (currentTokenCount + sentenceTokens > MAX_CHUNK_SIZE && currentChunk.Length > 0)
            {
                // Create chunk with overlap from previous chunk
                var chunkContent = currentChunk.ToString().Trim();
                var chunk = new DocumentChunk
                {
                    Id = $"{docInfo.Municipality}_{docInfo.DocumentId}_{chunkIndex}",
                    Content = chunkContent,
                    ChunkIndex = chunkIndex,
                    DocumentId = docInfo.DocumentId,
                    Municipality = docInfo.Municipality,
                    DocumentType = docInfo.Type,
                    TokenCount = currentTokenCount,
                    Metadata = ExtractChunkMetadata(chunkContent, docInfo)
                };
                
                chunks.Add(chunk);
                
                // Start new chunk with overlap
                currentChunk = CreateOverlappingChunk(chunks.LastOrDefault()?.Content, sentence);
                currentTokenCount = CountTokens(currentChunk.ToString());
                chunkIndex++;
            }
            else
            {
                currentChunk.AppendLine(sentence);
                currentTokenCount += sentenceTokens;
            }
        }
        
        // Add final chunk if any content remains
        if (currentChunk.Length > 0)
        {
            chunks.Add(new DocumentChunk
            {
                Id = $"{docInfo.Municipality}_{docInfo.DocumentId}_{chunkIndex}",
                Content = currentChunk.ToString().Trim(),
                ChunkIndex = chunkIndex,
                DocumentId = docInfo.DocumentId,
                Municipality = docInfo.Municipality,
                DocumentType = docInfo.Type,
                TokenCount = currentTokenCount,
                Metadata = ExtractChunkMetadata(currentChunk.ToString(), docInfo)
            });
        }
        
        return chunks;
    }
}
```

## Embedding Generation

### Azure OpenAI Integration
```csharp
public class EmbeddingService
{
    private readonly OpenAIClient _openAIClient;
    
    public async Task<List<float[]>> GenerateEmbeddings(List<DocumentChunk> chunks)
    {
        var embeddings = new List<float[]>();
        var batchSize = 16; // Optimize for Azure OpenAI rate limits
        
        for (int i = 0; i < chunks.Count; i += batchSize)
        {
            var batch = chunks.Skip(i).Take(batchSize).ToList();
            var batchTexts = batch.Select(c => c.Content).ToList();
            
            try
            {
                var response = await _openAIClient.GetEmbeddingsAsync(
                    new EmbeddingsOptions("text-embedding-ada-002", batchTexts)
                );
                
                foreach (var embedding in response.Value.Data)
                {
                    embeddings.Add(embedding.Embedding.ToArray());
                }
                
                // Add delay to respect rate limits
                await Task.Delay(100);
            }
            catch (RequestFailedException ex) when (ex.Status == 429)
            {
                // Handle rate limiting with exponential backoff
                await Task.Delay(TimeSpan.FromSeconds(Math.Pow(2, Math.Min(5, i / batchSize))));
                i -= batchSize; // Retry this batch
            }
        }
        
        return embeddings;
    }
}
```

## Cognitive Search Indexing

### Search Index Schema
```json
{
  "name": "municipal-documents-index",
  "fields": [
    {
      "name": "id",
      "type": "Edm.String",
      "key": true,
      "searchable": false,
      "filterable": true,
      "sortable": false
    },
    {
      "name": "content",
      "type": "Edm.String",
      "searchable": true,
      "filterable": false,
      "sortable": false,
      "analyzer": "en.microsoft"
    },
    {
      "name": "contentVector",
      "type": "Collection(Edm.Single)",
      "dimensions": 1536,
      "vectorSearchProfile": "vector-profile"
    },
    {
      "name": "municipality",
      "type": "Edm.String",
      "searchable": false,
      "filterable": true,
      "sortable": true
    },
    {
      "name": "documentType",
      "type": "Edm.String",
      "searchable": false,
      "filterable": true,
      "facetable": true
    },
    {
      "name": "documentTitle",
      "type": "Edm.String",
      "searchable": true,
      "filterable": false,
      "sortable": true
    },
    {
      "name": "chunkIndex",
      "type": "Edm.Int32",
      "searchable": false,
      "filterable": true,
      "sortable": true
    },
    {
      "name": "lastModified",
      "type": "Edm.DateTimeOffset",
      "searchable": false,
      "filterable": true,
      "sortable": true
    },
    {
      "name": "sectionHeading",
      "type": "Edm.String",
      "searchable": true,
      "filterable": true,
      "facetable": true
    },
    {
      "name": "keywords",
      "type": "Collection(Edm.String)",
      "searchable": true,
      "filterable": true,
      "facetable": true
    }
  ],
  "vectorSearch": {
    "profiles": [
      {
        "name": "vector-profile",
        "algorithm": "hnsw",
        "vectorizer": null
      }
    ],
    "algorithms": [
      {
        "name": "hnsw",
        "kind": "hnsw",
        "hnswParameters": {
          "metric": "cosine",
          "m": 4,
          "efConstruction": 400,
          "efSearch": 500
        }
      }
    ]
  },
  "semantic": {
    "configurations": [
      {
        "name": "semantic-config",
        "prioritizedFields": {
          "titleField": {
            "fieldName": "documentTitle"
          },
          "prioritizedContentFields": [
            {
              "fieldName": "content"
            }
          ],
          "prioritizedKeywordsFields": [
            {
              "fieldName": "keywords"
            }
          ]
        }
      }
    ]
  }
}
```

### Indexing Implementation
```csharp
public class SearchIndexService
{
    private readonly SearchIndexClient _indexClient;
    
    public async Task IndexDocumentChunks(
        List<DocumentChunk> chunks, 
        List<float[]> embeddings, 
        string municipality,
        DocumentInfo docInfo)
    {
        var searchDocuments = new List<SearchDocument>();
        
        for (int i = 0; i < chunks.Count; i++)
        {
            var chunk = chunks[i];
            var embedding = embeddings[i];
            
            var searchDoc = new SearchDocument
            {
                ["id"] = chunk.Id,
                ["content"] = chunk.Content,
                ["contentVector"] = embedding,
                ["municipality"] = municipality,
                ["documentType"] = docInfo.Type.ToString(),
                ["documentTitle"] = docInfo.Title,
                ["chunkIndex"] = chunk.ChunkIndex,
                ["lastModified"] = docInfo.LastModified,
                ["sectionHeading"] = chunk.Metadata.SectionHeading,
                ["keywords"] = ExtractKeywords(chunk.Content)
            };
            
            searchDocuments.Add(searchDoc);
        }
        
        // Upload in batches to handle large documents
        var batchSize = 1000;
        for (int i = 0; i < searchDocuments.Count; i += batchSize)
        {
            var batch = searchDocuments.Skip(i).Take(batchSize).ToList();
            var indexBatch = IndexDocumentsBatch.Upload(batch);
            
            await _indexClient.IndexDocumentsAsync(indexBatch);
        }
    }
}
```

## Quality Assurance and Monitoring

### Processing Metrics
```csharp
public class ProcessingMetrics
{
    public void TrackProcessingMetrics(DocumentInfo docInfo, List<DocumentChunk> chunks, TimeSpan processingTime)
    {
        var telemetryClient = new TelemetryClient();
        
        telemetryClient.TrackMetric("DocumentProcessing.Duration", processingTime.TotalSeconds);
        telemetryClient.TrackMetric("DocumentProcessing.ChunkCount", chunks.Count);
        telemetryClient.TrackMetric("DocumentProcessing.TokenCount", chunks.Sum(c => c.TokenCount));
        
        telemetryClient.TrackEvent("DocumentProcessed", new Dictionary<string, string>
        {
            ["Municipality"] = docInfo.Municipality,
            ["DocumentType"] = docInfo.Type.ToString(),
            ["FileName"] = docInfo.FileName,
            ["ProcessingStatus"] = "Success"
        });
    }
}
```

### Error Handling and Retry Logic
```csharp
public class ResilientDocumentProcessor
{
    public async Task<ProcessingResult> ProcessWithRetry(Stream document, string municipality, string filename)
    {
        var retryPolicy = Policy
            .Handle<Exception>()
            .WaitAndRetryAsync(
                retryCount: 3,
                sleepDurationProvider: retryAttempt => TimeSpan.FromSeconds(Math.Pow(2, retryAttempt)),
                onRetry: (outcome, timespan, retryCount, context) =>
                {
                    Logger.LogWarning($"Retry {retryCount} for {filename} in {timespan.TotalSeconds}s");
                });

        return await retryPolicy.ExecuteAsync(async () =>
        {
            return await ProcessDocument(document, municipality, filename);
        });
    }
}
```

This document processing pipeline ensures reliable, scalable ingestion and processing of municipal documents while maintaining high quality search capabilities through advanced AI techniques.