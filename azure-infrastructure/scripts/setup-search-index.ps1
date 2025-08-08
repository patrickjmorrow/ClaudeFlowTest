# PowerShell script to set up Azure AI Search indexes
param(
    [Parameter(Mandatory=$true)]
    [string]$searchServiceName,
    
    [Parameter(Mandatory=$true)]
    [string]$searchServiceKey,
    
    [Parameter(Mandatory=$true)]
    [string]$storageConnectionString
)

Write-Host "Setting up Azure AI Search indexes for service: $searchServiceName"

# Define the search service endpoint
$searchServiceEndpoint = "https://$searchServiceName.search.windows.net"

# Headers for API requests
$headers = @{
    'Content-Type' = 'application/json'
    'api-key' = $searchServiceKey
}

# Data source configuration for blob storage
$dataSourceConfig = @{
    name = "udo-documents-datasource"
    type = "azureblob"
    credentials = @{
        connectionString = $storageConnectionString
    }
    container = @{
        name = "documents"
    }
    dataDeletionDetectionPolicy = @{
        '@odata.type' = "#Microsoft.Azure.Search.SoftDeleteColumnDeletionDetectionPolicy"
        softDeleteColumnName = "IsDeleted"
        softDeleteMarkerValue = "true"
    }
} | ConvertTo-Json -Depth 10

# Create data source
try {
    Write-Host "Creating data source..."
    $dataSourceResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/datasources?api-version=2023-11-01" -Method POST -Headers $headers -Body $dataSourceConfig
    Write-Host "Data source created successfully"
} catch {
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "Data source already exists, updating..."
        $updateResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/datasources/udo-documents-datasource?api-version=2023-11-01" -Method PUT -Headers $headers -Body $dataSourceConfig
        Write-Host "Data source updated successfully"
    } else {
        Write-Error "Failed to create data source: $($_.Exception.Message)"
        throw
    }
}

# Search index configuration
$indexConfig = @{
    name = "udo-documents-index"
    fields = @(
        @{
            name = "id"
            type = "Edm.String"
            key = $true
            searchable = $false
            filterable = $false
            sortable = $false
            facetable = $false
            retrievable = $true
        },
        @{
            name = "content"
            type = "Edm.String"
            searchable = $true
            filterable = $false
            sortable = $false
            facetable = $false
            retrievable = $true
            analyzer = "en.microsoft"
        },
        @{
            name = "title"
            type = "Edm.String"
            searchable = $true
            filterable = $true
            sortable = $true
            facetable = $false
            retrievable = $true
            analyzer = "en.microsoft"
        },
        @{
            name = "municipality"
            type = "Edm.String"
            searchable = $true
            filterable = $true
            sortable = $true
            facetable = $true
            retrievable = $true
        },
        @{
            name = "category"
            type = "Edm.String"
            searchable = $false
            filterable = $true
            sortable = $true
            facetable = $true
            retrievable = $true
        },
        @{
            name = "documentType"
            type = "Edm.String"
            searchable = $false
            filterable = $true
            sortable = $false
            facetable = $true
            retrievable = $true
        },
        @{
            name = "lastModified"
            type = "Edm.DateTimeOffset"
            searchable = $false
            filterable = $true
            sortable = $true
            facetable = $false
            retrievable = $true
        },
        @{
            name = "blobPath"
            type = "Edm.String"
            searchable = $false
            filterable = $false
            sortable = $false
            facetable = $false
            retrievable = $true
        },
        @{
            name = "contentVector"
            type = "Collection(Edm.Single)"
            searchable = $true
            filterable = $false
            sortable = $false
            facetable = $false
            retrievable = $false
            dimensions = 1536
            vectorSearchProfile = "vector-profile"
        }
    )
    vectorSearch = @{
        profiles = @(
            @{
                name = "vector-profile"
                algorithm = "vector-algorithm"
            }
        )
        algorithms = @(
            @{
                name = "vector-algorithm"
                kind = "hnsw"
                hnswParameters = @{
                    metric = "cosine"
                    m = 4
                    efConstruction = 400
                    efSearch = 500
                }
            }
        )
    }
    semantic = @{
        configurations = @(
            @{
                name = "semantic-config"
                prioritizedFields = @{
                    titleField = @{
                        fieldName = "title"
                    }
                    prioritizedContentFields = @(
                        @{
                            fieldName = "content"
                        }
                    )
                    prioritizedKeywordsFields = @(
                        @{
                            fieldName = "category"
                        },
                        @{
                            fieldName = "municipality"
                        }
                    )
                }
            }
        )
    }
} | ConvertTo-Json -Depth 10

# Create search index
try {
    Write-Host "Creating search index..."
    $indexResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/indexes?api-version=2023-11-01" -Method POST -Headers $headers -Body $indexConfig
    Write-Host "Search index created successfully"
} catch {
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "Search index already exists, updating..."
        $updateResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/indexes/udo-documents-index?api-version=2023-11-01" -Method PUT -Headers $headers -Body $indexConfig
        Write-Host "Search index updated successfully"
    } else {
        Write-Error "Failed to create search index: $($_.Exception.Message)"
        throw
    }
}

# Skillset configuration for document processing
$skillsetConfig = @{
    name = "udo-documents-skillset"
    description = "Skillset for processing UDO documents"
    skills = @(
        @{
            '@odata.type' = "#Microsoft.Skills.Text.SplitSkill"
            description = "Split text into pages"
            context = "/document"
            inputs = @(
                @{
                    name = "text"
                    source = "/document/content"
                }
            )
            outputs = @(
                @{
                    name = "textItems"
                    targetName = "pages"
                }
            )
            defaultLanguageCode = "en"
            textSplitMode = "pages"
            maximumPageLength = 2000
        },
        @{
            '@odata.type' = "#Microsoft.Skills.Text.EntityRecognitionSkill"
            description = "Recognize entities"
            context = "/document/pages/*"
            inputs = @(
                @{
                    name = "text"
                    source = "/document/pages/*"
                }
            )
            outputs = @(
                @{
                    name = "organizations"
                    targetName = "organizations"
                },
                @{
                    name = "locations"
                    targetName = "locations"
                }
            )
            defaultLanguageCode = "en"
        }
    )
    cognitiveServices = @{
        '@odata.type' = "#Microsoft.Azure.Search.DefaultCognitiveServices"
    }
} | ConvertTo-Json -Depth 10

# Create skillset
try {
    Write-Host "Creating skillset..."
    $skillsetResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/skillsets?api-version=2023-11-01" -Method POST -Headers $headers -Body $skillsetConfig
    Write-Host "Skillset created successfully"
} catch {
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "Skillset already exists, updating..."
        $updateResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/skillsets/udo-documents-skillset?api-version=2023-11-01" -Method PUT -Headers $headers -Body $skillsetConfig
        Write-Host "Skillset updated successfully"
    } else {
        Write-Error "Failed to create skillset: $($_.Exception.Message)"
        throw
    }
}

# Indexer configuration
$indexerConfig = @{
    name = "udo-documents-indexer"
    description = "Indexer for UDO documents"
    dataSourceName = "udo-documents-datasource"
    targetIndexName = "udo-documents-index"
    skillsetName = "udo-documents-skillset"
    parameters = @{
        batchSize = 50
        maxFailedItems = 5
        maxFailedItemsPerBatch = 2
        configuration = @{
            dataToExtract = "contentAndMetadata"
            parsingMode = "default"
            imageAction = "none"
        }
    }
    fieldMappings = @(
        @{
            sourceFieldName = "metadata_storage_path"
            targetFieldName = "id"
            mappingFunction = @{
                name = "base64Encode"
            }
        },
        @{
            sourceFieldName = "content"
            targetFieldName = "content"
        },
        @{
            sourceFieldName = "metadata_storage_name"
            targetFieldName = "title"
        },
        @{
            sourceFieldName = "metadata_storage_last_modified"
            targetFieldName = "lastModified"
        },
        @{
            sourceFieldName = "metadata_storage_path"
            targetFieldName = "blobPath"
        }
    )
    outputFieldMappings = @(
        @{
            sourceFieldName = "/document/pages/*/organizations/*"
            targetFieldName = "organizations"
        },
        @{
            sourceFieldName = "/document/pages/*/locations/*"
            targetFieldName = "locations"
        }
    )
    schedule = @{
        interval = "PT1H"
        startTime = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    }
} | ConvertTo-Json -Depth 10

# Create indexer
try {
    Write-Host "Creating indexer..."
    $indexerResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/indexers?api-version=2023-11-01" -Method POST -Headers $headers -Body $indexerConfig
    Write-Host "Indexer created successfully"
} catch {
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "Indexer already exists, updating..."
        $updateResponse = Invoke-RestMethod -Uri "$searchServiceEndpoint/indexers/udo-documents-indexer?api-version=2023-11-01" -Method PUT -Headers $headers -Body $indexerConfig
        Write-Host "Indexer updated successfully"
    } else {
        Write-Error "Failed to create indexer: $($_.Exception.Message)"
        throw
    }
}

Write-Host "Azure AI Search setup completed successfully!"
Write-Host "Data Source: udo-documents-datasource"
Write-Host "Index: udo-documents-index"
Write-Host "Skillset: udo-documents-skillset"
Write-Host "Indexer: udo-documents-indexer"