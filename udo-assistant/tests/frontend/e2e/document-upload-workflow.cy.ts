/**
 * End-to-end tests for document upload workflow
 */

describe('Document Upload Workflow', () => {
  const testMunicipalityId = 'test-municipality-cypress';
  const testDocumentFile = 'test-documents/sample-udo.pdf';

  beforeEach(() => {
    // Setup test data
    cy.task('clearDatabase');
    cy.task('seedDatabase');
    
    // Intercept API calls
    cy.intercept('POST', '/api/documents/upload', {
      fixture: 'upload-response.json'
    }).as('uploadDocument');

    cy.intercept('GET', '/api/documents/status/*', {
      fixture: 'processing-status.json'
    }).as('getProcessingStatus');

    cy.intercept('GET', '/api/documents/list/*', {
      fixture: 'documents-list.json'
    }).as('getDocumentsList');

    // Visit document management page
    cy.visit(`/admin/municipalities/${testMunicipalityId}/documents`);
  });

  describe('Single File Upload', () => {
    it('should successfully upload a PDF document', () => {
      // Navigate to upload section
      cy.get('[data-cy="upload-section"]').should('be.visible');
      cy.get('[data-cy="upload-button"]').click();

      // File upload modal should appear
      cy.get('[data-cy="upload-modal"]').should('be.visible');

      // Select file
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('PDF content'),
        fileName: 'test-document.pdf',
        mimeType: 'application/pdf'
      });

      // Verify file appears in preview
      cy.get('[data-cy="file-preview"]').should('contain', 'test-document.pdf');
      cy.get('[data-cy="file-size"]').should('contain', 'KB');

      // Select document category
      cy.get('[data-cy="category-select"]').select('ZONING');

      // Add tags
      cy.get('[data-cy="tags-input"]').type('zoning,residential,setbacks{enter}');
      cy.get('[data-cy="tag-item"]').should('have.length', 3);

      // Start upload
      cy.get('[data-cy="start-upload-button"]').click();

      // Verify upload request
      cy.wait('@uploadDocument').then((interception) => {
        expect(interception.request.body).to.include('test-document.pdf');
      });

      // Should show upload progress
      cy.get('[data-cy="upload-progress"]').should('be.visible');
      cy.get('[data-cy="progress-bar"]').should('be.visible');

      // Should show success message
      cy.get('[data-cy="upload-success"]').should('be.visible');
      cy.get('[data-cy="success-message"]').should('contain', 'uploaded successfully');

      // Modal should close
      cy.get('[data-cy="upload-modal"]').should('not.exist');

      // Document should appear in list
      cy.wait('@getDocumentsList');
      cy.get('[data-cy="document-list"]').should('contain', 'test-document.pdf');
    });

    it('should handle file validation errors', () => {
      cy.get('[data-cy="upload-button"]').click();

      // Try to upload unsupported file type
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('executable content'),
        fileName: 'malicious.exe',
        mimeType: 'application/x-msdownload'
      });

      // Should show error message
      cy.get('[data-cy="error-message"]').should('be.visible');
      cy.get('[data-cy="error-message"]').should('contain', 'File type not supported');

      // Upload button should remain disabled
      cy.get('[data-cy="start-upload-button"]').should('be.disabled');
    });

    it('should handle file size validation', () => {
      cy.get('[data-cy="upload-button"]').click();

      // Try to upload oversized file
      const largeFileContent = 'A'.repeat(60 * 1024 * 1024); // 60MB
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from(largeFileContent),
        fileName: 'large-document.pdf',
        mimeType: 'application/pdf'
      });

      cy.get('[data-cy="error-message"]').should('contain', 'File size exceeds maximum limit');
      cy.get('[data-cy="start-upload-button"]').should('be.disabled');
    });
  });

  describe('Multiple File Upload', () => {
    it('should upload multiple files simultaneously', () => {
      cy.get('[data-cy="upload-button"]').click();

      // Select multiple files
      const files = [
        {
          contents: Cypress.Buffer.from('UDO content'),
          fileName: 'udo-ordinance.pdf',
          mimeType: 'application/pdf'
        },
        {
          contents: Cypress.Buffer.from('Design manual content'),
          fileName: 'design-manual.pdf',
          mimeType: 'application/pdf'
        },
        {
          contents: Cypress.Buffer.from('Building code content'),
          fileName: 'building-codes.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }
      ];

      cy.get('[data-cy="file-input"]').selectFile(files);

      // Should show all files in preview
      cy.get('[data-cy="file-preview-item"]').should('have.length', 3);
      cy.get('[data-cy="file-count"]').should('contain', '3 files selected');

      // Configure each file
      files.forEach((file, index) => {
        cy.get(`[data-cy="file-config-${index}"] [data-cy="category-select"]`).select('ZONING');
      });

      // Start batch upload
      cy.get('[data-cy="start-upload-button"]').click();

      // Should show batch progress
      cy.get('[data-cy="batch-progress"]').should('be.visible');
      cy.get('[data-cy="overall-progress"]').should('be.visible');

      // Individual file progress should be shown
      files.forEach((file, index) => {
        cy.get(`[data-cy="file-progress-${index}"]`).should('be.visible');
      });

      // Wait for all uploads to complete
      cy.get('[data-cy="batch-complete"]', { timeout: 30000 }).should('be.visible');

      // All files should appear in document list
      files.forEach(file => {
        cy.get('[data-cy="document-list"]').should('contain', file.fileName);
      });
    });

    it('should handle partial upload failures gracefully', () => {
      // Mock one upload failure
      cy.intercept('POST', '/api/documents/upload', (req) => {
        if (req.body.includes('failing-document.pdf')) {
          req.reply({ statusCode: 500, body: { error: 'Upload failed' } });
        } else {
          req.reply({ fixture: 'upload-response.json' });
        }
      }).as('uploadWithFailure');

      cy.get('[data-cy="upload-button"]').click();

      const files = [
        {
          contents: Cypress.Buffer.from('Success content'),
          fileName: 'success-document.pdf',
          mimeType: 'application/pdf'
        },
        {
          contents: Cypress.Buffer.from('Failure content'),
          fileName: 'failing-document.pdf',
          mimeType: 'application/pdf'
        }
      ];

      cy.get('[data-cy="file-input"]').selectFile(files);
      cy.get('[data-cy="start-upload-button"]').click();

      // Should show mixed results
      cy.get('[data-cy="upload-results"]').should('be.visible');
      cy.get('[data-cy="successful-uploads"]').should('contain', '1');
      cy.get('[data-cy="failed-uploads"]').should('contain', '1');

      // Should show retry option for failed files
      cy.get('[data-cy="retry-failed-uploads"]').should('be.visible');

      // Should show specific error for failed file
      cy.get('[data-cy="failed-file-error"]').should('contain', 'failing-document.pdf');
    });
  });

  describe('Drag and Drop Upload', () => {
    it('should support drag and drop file upload', () => {
      cy.get('[data-cy="upload-button"]').click();

      // Get drop zone
      cy.get('[data-cy="drop-zone"]').as('dropZone');

      // Simulate drag enter
      cy.get('@dropZone').trigger('dragenter', {
        dataTransfer: {
          items: [{ kind: 'file', type: 'application/pdf' }]
        }
      });

      // Drop zone should show active state
      cy.get('@dropZone').should('have.class', 'drag-active');

      // Simulate file drop
      cy.get('@dropZone').selectFile({
        contents: Cypress.Buffer.from('Dropped file content'),
        fileName: 'dropped-document.pdf',
        mimeType: 'application/pdf'
      }, { action: 'drag-drop' });

      // File should appear in preview
      cy.get('[data-cy="file-preview"]').should('contain', 'dropped-document.pdf');

      // Drop zone should return to normal state
      cy.get('@dropZone').should('not.have.class', 'drag-active');
    });
  });

  describe('Upload Progress and Status', () => {
    it('should show real-time upload progress', () => {
      // Mock upload with progress updates
      let uploadProgress = 0;
      cy.intercept('POST', '/api/documents/upload', (req) => {
        // Simulate slow upload with progress updates
        return new Promise((resolve) => {
          const interval = setInterval(() => {
            uploadProgress += 20;
            if (uploadProgress >= 100) {
              clearInterval(interval);
              resolve({ statusCode: 200, body: { fixture: 'upload-response.json' } });
            }
          }, 500);
        });
      }).as('slowUpload');

      cy.get('[data-cy="upload-button"]').click();
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('Progress test content'),
        fileName: 'progress-test.pdf',
        mimeType: 'application/pdf'
      });

      cy.get('[data-cy="start-upload-button"]').click();

      // Should show progress bar updating
      cy.get('[data-cy="progress-bar"]').should('be.visible');
      cy.get('[data-cy="progress-percentage"]').should('be.visible');

      // Should show upload speed and ETA
      cy.get('[data-cy="upload-speed"]').should('be.visible');
      cy.get('[data-cy="upload-eta"]').should('be.visible');

      // Wait for completion
      cy.wait('@slowUpload', { timeout: 10000 });
      cy.get('[data-cy="upload-complete"]').should('be.visible');
    });

    it('should track document processing status after upload', () => {
      // Mock processing status updates
      let processingStage = 'UPLOADING';
      cy.intercept('GET', '/api/documents/status/*', (req) => {
        // Simulate processing stages
        const stages = ['UPLOADING', 'VALIDATING', 'EXTRACTING', 'CHUNKING', 'EMBEDDING', 'INDEXING', 'COMPLETED'];
        const currentIndex = stages.indexOf(processingStage);
        if (currentIndex < stages.length - 1) {
          processingStage = stages[currentIndex + 1];
        }
        req.reply({
          status: processingStage,
          progress: Math.min((currentIndex + 1) * 15, 100)
        });
      }).as('processingStatus');

      // Complete upload first
      cy.get('[data-cy="upload-button"]').click();
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('Processing test content'),
        fileName: 'processing-test.pdf',
        mimeType: 'application/pdf'
      });
      cy.get('[data-cy="start-upload-button"]').click();
      cy.wait('@uploadDocument');

      // Should redirect to processing status page
      cy.url().should('include', '/processing-status');

      // Should show processing stages
      cy.get('[data-cy="processing-stages"]').should('be.visible');
      cy.get('[data-cy="current-stage"]').should('be.visible');
      cy.get('[data-cy="processing-progress"]').should('be.visible');

      // Should poll for status updates
      cy.wait('@processingStatus');

      // Should eventually show completion
      cy.get('[data-cy="processing-complete"]', { timeout: 30000 }).should('be.visible');
      cy.get('[data-cy="document-ready"]').should('be.visible');
    });
  });

  describe('Error Handling', () => {
    it('should handle network errors gracefully', () => {
      // Mock network failure
      cy.intercept('POST', '/api/documents/upload', { forceNetworkError: true }).as('networkError');

      cy.get('[data-cy="upload-button"]').click();
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('Network error test'),
        fileName: 'network-error-test.pdf',
        mimeType: 'application/pdf'
      });
      cy.get('[data-cy="start-upload-button"]').click();

      // Should show network error message
      cy.get('[data-cy="network-error"]').should('be.visible');
      cy.get('[data-cy="error-message"]').should('contain', 'Network error');

      // Should offer retry option
      cy.get('[data-cy="retry-upload"]').should('be.visible');

      // Test retry functionality
      cy.intercept('POST', '/api/documents/upload', { fixture: 'upload-response.json' }).as('retryUpload');
      cy.get('[data-cy="retry-upload"]').click();

      cy.wait('@retryUpload');
      cy.get('[data-cy="upload-success"]').should('be.visible');
    });

    it('should handle server validation errors', () => {
      // Mock server validation error
      cy.intercept('POST', '/api/documents/upload', {
        statusCode: 400,
        body: {
          error: 'Validation failed',
          details: 'Document contains invalid content'
        }
      }).as('validationError');

      cy.get('[data-cy="upload-button"]').click();
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('Invalid content'),
        fileName: 'invalid-document.pdf',
        mimeType: 'application/pdf'
      });
      cy.get('[data-cy="start-upload-button"]').click();

      cy.wait('@validationError');

      // Should show validation error details
      cy.get('[data-cy="validation-error"]').should('be.visible');
      cy.get('[data-cy="error-details"]').should('contain', 'Document contains invalid content');

      // Should not retry automatically for validation errors
      cy.get('[data-cy="retry-upload"]').should('not.exist');
    });
  });

  describe('Accessibility', () => {
    it('should be accessible via keyboard navigation', () => {
      // Tab to upload button
      cy.get('body').tab();
      cy.focused().should('have.attr', 'data-cy', 'upload-button');

      // Open upload modal
      cy.focused().type('{enter}');
      cy.get('[data-cy="upload-modal"]').should('be.visible');

      // Tab through modal elements
      cy.get('[data-cy="file-input"]').focus().should('be.focused');
      cy.get('[data-cy="file-input"]').tab();
      cy.focused().should('have.attr', 'data-cy', 'category-select');

      // Close modal with escape
      cy.get('body').type('{esc}');
      cy.get('[data-cy="upload-modal"]').should('not.exist');
    });

    it('should provide proper ARIA labels and announcements', () => {
      cy.get('[data-cy="upload-button"]').should('have.attr', 'aria-label');
      cy.get('[data-cy="upload-button"]').click();

      // File input should have proper accessibility attributes
      cy.get('[data-cy="file-input"]')
        .should('have.attr', 'aria-label')
        .should('have.attr', 'aria-describedby');

      // Progress elements should have proper roles
      cy.get('[data-cy="file-input"]').selectFile({
        contents: Cypress.Buffer.from('Accessibility test'),
        fileName: 'accessibility-test.pdf',
        mimeType: 'application/pdf'
      });

      cy.get('[data-cy="start-upload-button"]').click();
      cy.get('[data-cy="progress-bar"]').should('have.attr', 'role', 'progressbar');
    });
  });
});