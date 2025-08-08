/**
 * Test fixtures for documents
 */

import { 
  DocumentMetadata, 
  DocumentType, 
  DocumentCategory, 
  ProcessingStatus,
  SearchResult,
  DocumentUploadResult
} from '@frontend/types/document.types';

export const mockDocumentMetadata: DocumentMetadata = {
  id: 'test-document-001',
  municipalityId: 'test-municipality-small',
  originalFilename: 'zoning-ordinance.pdf',
  fileSize: 2048576, // 2MB
  mimeType: 'application/pdf',
  title: 'Zoning Ordinance 2024',
  author: 'Planning Department',
  creationDate: new Date('2024-01-15T10:00:00Z'),
  lastModified: new Date('2024-01-20T14:30:00Z'),
  version: '1.2',
  documentType: DocumentType.UDO,
  language: 'en',
  uploadedAt: new Date('2024-01-25T09:00:00Z'),
  uploadedBy: 'admin@smallville.gov',
  tags: ['zoning', 'residential', 'commercial'],
  category: DocumentCategory.ZONING,
  processingStatus: ProcessingStatus.COMPLETED,
  qualityScore: 0.95,
  completenessScore: 0.92
};

export const mockDocumentPending: DocumentMetadata = {
  ...mockDocumentMetadata,
  id: 'test-document-002',
  originalFilename: 'design-manual.pdf',
  title: 'Street Design Manual',
  documentType: DocumentType.DESIGN_MANUAL,
  category: DocumentCategory.DESIGN_STANDARDS,
  processingStatus: ProcessingStatus.PENDING,
  qualityScore: undefined,
  completenessScore: undefined
};

export const mockDocumentFailed: DocumentMetadata = {
  ...mockDocumentMetadata,
  id: 'test-document-003',
  originalFilename: 'corrupted-file.pdf',
  title: 'Corrupted Document',
  processingStatus: ProcessingStatus.FAILED,
  qualityScore: 0.1,
  completenessScore: 0.0
};

export const mockSearchResult: SearchResult = {
  document: {
    id: 'test-chunk-001',
    documentId: 'test-document-001',
    content: 'Residential zones shall maintain a minimum setback of 25 feet from the front property line...',
    sectionTitle: 'Residential Zoning Requirements',
    sectionPath: ['Chapter 3', 'Residential Zones', 'Setback Requirements'],
    chunkType: 'section',
    pageNumbers: [15, 16],
    importance: 0.8,
    documentType: 'UDO',
    category: 'ZONING',
    tags: ['zoning', 'residential', 'setbacks'],
    title: 'Zoning Ordinance 2024',
    author: 'Planning Department',
    uploadedAt: '2024-01-25T09:00:00Z'
  },
  score: 0.92,
  highlights: {
    content: ['<mark>setback</mark> of 25 feet from the front property line'],
    title: ['Zoning <mark>Ordinance</mark> 2024']
  },
  rerankerScore: 0.88
};

export const mockDocumentUploadResult: DocumentUploadResult = {
  id: 'test-document-004',
  originalFilename: 'new-policy.pdf',
  fileSize: 1024000,
  documentType: DocumentType.POLICY,
  category: DocumentCategory.PROCEDURES,
  processingStatus: ProcessingStatus.UPLOADING,
  uploadedAt: '2024-01-26T10:00:00Z'
};

export const mockDocuments: DocumentMetadata[] = [
  mockDocumentMetadata,
  mockDocumentPending,
  mockDocumentFailed,
  {
    ...mockDocumentMetadata,
    id: 'test-document-005',
    originalFilename: 'building-codes.pdf',
    title: 'International Building Code Amendments',
    documentType: DocumentType.REGULATION,
    category: DocumentCategory.BUILDING_CODES,
    tags: ['building', 'safety', 'construction']
  },
  {
    ...mockDocumentMetadata,
    id: 'test-document-006',
    originalFilename: 'subdivision-regulations.pdf',
    title: 'Subdivision Development Standards',
    documentType: DocumentType.REGULATION,
    category: DocumentCategory.SUBDIVISION,
    tags: ['subdivision', 'development', 'infrastructure']
  }
];

export const mockSearchResults: SearchResult[] = [
  mockSearchResult,
  {
    ...mockSearchResult,
    document: {
      ...mockSearchResult.document,
      id: 'test-chunk-002',
      content: 'Commercial buildings must provide adequate parking at a ratio of 1 space per 250 sq ft...',
      sectionTitle: 'Commercial Parking Requirements',
      sectionPath: ['Chapter 5', 'Commercial Zones', 'Parking Standards'],
      category: 'ZONING'
    },
    score: 0.85,
    highlights: {
      content: ['<mark>parking</mark> at a ratio of 1 space per 250 sq ft']
    }
  }
];

export const createMockDocument = (overrides: Partial<DocumentMetadata> = {}): DocumentMetadata => ({
  ...mockDocumentMetadata,
  ...overrides,
  id: overrides.id || `test-document-${Date.now()}`,
  uploadedAt: new Date(overrides.uploadedAt || Date.now())
});

export const createMockFile = (filename: string = 'test-file.pdf', size: number = 1024): File => {
  const content = 'Mock file content'.repeat(size / 17); // Approximate size
  return new File([content], filename, { type: 'application/pdf' });
};