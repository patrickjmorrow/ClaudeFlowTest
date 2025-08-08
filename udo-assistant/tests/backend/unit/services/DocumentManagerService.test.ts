/**
 * Unit tests for DocumentManagerService
 */

import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { DocumentManagerService } from '@backend/services/DocumentManagerService';
import { BlobStorageManager } from '@backend/storage/BlobStorageManager';
import { Logger } from '@backend/utils/Logger';
import { 
  mockBlobServiceClient, 
  mockBlobClient,
  resetAzureMocks 
} from '@shared/mocks/azure';
import { 
  mockDocumentMetadata, 
  mockDocuments,
  createMockFile 
} from '@shared/fixtures/documents';
import { mockMunicipalitySmall } from '@shared/fixtures/municipalities';
import { DocumentType, DocumentCategory, ProcessingStatus } from '@frontend/types/document.types';

// Mock dependencies
jest.mock('@backend/storage/BlobStorageManager');
jest.mock('@backend/utils/Logger');

describe('DocumentManagerService', () => {
  let service: DocumentManagerService;
  let mockBlobStorageManager: jest.Mocked<BlobStorageManager>;
  let mockLogger: jest.Mocked<Logger>;

  beforeEach(() => {
    mockLogger = {
      info: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn()
    } as any;

    mockBlobStorageManager = {
      uploadFile: jest.fn(),
      downloadFile: jest.fn(),
      deleteFile: jest.fn(),
      getFileMetadata: jest.fn(),
      listFiles: jest.fn()
    } as any;

    service = new DocumentManagerService(mockBlobStorageManager, mockLogger);

    resetAzureMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('uploadDocument', () => {
    it('should upload a document successfully', async () => {
      const file = createMockFile('test-document.pdf', 2048);
      const municipalityId = 'test-municipality-small';
      const category = DocumentCategory.ZONING;
      const tags = ['zoning', 'residential'];

      mockBlobStorageManager.uploadFile.mockResolvedValueOnce({
        blobName: 'test-document.pdf',
        containerName: 'documents',
        url: 'https://storage.example.com/documents/test-document.pdf',
        etag: 'test-etag',
        lastModified: new Date()
      });

      const result = await service.uploadDocument(
        file,
        municipalityId,
        category,
        tags
      );

      expect(mockBlobStorageManager.uploadFile).toHaveBeenCalledWith(
        file,
        expect.stringContaining(municipalityId),
        expect.any(Object)
      );

      expect(result).toMatchObject({
        originalFilename: 'test-document.pdf',
        fileSize: file.size,
        municipalityId: municipalityId,
        category: category,
        tags: tags,
        processingStatus: ProcessingStatus.PENDING
      });

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Document uploaded successfully',
        expect.objectContaining({
          filename: 'test-document.pdf',
          municipalityId: municipalityId
        })
      );
    });

    it('should handle upload failures gracefully', async () => {
      const file = createMockFile('test-document.pdf');
      const error = new Error('Upload failed');

      mockBlobStorageManager.uploadFile.mockRejectedValueOnce(error);

      await expect(
        service.uploadDocument(
          file,
          'test-municipality',
          DocumentCategory.ZONING,
          []
        )
      ).rejects.toThrow('Upload failed');

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to upload document',
        expect.objectContaining({
          filename: 'test-document.pdf',
          error: 'Upload failed'
        })
      );
    });

    it('should detect document type from filename', async () => {
      const testCases = [
        { filename: 'zoning-ordinance.pdf', expectedType: DocumentType.UDO },
        { filename: 'design-manual.pdf', expectedType: DocumentType.DESIGN_MANUAL },
        { filename: 'building-code.pdf', expectedType: DocumentType.REGULATION },
        { filename: 'application-form.pdf', expectedType: DocumentType.FORM },
        { filename: 'unknown-document.pdf', expectedType: DocumentType.OTHER }
      ];

      for (const testCase of testCases) {
        const file = createMockFile(testCase.filename);
        
        mockBlobStorageManager.uploadFile.mockResolvedValueOnce({
          blobName: testCase.filename,
          containerName: 'documents',
          url: `https://storage.example.com/documents/${testCase.filename}`,
          etag: 'test-etag',
          lastModified: new Date()
        });

        const result = await service.uploadDocument(
          file,
          'test-municipality',
          DocumentCategory.GENERAL,
          []
        );

        expect(result.documentType).toBe(testCase.expectedType);
      }
    });

    it('should validate file types', async () => {
      const invalidFile = new File(['content'], 'test.exe', { type: 'application/x-msdownload' });

      await expect(
        service.uploadDocument(
          invalidFile,
          'test-municipality',
          DocumentCategory.ZONING,
          []
        )
      ).rejects.toThrow('Unsupported file type');
    });

    it('should validate file size limits', async () => {
      const largeFile = createMockFile('large-file.pdf', 100 * 1024 * 1024); // 100MB

      await expect(
        service.uploadDocument(
          largeFile,
          'test-municipality',
          DocumentCategory.ZONING,
          []
        )
      ).rejects.toThrow('File size exceeds maximum limit');
    });
  });

  describe('getDocument', () => {
    it('should retrieve document metadata successfully', async () => {
      const documentId = 'test-document-001';

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(mockDocumentMetadata);

      const result = await service.getDocument(documentId);

      expect(result).toEqual(mockDocumentMetadata);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        'Retrieving document',
        { documentId }
      );
    });

    it('should return null for non-existent document', async () => {
      const documentId = 'non-existent';

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(null);

      const result = await service.getDocument(documentId);

      expect(result).toBeNull();
    });

    it('should handle database errors', async () => {
      const documentId = 'test-document-001';
      const error = new Error('Database error');

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockRejectedValueOnce(error);

      await expect(service.getDocument(documentId)).rejects.toThrow('Database error');

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to retrieve document',
        expect.objectContaining({
          documentId,
          error: 'Database error'
        })
      );
    });
  });

  describe('listDocuments', () => {
    it('should list documents for a municipality', async () => {
      const municipalityId = 'test-municipality-small';
      const filters = {
        category: [DocumentCategory.ZONING],
        processingStatus: ProcessingStatus.COMPLETED
      };

      jest.spyOn(service as any, 'queryDocuments').mockResolvedValueOnce({
        documents: mockDocuments,
        totalCount: mockDocuments.length,
        hasMore: false
      });

      const result = await service.listDocuments(municipalityId, filters);

      expect(result.documents).toEqual(mockDocuments);
      expect(result.totalCount).toBe(mockDocuments.length);
    });

    it('should apply filters correctly', async () => {
      const municipalityId = 'test-municipality-small';
      const filters = {
        documentType: [DocumentType.UDO],
        category: [DocumentCategory.ZONING],
        dateRange: {
          from: new Date('2024-01-01'),
          to: new Date('2024-01-31')
        },
        tags: ['residential'],
        qualityScoreMin: 0.8
      };

      jest.spyOn(service as any, 'queryDocuments').mockResolvedValueOnce({
        documents: [mockDocumentMetadata],
        totalCount: 1,
        hasMore: false
      });

      const result = await service.listDocuments(municipalityId, filters);

      expect(service['queryDocuments']).toHaveBeenCalledWith(
        municipalityId,
        expect.objectContaining(filters),
        expect.any(Object)
      );
    });

    it('should handle pagination', async () => {
      const municipalityId = 'test-municipality-small';
      const pagination = { skip: 10, take: 20 };

      jest.spyOn(service as any, 'queryDocuments').mockResolvedValueOnce({
        documents: mockDocuments.slice(10, 30),
        totalCount: 100,
        hasMore: true
      });

      const result = await service.listDocuments(municipalityId, {}, pagination);

      expect(result.hasMore).toBe(true);
      expect(result.totalCount).toBe(100);
    });
  });

  describe('deleteDocument', () => {
    it('should delete document successfully', async () => {
      const documentId = 'test-document-001';

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(mockDocumentMetadata);
      mockBlobStorageManager.deleteFile.mockResolvedValueOnce(true);
      jest.spyOn(service as any, 'deleteDocumentFromDatabase').mockResolvedValueOnce(undefined);

      await service.deleteDocument(documentId);

      expect(mockBlobStorageManager.deleteFile).toHaveBeenCalledWith(
        expect.stringContaining(mockDocumentMetadata.originalFilename)
      );

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Document deleted successfully',
        { documentId }
      );
    });

    it('should handle deletion of non-existent document', async () => {
      const documentId = 'non-existent';

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(null);

      await expect(service.deleteDocument(documentId)).rejects.toThrow('Document not found');
    });

    it('should handle storage deletion failures', async () => {
      const documentId = 'test-document-001';
      const error = new Error('Storage deletion failed');

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(mockDocumentMetadata);
      mockBlobStorageManager.deleteFile.mockRejectedValueOnce(error);

      await expect(service.deleteDocument(documentId)).rejects.toThrow('Storage deletion failed');

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to delete document',
        expect.objectContaining({
          documentId,
          error: 'Storage deletion failed'
        })
      );
    });
  });

  describe('updateDocumentStatus', () => {
    it('should update document processing status', async () => {
      const documentId = 'test-document-001';
      const newStatus = ProcessingStatus.COMPLETED;
      const metadata = { qualityScore: 0.95, completenessScore: 0.92 };

      jest.spyOn(service as any, 'updateDocumentInDatabase').mockResolvedValueOnce({
        ...mockDocumentMetadata,
        processingStatus: newStatus,
        ...metadata
      });

      const result = await service.updateDocumentStatus(documentId, newStatus, metadata);

      expect(result.processingStatus).toBe(newStatus);
      expect(result.qualityScore).toBe(0.95);
      expect(result.completenessScore).toBe(0.92);

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Document status updated',
        expect.objectContaining({
          documentId,
          newStatus
        })
      );
    });

    it('should handle status update failures', async () => {
      const documentId = 'test-document-001';
      const error = new Error('Update failed');

      jest.spyOn(service as any, 'updateDocumentInDatabase').mockRejectedValueOnce(error);

      await expect(
        service.updateDocumentStatus(documentId, ProcessingStatus.FAILED)
      ).rejects.toThrow('Update failed');
    });
  });

  describe('downloadDocument', () => {
    it('should download document content', async () => {
      const documentId = 'test-document-001';
      const mockContent = Buffer.from('PDF content');

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(mockDocumentMetadata);
      mockBlobStorageManager.downloadFile.mockResolvedValueOnce(mockContent);

      const result = await service.downloadDocument(documentId);

      expect(result).toEqual({
        content: mockContent,
        metadata: mockDocumentMetadata
      });

      expect(mockBlobStorageManager.downloadFile).toHaveBeenCalledWith(
        expect.stringContaining(mockDocumentMetadata.originalFilename)
      );
    });

    it('should handle download failures', async () => {
      const documentId = 'test-document-001';
      const error = new Error('Download failed');

      jest.spyOn(service as any, 'getDocumentFromDatabase').mockResolvedValueOnce(mockDocumentMetadata);
      mockBlobStorageManager.downloadFile.mockRejectedValueOnce(error);

      await expect(service.downloadDocument(documentId)).rejects.toThrow('Download failed');
    });
  });
});