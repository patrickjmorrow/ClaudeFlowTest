import {
  BlobServiceClient,
  ContainerClient,
  BlockBlobClient,
  BlobDownloadResponseParsed,
  BlobDeleteOptions,
  BlobUploadCommonResponse
} from '@azure/storage-blob';
import { Readable } from 'stream';
import path from 'path';

interface StorageConfig {
  containerName: string;
  enableVersioning: boolean;
  defaultAccessTier: string;
  retentionDays: number;
}

interface BlobMetadata {
  documentId: string;
  municipalityId: string;
  originalFilename: string;
  uploadedAt: string;
  uploadedBy: string;
  fileSize: string;
  mimeType: string;
  version?: string;
}

interface UploadOptions {
  metadata?: BlobMetadata;
  tags?: { [key: string]: string };
  accessTier?: string;
  overwrite?: boolean;
}

interface DownloadResult {
  content: Buffer;
  metadata: BlobMetadata;
  contentType: string;
  lastModified: Date;
  etag: string;
}

export class BlobStorageManager {
  private blobServiceClient: BlobServiceClient;
  private containerClient: ContainerClient;
  private config: StorageConfig;

  constructor(
    connectionString: string,
    config: Partial<StorageConfig> = {}
  ) {
    this.blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
    
    this.config = {
      containerName: 'documents',
      enableVersioning: true,
      defaultAccessTier: 'Hot',
      retentionDays: 2555, // ~7 years for legal documents
      ...config
    };

    this.containerClient = this.blobServiceClient.getContainerClient(this.config.containerName);
  }

  async initialize(): Promise<void> {
    try {
      // Create container if it doesn't exist
      const createResponse = await this.containerClient.createIfNotExists({
        access: 'private'
      });

      if (createResponse.succeeded) {
        console.log(`Container '${this.config.containerName}' created successfully`);
      }

      // Configure container properties
      await this.configureContainer();

    } catch (error) {
      console.error('Error initializing blob storage:', error);
      throw new Error(`Failed to initialize blob storage: ${error.message}`);
    }
  }

  private async configureContainer(): Promise<void> {
    try {
      // Set container properties for legal document compliance
      const properties = {
        publicAccess: 'none', // Private access only
        metadata: {
          purpose: 'legal-documents',
          compliance: 'municipal-records',
          retentionPolicy: this.config.retentionDays.toString()
        }
      };

      await this.containerClient.setMetadata(properties.metadata);

      // Configure lifecycle management policy if versioning is enabled
      if (this.config.enableVersioning) {
        await this.configureBlobVersioning();
      }

    } catch (error) {
      console.warn('Could not configure all container properties:', error.message);
      // Don't throw here as basic functionality can still work
    }
  }

  private async configureBlobVersioning(): Promise<void> {
    try {
      // Enable versioning at the storage account level
      // Note: This requires storage account-level permissions
      const serviceProperties = await this.blobServiceClient.getProperties();
      
      if (!serviceProperties.blobVersioning?.enabled) {
        console.log('Blob versioning is not enabled at the storage account level');
        // In production, you would enable this through Azure portal or ARM templates
      }

    } catch (error) {
      console.warn('Could not check versioning configuration:', error.message);
    }
  }

  async uploadFile(
    blobPath: string,
    fileContent: Buffer | Readable,
    options: UploadOptions = {}
  ): Promise<BlobUploadCommonResponse> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);

      // Prepare upload options
      const uploadOptions = {
        metadata: options.metadata || {},
        tags: options.tags || {},
        tier: options.accessTier || this.config.defaultAccessTier,
        overwrite: options.overwrite !== false, // Default to true
        blobHTTPHeaders: {
          blobContentType: this.inferContentType(blobPath, options.metadata?.mimeType)
        }
      };

      // Add timestamp to metadata
      uploadOptions.metadata.uploadTimestamp = new Date().toISOString();

      let uploadResponse: BlobUploadCommonResponse;

      if (Buffer.isBuffer(fileContent)) {
        // Upload from buffer
        uploadResponse = await blockBlobClient.upload(fileContent, fileContent.length, uploadOptions);
      } else {
        // Upload from stream
        const bufferSize = 4 * 1024 * 1024; // 4MB chunks
        const maxConcurrency = 3;
        
        uploadResponse = await blockBlobClient.uploadStream(
          fileContent,
          bufferSize,
          maxConcurrency,
          uploadOptions
        );
      }

      console.log(`File uploaded successfully to: ${blobPath}`);
      return uploadResponse;

    } catch (error) {
      console.error('Error uploading file:', error);
      throw new Error(`Failed to upload file to ${blobPath}: ${error.message}`);
    }
  }

  async downloadFile(blobPath: string): Promise<DownloadResult> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      const downloadResponse: BlobDownloadResponseParsed = await blockBlobClient.download();
      
      if (!downloadResponse.readableStreamBody) {
        throw new Error('No content available for download');
      }

      // Convert stream to buffer
      const content = await this.streamToBuffer(downloadResponse.readableStreamBody);

      // Extract metadata
      const metadata = downloadResponse.metadata as BlobMetadata;

      return {
        content,
        metadata,
        contentType: downloadResponse.contentType || 'application/octet-stream',
        lastModified: downloadResponse.lastModified!,
        etag: downloadResponse.etag!
      };

    } catch (error) {
      console.error('Error downloading file:', error);
      throw new Error(`Failed to download file from ${blobPath}: ${error.message}`);
    }
  }

  async downloadFileStream(blobPath: string): Promise<{
    stream: Readable;
    metadata: BlobMetadata;
    contentType: string;
    contentLength: number;
  }> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      const downloadResponse = await blockBlobClient.download();
      
      if (!downloadResponse.readableStreamBody) {
        throw new Error('No content available for download');
      }

      return {
        stream: downloadResponse.readableStreamBody,
        metadata: downloadResponse.metadata as BlobMetadata,
        contentType: downloadResponse.contentType || 'application/octet-stream',
        contentLength: downloadResponse.contentLength || 0
      };

    } catch (error) {
      console.error('Error downloading file stream:', error);
      throw new Error(`Failed to download file stream from ${blobPath}: ${error.message}`);
    }
  }

  async deleteFile(blobPath: string, options?: BlobDeleteOptions): Promise<void> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      // For legal compliance, we might want to use soft delete
      const deleteOptions = {
        deleteSnapshots: 'include',
        ...options
      };

      await blockBlobClient.deleteIfExists(deleteOptions);
      
      console.log(`File deleted: ${blobPath}`);

    } catch (error) {
      console.error('Error deleting file:', error);
      throw new Error(`Failed to delete file at ${blobPath}: ${error.message}`);
    }
  }

  async fileExists(blobPath: string): Promise<boolean> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      const exists = await blockBlobClient.exists();
      return exists;
    } catch (error) {
      console.error('Error checking file existence:', error);
      return false;
    }
  }

  async getFileMetadata(blobPath: string): Promise<{
    metadata: BlobMetadata;
    properties: any;
    tags: { [key: string]: string };
  }> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      const [propertiesResponse, tagsResponse] = await Promise.all([
        blockBlobClient.getProperties(),
        blockBlobClient.getTags()
      ]);

      return {
        metadata: propertiesResponse.metadata as BlobMetadata,
        properties: {
          lastModified: propertiesResponse.lastModified,
          etag: propertiesResponse.etag,
          contentLength: propertiesResponse.contentLength,
          contentType: propertiesResponse.contentType,
          accessTier: propertiesResponse.accessTier
        },
        tags: tagsResponse.tags
      };

    } catch (error) {
      console.error('Error getting file metadata:', error);
      throw new Error(`Failed to get metadata for ${blobPath}: ${error.message}`);
    }
  }

  async updateFileMetadata(
    blobPath: string, 
    metadata: Partial<BlobMetadata>,
    tags?: { [key: string]: string }
  ): Promise<void> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      // Get current metadata to merge with updates
      const currentProperties = await blockBlobClient.getProperties();
      const currentMetadata = { ...currentProperties.metadata, ...metadata };

      // Update metadata
      await blockBlobClient.setMetadata(currentMetadata);

      // Update tags if provided
      if (tags) {
        await blockBlobClient.setTags(tags);
      }

      console.log(`Metadata updated for: ${blobPath}`);

    } catch (error) {
      console.error('Error updating file metadata:', error);
      throw new Error(`Failed to update metadata for ${blobPath}: ${error.message}`);
    }
  }

  async listFiles(
    prefix?: string,
    includeMetadata: boolean = true
  ): Promise<{
    name: string;
    size: number;
    lastModified: Date;
    metadata?: BlobMetadata;
    etag: string;
    contentType?: string;
  }[]> {
    try {
      const listOptions = {
        prefix,
        includeMetadata
      };

      const files: any[] = [];
      
      for await (const blob of this.containerClient.listBlobsFlat(listOptions)) {
        files.push({
          name: blob.name,
          size: blob.properties.contentLength || 0,
          lastModified: blob.properties.lastModified!,
          metadata: includeMetadata ? blob.metadata as BlobMetadata : undefined,
          etag: blob.properties.etag!,
          contentType: blob.properties.contentType
        });
      }

      return files;

    } catch (error) {
      console.error('Error listing files:', error);
      throw new Error(`Failed to list files: ${error.message}`);
    }
  }

  async listFilesByMunicipality(municipalityId: string): Promise<{
    name: string;
    documentId: string;
    originalFilename: string;
    size: number;
    lastModified: Date;
    uploadedAt: Date;
  }[]> {
    try {
      const prefix = `${municipalityId}/`;
      const files = await this.listFiles(prefix, true);

      return files
        .filter(file => file.metadata?.municipalityId === municipalityId)
        .map(file => ({
          name: file.name,
          documentId: file.metadata!.documentId,
          originalFilename: file.metadata!.originalFilename,
          size: file.size,
          lastModified: file.lastModified,
          uploadedAt: new Date(file.metadata!.uploadedAt)
        }));

    } catch (error) {
      console.error('Error listing files by municipality:', error);
      throw new Error(`Failed to list files for municipality ${municipalityId}: ${error.message}`);
    }
  }

  async copyFile(sourceBlobPath: string, destinationBlobPath: string): Promise<void> {
    try {
      const sourceBlockBlobClient = this.containerClient.getBlockBlobClient(sourceBlobPath);
      const destinationBlockBlobClient = this.containerClient.getBlockBlobClient(destinationBlobPath);

      // Start copy operation
      const copyOperation = await destinationBlockBlobClient.startCopyFromURL(sourceBlockBlobClient.url);

      // Wait for copy to complete
      let copyStatus = copyOperation.copyStatus;
      while (copyStatus === 'pending') {
        await this.delay(1000); // Wait 1 second
        const properties = await destinationBlockBlobClient.getProperties();
        copyStatus = properties.copyStatus!;
      }

      if (copyStatus !== 'success') {
        throw new Error(`Copy operation failed with status: ${copyStatus}`);
      }

      console.log(`File copied from ${sourceBlobPath} to ${destinationBlobPath}`);

    } catch (error) {
      console.error('Error copying file:', error);
      throw new Error(`Failed to copy file: ${error.message}`);
    }
  }

  async archiveFile(blobPath: string): Promise<void> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      // Move to archive tier for long-term storage
      await blockBlobClient.setAccessTier('Archive');
      
      console.log(`File archived: ${blobPath}`);

    } catch (error) {
      console.error('Error archiving file:', error);
      throw new Error(`Failed to archive file ${blobPath}: ${error.message}`);
    }
  }

  async restoreFromArchive(blobPath: string, priority: 'High' | 'Standard' = 'Standard'): Promise<void> {
    try {
      const blockBlobClient = this.containerClient.getBlockBlobClient(blobPath);
      
      // Rehydrate from archive tier
      await blockBlobClient.setAccessTier('Hot', { rehydratePriority: priority });
      
      console.log(`File restore initiated: ${blobPath} (priority: ${priority})`);

    } catch (error) {
      console.error('Error restoring file from archive:', error);
      throw new Error(`Failed to restore file ${blobPath}: ${error.message}`);
    }
  }

  async getStorageStats(): Promise<{
    totalFiles: number;
    totalSizeBytes: number;
    filesByTier: { [tier: string]: number };
    sizeByTier: { [tier: string]: number };
  }> {
    try {
      const files = await this.listFiles();
      
      const stats = {
        totalFiles: files.length,
        totalSizeBytes: 0,
        filesByTier: {} as { [tier: string]: number },
        sizeByTier: {} as { [tier: string]: number }
      };

      for (const file of files) {
        stats.totalSizeBytes += file.size;
        
        // Get tier information for each file
        try {
          const blockBlobClient = this.containerClient.getBlockBlobClient(file.name);
          const properties = await blockBlobClient.getProperties();
          const tier = properties.accessTier || 'Unknown';
          
          stats.filesByTier[tier] = (stats.filesByTier[tier] || 0) + 1;
          stats.sizeByTier[tier] = (stats.sizeByTier[tier] || 0) + file.size;
        } catch (error) {
          console.warn(`Could not get tier info for ${file.name}:`, error.message);
        }
      }

      return stats;

    } catch (error) {
      console.error('Error getting storage stats:', error);
      throw new Error(`Failed to get storage statistics: ${error.message}`);
    }
  }

  async cleanupExpiredFiles(daysOld: number = 365): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const files = await this.listFiles();
      const expiredFiles = files.filter(file => file.lastModified < cutoffDate);

      let deletedCount = 0;

      for (const file of expiredFiles) {
        try {
          await this.deleteFile(file.name);
          deletedCount++;
        } catch (error) {
          console.warn(`Failed to delete expired file ${file.name}:`, error.message);
        }
      }

      console.log(`Cleaned up ${deletedCount} expired files`);
      return deletedCount;

    } catch (error) {
      console.error('Error cleaning up expired files:', error);
      return 0;
    }
  }

  // Utility methods
  private inferContentType(filePath: string, mimeType?: string): string {
    if (mimeType) return mimeType;

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: { [key: string]: string } = {
      '.pdf': 'application/pdf',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.doc': 'application/msword',
      '.html': 'text/html',
      '.htm': 'text/html',
      '.txt': 'text/plain',
      '.xml': 'application/xml',
      '.json': 'application/json'
    };

    return mimeTypes[ext] || 'application/octet-stream';
  }

  private async streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
    const chunks: Buffer[] = [];
    return new Promise((resolve, reject) => {
      stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Health check method
  async healthCheck(): Promise<{
    containerExists: boolean;
    canRead: boolean;
    canWrite: boolean;
    lastError?: string;
  }> {
    try {
      // Check container exists and we can read
      const containerExists = await this.containerClient.exists();
      
      if (!containerExists) {
        return {
          containerExists: false,
          canRead: false,
          canWrite: false,
          lastError: 'Container does not exist'
        };
      }

      // Test read capability
      let canRead = false;
      try {
        await this.containerClient.getProperties();
        canRead = true;
      } catch (error) {
        // Can't read
      }

      // Test write capability with a small test blob
      let canWrite = false;
      try {
        const testBlobName = `health-check-${Date.now()}.txt`;
        const testContent = Buffer.from('health check');
        
        const testBlobClient = this.containerClient.getBlockBlobClient(testBlobName);
        await testBlobClient.upload(testContent, testContent.length);
        await testBlobClient.deleteIfExists();
        
        canWrite = true;
      } catch (error) {
        // Can't write
      }

      return {
        containerExists,
        canRead,
        canWrite
      };

    } catch (error) {
      return {
        containerExists: false,
        canRead: false,
        canWrite: false,
        lastError: error.message
      };
    }
  }
}