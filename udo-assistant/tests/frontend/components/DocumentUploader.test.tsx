/**
 * Unit tests for DocumentUploader component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { DocumentUploader } from '@frontend/components/documents/DocumentUploader';
import { DocumentCategory, ProcessingStatus } from '@frontend/types/document.types';
import { createMockFile } from '@shared/fixtures/documents';

// Mock the API service
const mockUploadDocument = jest.fn();
const mockGetUploadProgress = jest.fn();

jest.mock('@frontend/services/documentService', () => ({
  uploadDocument: mockUploadDocument,
  getUploadProgress: mockGetUploadProgress
}));

// Mock toast notifications
const mockToast = jest.fn();
jest.mock('react-hot-toast', () => ({
  toast: {
    success: mockToast,
    error: mockToast,
    loading: mockToast
  }
}));

describe('DocumentUploader', () => {
  const defaultProps = {
    municipalityId: 'test-municipality-001',
    onUploadComplete: jest.fn(),
    onUploadError: jest.fn(),
    maxFiles: 5,
    maxFileSize: 50 * 1024 * 1024 // 50MB
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUploadDocument.mockResolvedValue({
      id: 'test-document-001',
      originalFilename: 'test-document.pdf',
      processingStatus: ProcessingStatus.PENDING
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should render upload area with correct initial state', () => {
    render(<DocumentUploader {...defaultProps} />);

    expect(screen.getByText(/drag and drop files here/i)).toBeInTheDocument();
    expect(screen.getByText(/or click to browse/i)).toBeInTheDocument();
    expect(screen.getByText(/supported formats: pdf, doc, docx, txt/i)).toBeInTheDocument();
  });

  it('should handle file selection via input', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('test-document.pdf', 1024);
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    expect(screen.getByText('1.0 KB')).toBeInTheDocument();
  });

  it('should handle drag and drop file upload', async () => {
    const testFile = createMockFile('dragged-document.pdf', 2048);
    
    render(<DocumentUploader {...defaultProps} />);

    const dropZone = screen.getByTestId('drop-zone');
    
    // Simulate drag enter
    fireEvent.dragEnter(dropZone, {
      dataTransfer: {
        items: [{ kind: 'file', type: 'application/pdf' }]
      }
    });

    expect(dropZone).toHaveClass('border-blue-400');

    // Simulate drop
    fireEvent.drop(dropZone, {
      dataTransfer: {
        files: [testFile]
      }
    });

    await waitFor(() => {
      expect(screen.getByText('dragged-document.pdf')).toBeInTheDocument();
    });
  });

  it('should validate file types and reject invalid files', async () => {
    const user = userEvent.setup();
    const invalidFile = new File(['content'], 'invalid.exe', { type: 'application/x-msdownload' });
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, invalidFile);

    expect(mockToast).toHaveBeenCalledWith('File type not supported: invalid.exe');
    expect(screen.queryByText('invalid.exe')).not.toBeInTheDocument();
  });

  it('should validate file size and reject oversized files', async () => {
    const user = userEvent.setup();
    const largeFile = createMockFile('large-file.pdf', 100 * 1024 * 1024); // 100MB
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, largeFile);

    expect(mockToast).toHaveBeenCalledWith('File size exceeds maximum limit: large-file.pdf');
    expect(screen.queryByText('large-file.pdf')).not.toBeInTheDocument();
  });

  it('should respect maximum file count limit', async () => {
    const user = userEvent.setup();
    const files = Array.from({ length: 7 }, (_, i) => 
      createMockFile(`document-${i}.pdf`, 1024)
    );
    
    render(<DocumentUploader {...defaultProps} maxFiles={5} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, files);

    expect(mockToast).toHaveBeenCalledWith('Cannot upload more than 5 files at once');
    
    // Should only show first 5 files
    expect(screen.getByText('document-0.pdf')).toBeInTheDocument();
    expect(screen.getByText('document-4.pdf')).toBeInTheDocument();
    expect(screen.queryByText('document-5.pdf')).not.toBeInTheDocument();
  });

  it('should allow removing files before upload', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('removable-document.pdf', 1024);
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    expect(screen.getByText('removable-document.pdf')).toBeInTheDocument();

    const removeButton = screen.getByRole('button', { name: /remove removable-document\.pdf/i });
    await user.click(removeButton);

    expect(screen.queryByText('removable-document.pdf')).not.toBeInTheDocument();
  });

  it('should handle category and tags selection', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('categorized-document.pdf', 1024);
    
    render(<DocumentUploader {...defaultProps} />);

    // Add file
    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    // Select category
    const categorySelect = screen.getByLabelText(/category/i);
    await user.selectOptions(categorySelect, DocumentCategory.ZONING);

    // Add tags
    const tagsInput = screen.getByLabelText(/tags/i);
    await user.type(tagsInput, 'zoning,residential{enter}');

    // Start upload
    const uploadButton = screen.getByRole('button', { name: /upload documents/i });
    await user.click(uploadButton);

    expect(mockUploadDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        files: [testFile],
        category: DocumentCategory.ZONING,
        tags: ['zoning', 'residential']
      })
    );
  });

  it('should show upload progress', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('progress-document.pdf', 1024);
    
    // Mock upload with progress updates
    mockUploadDocument.mockImplementation(() => {
      return new Promise((resolve) => {
        setTimeout(() => resolve({
          id: 'test-document-001',
          originalFilename: 'progress-document.pdf',
          processingStatus: ProcessingStatus.PENDING
        }), 1000);
      });
    });

    mockGetUploadProgress.mockReturnValue(45); // 45% progress

    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    const uploadButton = screen.getByRole('button', { name: /upload documents/i });
    await user.click(uploadButton);

    // Should show uploading state
    expect(screen.getByText(/uploading/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    
    // Wait for completion
    await waitFor(() => {
      expect(defaultProps.onUploadComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'test-document-001'
        })
      );
    });
  });

  it('should handle upload errors gracefully', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('error-document.pdf', 1024);
    const error = new Error('Upload failed');
    
    mockUploadDocument.mockRejectedValueOnce(error);

    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    const uploadButton = screen.getByRole('button', { name: /upload documents/i });
    await user.click(uploadButton);

    await waitFor(() => {
      expect(defaultProps.onUploadError).toHaveBeenCalledWith(error);
      expect(mockToast).toHaveBeenCalledWith('Upload failed: Upload failed');
    });
  });

  it('should disable upload button when no files selected', () => {
    render(<DocumentUploader {...defaultProps} />);

    const uploadButton = screen.getByRole('button', { name: /upload documents/i });
    expect(uploadButton).toBeDisabled();
  });

  it('should enable upload button when files are selected', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('enable-test.pdf', 1024);
    
    render(<DocumentUploader {...defaultProps} />);

    const uploadButton = screen.getByRole('button', { name: /upload documents/i });
    expect(uploadButton).toBeDisabled();

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    expect(uploadButton).toBeEnabled();
  });

  it('should show file preview with metadata', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('preview-document.pdf', 2048);
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    // Should show file details
    expect(screen.getByText('preview-document.pdf')).toBeInTheDocument();
    expect(screen.getByText('2.0 KB')).toBeInTheDocument();
    expect(screen.getByText('application/pdf')).toBeInTheDocument();
    
    // Should show remove button
    expect(screen.getByRole('button', { name: /remove preview-document\.pdf/i })).toBeInTheDocument();
  });

  it('should handle multiple file selection', async () => {
    const user = userEvent.setup();
    const files = [
      createMockFile('document-1.pdf', 1024),
      createMockFile('document-2.docx', 2048),
      createMockFile('document-3.txt', 512)
    ];
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, files);

    expect(screen.getByText('document-1.pdf')).toBeInTheDocument();
    expect(screen.getByText('document-2.docx')).toBeInTheDocument();
    expect(screen.getByText('document-3.txt')).toBeInTheDocument();
    expect(screen.getByText('3 files selected')).toBeInTheDocument();
  });

  it('should reset form after successful upload', async () => {
    const user = userEvent.setup();
    const testFile = createMockFile('reset-test.pdf', 1024);
    
    render(<DocumentUploader {...defaultProps} />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    await user.upload(fileInput, testFile);

    const uploadButton = screen.getByRole('button', { name: /upload documents/i });
    await user.click(uploadButton);

    await waitFor(() => {
      expect(defaultProps.onUploadComplete).toHaveBeenCalled();
    });

    // Form should be reset
    expect(screen.queryByText('reset-test.pdf')).not.toBeInTheDocument();
    expect(uploadButton).toBeDisabled();
  });
});