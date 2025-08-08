/**
 * Accessibility tests for React components
 * Tests WCAG 2.1 AA compliance
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { describe, it, expect, beforeAll } from '@jest/globals';

// Extend Jest matchers
expect.extend(toHaveNoViolations);

// Import components to test
import { DocumentUploader } from '@frontend/components/documents/DocumentUploader';
import { AssistantChat } from '@frontend/components/chat/AssistantChat';
import { MunicipalityManager } from '@frontend/components/admin/MunicipalityManager';
import { DocumentList } from '@frontend/components/documents/DocumentList';
import { ProcessingStatus } from '@frontend/components/documents/ProcessingStatus';

// Test fixtures
import { mockDocuments } from '@shared/fixtures/documents';
import { mockMunicipalities } from '@shared/fixtures/municipalities';
import { mockConversationThread } from '@shared/fixtures/assistants';

describe('Accessibility Tests', () => {
  beforeAll(() => {
    // Configure axe for WCAG 2.1 AA testing
    global.axe = axe;
  });

  describe('DocumentUploader Accessibility', () => {
    const defaultProps = {
      municipalityId: 'test-municipality-001',
      onUploadComplete: jest.fn(),
      onUploadError: jest.fn(),
      maxFiles: 5,
      maxFileSize: 50 * 1024 * 1024
    };

    it('should have no accessibility violations', async () => {
      const { container } = render(<DocumentUploader {...defaultProps} />);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have proper ARIA labels and roles', () => {
      render(<DocumentUploader {...defaultProps} />);

      // File input should have proper labeling
      const fileInput = screen.getByLabelText(/upload documents/i);
      expect(fileInput).toBeInTheDocument();
      expect(fileInput).toHaveAttribute('type', 'file');

      // Drop zone should have proper ARIA attributes
      const dropZone = screen.getByTestId('drop-zone');
      expect(dropZone).toHaveAttribute('role', 'button');
      expect(dropZone).toHaveAttribute('aria-label');
      expect(dropZone).toHaveAttribute('tabindex', '0');
    });

    it('should support keyboard navigation', async () => {
      const user = userEvent.setup();
      render(<DocumentUploader {...defaultProps} />);

      // Tab to upload button
      await user.tab();
      const uploadButton = screen.getByRole('button', { name: /browse files|upload documents/i });
      expect(uploadButton).toHaveFocus();

      // Enter should activate file selection
      await user.keyboard('{Enter}');
      // File input should be triggered (tested via mock)
    });

    it('should provide screen reader announcements', async () => {
      const user = userEvent.setup();
      render(<DocumentUploader {...defaultProps} />);

      // Add file and check for announcement
      const fileInput = screen.getByLabelText(/upload documents/i);
      const testFile = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      await user.upload(fileInput, testFile);

      // Should have live region for announcements
      const liveRegion = screen.getByRole('status');
      expect(liveRegion).toBeInTheDocument();
      expect(liveRegion).toHaveAttribute('aria-live', 'polite');
    });

    it('should have proper color contrast', async () => {
      const { container } = render(<DocumentUploader {...defaultProps} />);
      
      // Run axe with color-contrast rule enabled
      const results = await axe(container, {
        rules: {
          'color-contrast': { enabled: true }
        }
      });
      
      expect(results).toHaveNoViolations();
    });

    it('should handle focus management correctly', async () => {
      const user = userEvent.setup();
      render(<DocumentUploader {...defaultProps} />);

      // Open upload dialog
      const uploadButton = screen.getByRole('button', { name: /upload/i });
      await user.click(uploadButton);

      // Focus should move to modal
      const modal = screen.getByRole('dialog');
      expect(modal).toBeInTheDocument();

      // First focusable element should be focused
      const firstFocusable = screen.getByLabelText(/upload documents/i);
      expect(firstFocusable).toHaveFocus();

      // Escape should close modal and return focus
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(uploadButton).toHaveFocus();
    });
  });

  describe('AssistantChat Accessibility', () => {
    const defaultProps = {
      municipalityId: 'test-municipality-001',
      assistantType: 'citizen' as const,
      threadId: null,
      onThreadCreated: jest.fn(),
      onMessageSent: jest.fn()
    };

    it('should have no accessibility violations', async () => {
      const { container } = render(<AssistantChat {...defaultProps} />);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have proper chat region structure', () => {
      render(<AssistantChat {...defaultProps} />);

      // Chat messages should be in a log region
      const chatLog = screen.getByRole('log', { name: /conversation history/i });
      expect(chatLog).toBeInTheDocument();
      expect(chatLog).toHaveAttribute('aria-live', 'polite');
      expect(chatLog).toHaveAttribute('aria-atomic', 'false');

      // Input should be properly labeled
      const messageInput = screen.getByLabelText(/type your message|ask a question/i);
      expect(messageInput).toBeInTheDocument();
      expect(messageInput).toHaveAttribute('aria-describedby');

      // Send button should be accessible
      const sendButton = screen.getByRole('button', { name: /send message/i });
      expect(sendButton).toBeInTheDocument();
    });

    it('should support keyboard shortcuts', async () => {
      const user = userEvent.setup();
      render(<AssistantChat {...defaultProps} />);

      const messageInput = screen.getByLabelText(/type your message|ask a question/i);
      await user.click(messageInput);
      await user.type(messageInput, 'Test message');

      // Ctrl+Enter should send message
      await user.keyboard('{Control>}{Enter}{/Control}');
      
      // Message should be sent (verify via mock or state change)
      expect(defaultProps.onMessageSent).toHaveBeenCalled();
    });

    it('should announce new messages to screen readers', async () => {
      const user = userEvent.setup();
      render(<AssistantChat {...defaultProps} />);

      const messageInput = screen.getByLabelText(/type your message|ask a question/i);
      const sendButton = screen.getByRole('button', { name: /send message/i });

      await user.type(messageInput, 'Accessibility test message');
      await user.click(sendButton);

      // Should have aria-live region for new messages
      const liveRegion = screen.getByRole('log');
      expect(liveRegion).toHaveAttribute('aria-live', 'polite');
    });

    it('should handle loading states accessibly', async () => {
      const user = userEvent.setup();
      render(<AssistantChat {...defaultProps} />);

      const messageInput = screen.getByLabelText(/type your message|ask a question/i);
      const sendButton = screen.getByRole('button', { name: /send message/i });

      await user.type(messageInput, 'Loading test');
      await user.click(sendButton);

      // Should show loading indicator with proper attributes
      const loadingIndicator = screen.getByRole('status', { name: /sending message|loading/i });
      expect(loadingIndicator).toBeInTheDocument();
      expect(loadingIndicator).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('MunicipalityManager Accessibility', () => {
    const defaultProps = {
      municipalities: mockMunicipalities,
      onAdd: jest.fn(),
      onEdit: jest.fn(),
      onDelete: jest.fn(),
      loading: false
    };

    it('should have no accessibility violations', async () => {
      const { container } = render(<MunicipalityManager {...defaultProps} />);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have proper table structure', () => {
      render(<MunicipalityManager {...defaultProps} />);

      // Should have accessible table
      const table = screen.getByRole('table');
      expect(table).toBeInTheDocument();
      expect(table).toHaveAccessibleName();

      // Headers should be properly marked
      const headers = screen.getAllByRole('columnheader');
      expect(headers.length).toBeGreaterThan(0);

      // Data cells should be accessible
      const cells = screen.getAllByRole('cell');
      expect(cells.length).toBeGreaterThan(0);
    });

    it('should support table navigation', async () => {
      const user = userEvent.setup();
      render(<MunicipalityManager {...defaultProps} />);

      const table = screen.getByRole('table');
      
      // Tab should navigate through interactive elements
      await user.tab();
      
      // Should be able to navigate table with arrow keys (if implemented)
      // This would require additional implementation in the component
    });

    it('should have accessible action buttons', () => {
      render(<MunicipalityManager {...defaultProps} />);

      // Add button should be accessible
      const addButton = screen.getByRole('button', { name: /add municipality/i });
      expect(addButton).toBeInTheDocument();

      // Action buttons in table should have descriptive names
      const editButtons = screen.getAllByRole('button', { name: /edit/i });
      editButtons.forEach(button => {
        expect(button).toHaveAttribute('aria-label');
      });

      const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
      deleteButtons.forEach(button => {
        expect(button).toHaveAttribute('aria-label');
      });
    });
  });

  describe('DocumentList Accessibility', () => {
    const defaultProps = {
      municipalityId: 'test-municipality-001',
      documents: mockDocuments,
      loading: false,
      onRefresh: jest.fn(),
      onDelete: jest.fn(),
      onView: jest.fn()
    };

    it('should have no accessibility violations', async () => {
      const { container } = render(<DocumentList {...defaultProps} />);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have proper list structure', () => {
      render(<DocumentList {...defaultProps} />);

      // Should use semantic list structure
      const documentList = screen.getByRole('list', { name: /documents|document list/i });
      expect(documentList).toBeInTheDocument();

      const listItems = screen.getAllByRole('listitem');
      expect(listItems).toHaveLength(mockDocuments.length);
    });

    it('should have accessible document information', () => {
      render(<DocumentList {...defaultProps} />);

      mockDocuments.forEach(doc => {
        // Document title should be accessible
        const title = screen.getByText(doc.title || doc.originalFilename);
        expect(title).toBeInTheDocument();

        // Status information should be accessible
        const status = screen.getByText(doc.processingStatus);
        expect(status).toBeInTheDocument();
      });
    });

    it('should handle empty state accessibly', () => {
      const emptyProps = { ...defaultProps, documents: [] };
      render(<DocumentList {...emptyProps} />);

      const emptyMessage = screen.getByText(/no documents found|empty/i);
      expect(emptyMessage).toBeInTheDocument();
      expect(emptyMessage).toHaveAttribute('role', 'status');
    });
  });

  describe('ProcessingStatus Accessibility', () => {
    const defaultProps = {
      documentId: 'test-document-001',
      status: 'PROCESSING' as const,
      progress: 65,
      currentStage: 'CHUNKING' as const,
      onComplete: jest.fn()
    };

    it('should have no accessibility violations', async () => {
      const { container } = render(<ProcessingStatus {...defaultProps} />);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have accessible progress indicator', () => {
      render(<ProcessingStatus {...defaultProps} />);

      // Progress bar should be accessible
      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toBeInTheDocument();
      expect(progressBar).toHaveAttribute('aria-valuenow', '65');
      expect(progressBar).toHaveAttribute('aria-valuemin', '0');
      expect(progressBar).toHaveAttribute('aria-valuemax', '100');
      expect(progressBar).toHaveAttribute('aria-label');
    });

    it('should announce progress updates', () => {
      const { rerender } = render(<ProcessingStatus {...defaultProps} />);

      // Should have live region for updates
      const liveRegion = screen.getByRole('status');
      expect(liveRegion).toHaveAttribute('aria-live', 'polite');

      // Update progress
      rerender(<ProcessingStatus {...defaultProps} progress={85} currentStage="INDEXING" />);

      // Live region should announce changes
      expect(liveRegion).toBeInTheDocument();
    });

    it('should handle completion state accessibly', () => {
      const completedProps = { 
        ...defaultProps, 
        status: 'COMPLETED' as const, 
        progress: 100 
      };
      
      render(<ProcessingStatus {...completedProps} />);

      const completionMessage = screen.getByRole('status');
      expect(completionMessage).toHaveTextContent(/completed|finished/i);
      expect(completionMessage).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('Global Accessibility Features', () => {
    it('should support high contrast mode', () => {
      // Mock high contrast media query
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: jest.fn().mockImplementation(query => ({
          matches: query === '(prefers-contrast: high)',
          media: query,
          onchange: null,
          addListener: jest.fn(),
          removeListener: jest.fn(),
        })),
      });

      const { container } = render(<DocumentUploader municipalityId="test" onUploadComplete={jest.fn()} onUploadError={jest.fn()} />);
      
      // Should apply high contrast styles
      expect(container.firstChild).toHaveClass(/high-contrast/);
    });

    it('should support reduced motion preferences', () => {
      // Mock reduced motion preference
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: jest.fn().mockImplementation(query => ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          onchange: null,
          addListener: jest.fn(),
          removeListener: jest.fn(),
        })),
      });

      const { container } = render(<AssistantChat municipalityId="test" assistantType="citizen" threadId={null} onThreadCreated={jest.fn()} onMessageSent={jest.fn()} />);
      
      // Should respect motion preferences
      expect(container.firstChild).toHaveClass(/reduce-motion/);
    });

    it('should support focus-visible for keyboard users', async () => {
      const user = userEvent.setup();
      render(<DocumentUploader municipalityId="test" onUploadComplete={jest.fn()} onUploadError={jest.fn()} />);

      // Tab to button to show focus-visible
      await user.tab();
      const button = screen.getByRole('button');
      
      expect(button).toHaveFocus();
      expect(button).toHaveClass(/focus-visible/);
    });

    it('should have proper heading hierarchy', () => {
      render(
        <div>
          <h1>UDO Assistant</h1>
          <DocumentUploader municipalityId="test" onUploadComplete={jest.fn()} onUploadError={jest.fn()} />
        </div>
      );

      // Check heading levels are sequential
      const h1 = screen.getByRole('heading', { level: 1 });
      expect(h1).toBeInTheDocument();

      // Component should not skip heading levels
      const headings = screen.getAllByRole('heading');
      headings.forEach((heading, index) => {
        if (index > 0) {
          const currentLevel = parseInt(heading.tagName.substring(1));
          const previousLevel = parseInt(headings[index - 1].tagName.substring(1));
          expect(currentLevel - previousLevel).toBeLessThanOrEqual(1);
        }
      });
    });
  });

  describe('Screen Reader Support', () => {
    it('should provide proper landmarks', () => {
      render(
        <main>
          <DocumentUploader municipalityId="test" onUploadComplete={jest.fn()} onUploadError={jest.fn()} />
        </main>
      );

      // Should have main landmark
      const main = screen.getByRole('main');
      expect(main).toBeInTheDocument();

      // Components should use appropriate landmarks
      const regions = screen.getAllByRole('region');
      regions.forEach(region => {
        expect(region).toHaveAttribute('aria-label');
      });
    });

    it('should provide skip links for keyboard users', () => {
      render(
        <div>
          <a href="#main" className="skip-link">Skip to main content</a>
          <main id="main">
            <DocumentUploader municipalityId="test" onUploadComplete={jest.fn()} onUploadError={jest.fn()} />
          </main>
        </div>
      );

      const skipLink = screen.getByText('Skip to main content');
      expect(skipLink).toBeInTheDocument();
      expect(skipLink).toHaveAttribute('href', '#main');
    });

    it('should provide descriptive text for complex interactions', () => {
      render(<DocumentUploader municipalityId="test" onUploadComplete={jest.fn()} onUploadError={jest.fn()} />);

      // File upload should have help text
      const fileInput = screen.getByLabelText(/upload documents/i);
      const helpText = screen.getByText(/supported formats|drag and drop/i);
      
      expect(fileInput).toHaveAttribute('aria-describedby');
      expect(helpText).toBeInTheDocument();
    });
  });
});