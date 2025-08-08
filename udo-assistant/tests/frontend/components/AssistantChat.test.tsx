/**
 * Unit tests for AssistantChat component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AssistantChat } from '@frontend/components/chat/AssistantChat';
import { AssistantType } from '@backend/types/assistant.types';
import { 
  mockConversationThread, 
  mockChatMessage, 
  mockAssistantMessage,
  mockDocumentSource 
} from '@shared/fixtures/assistants';

// Mock the chat service
const mockSendMessage = jest.fn();
const mockCreateThread = jest.fn();
const mockGetThreadHistory = jest.fn();

jest.mock('@frontend/services/chatService', () => ({
  sendMessage: mockSendMessage,
  createThread: mockCreateThread,
  getThreadHistory: mockGetThreadHistory
}));

// Mock the document service
const mockSearchDocuments = jest.fn();

jest.mock('@frontend/services/documentService', () => ({
  searchDocuments: mockSearchDocuments
}));

// Test wrapper with React Query
const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
};

describe('AssistantChat', () => {
  const defaultProps = {
    municipalityId: 'test-municipality-001',
    assistantType: 'citizen' as AssistantType,
    threadId: null,
    onThreadCreated: jest.fn(),
    onMessageSent: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockCreateThread.mockResolvedValue(mockConversationThread);
    mockSendMessage.mockResolvedValue(mockAssistantMessage);
    mockGetThreadHistory.mockResolvedValue([mockChatMessage, mockAssistantMessage]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should render chat interface with welcome message', () => {
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    expect(screen.getByText(/welcome! i'm your municipal assistant/i)).toBeInTheDocument();
    expect(screen.getByText(/how can i help you today/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/ask a question about municipal services/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send message/i })).toBeInTheDocument();
  });

  it('should create new thread when sending first message', async () => {
    const user = userEvent.setup();
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'What are the setback requirements?');
    await user.click(sendButton);

    expect(mockCreateThread).toHaveBeenCalledWith({
      municipalityId: defaultProps.municipalityId,
      assistantType: defaultProps.assistantType,
      initialMessage: 'What are the setback requirements?'
    });

    expect(defaultProps.onThreadCreated).toHaveBeenCalledWith(mockConversationThread.id);
  });

  it('should send message to existing thread', async () => {
    const user = userEvent.setup();
    const propsWithThread = {
      ...defaultProps,
      threadId: 'existing-thread-123'
    };
    
    render(<AssistantChat {...propsWithThread} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Tell me more about zoning');
    await user.click(sendButton);

    expect(mockSendMessage).toHaveBeenCalledWith({
      threadId: 'existing-thread-123',
      message: 'Tell me more about zoning'
    });

    expect(defaultProps.onMessageSent).toHaveBeenCalled();
  });

  it('should display loading state while sending message', async () => {
    const user = userEvent.setup();
    
    // Mock delayed response
    mockSendMessage.mockImplementation(() => 
      new Promise(resolve => setTimeout(resolve, 1000))
    );
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Loading test message');
    await user.click(sendButton);

    expect(screen.getByText(/assistant is thinking/i)).toBeInTheDocument();
    expect(sendButton).toBeDisabled();
    expect(input).toBeDisabled();
  });

  it('should display message history for existing thread', async () => {
    const propsWithThread = {
      ...defaultProps,
      threadId: 'existing-thread-123'
    };
    
    render(<AssistantChat {...propsWithThread} />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(mockGetThreadHistory).toHaveBeenCalledWith('existing-thread-123');
    });

    await waitFor(() => {
      expect(screen.getByText(mockChatMessage.content)).toBeInTheDocument();
      expect(screen.getByText(mockAssistantMessage.content)).toBeInTheDocument();
    });
  });

  it('should display document sources in assistant responses', async () => {
    const messageWithSources = {
      ...mockAssistantMessage,
      sources: [mockDocumentSource]
    };

    mockGetThreadHistory.mockResolvedValue([mockChatMessage, messageWithSources]);

    const propsWithThread = {
      ...defaultProps,
      threadId: 'thread-with-sources'
    };
    
    render(<AssistantChat {...propsWithThread} />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText(mockDocumentSource.title)).toBeInTheDocument();
      expect(screen.getByText(/page \d+/i)).toBeInTheDocument();
      expect(screen.getByText(/relevance: \d+%/i)).toBeInTheDocument();
    });
  });

  it('should handle keyboard shortcuts', async () => {
    const user = userEvent.setup();
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);

    await user.type(input, 'Test message');
    await user.keyboard('{Control>}{Enter}');

    expect(mockCreateThread).toHaveBeenCalledWith({
      municipalityId: defaultProps.municipalityId,
      assistantType: defaultProps.assistantType,
      initialMessage: 'Test message'
    });
  });

  it('should prevent sending empty messages', async () => {
    const user = userEvent.setup();
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, '   '); // Only whitespace
    await user.click(sendButton);

    expect(mockCreateThread).not.toHaveBeenCalled();
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it('should handle message send errors gracefully', async () => {
    const user = userEvent.setup();
    const error = new Error('Failed to send message');
    
    mockSendMessage.mockRejectedValueOnce(error);
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Error test message');
    await user.click(sendButton);

    await waitFor(() => {
      expect(screen.getByText(/failed to send message/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });
  });

  it('should allow retrying failed messages', async () => {
    const user = userEvent.setup();
    const error = new Error('Failed to send message');
    
    mockSendMessage.mockRejectedValueOnce(error);
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Retry test message');
    await user.click(sendButton);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });

    // Mock successful retry
    mockSendMessage.mockResolvedValueOnce(mockAssistantMessage);

    const retryButton = screen.getByRole('button', { name: /retry/i });
    await user.click(retryButton);

    expect(mockSendMessage).toHaveBeenCalledTimes(2);
  });

  it('should show typing indicator when assistant is responding', async () => {
    const user = userEvent.setup();
    
    // Mock streaming response
    mockSendMessage.mockImplementation(() => 
      new Promise(resolve => {
        setTimeout(() => resolve(mockAssistantMessage), 2000);
      })
    );
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Typing indicator test');
    await user.click(sendButton);

    expect(screen.getByTestId('typing-indicator')).toBeInTheDocument();
    expect(screen.getByText(/assistant is typing/i)).toBeInTheDocument();
  });

  it('should scroll to bottom when new messages arrive', async () => {
    const user = userEvent.setup();
    const scrollIntoViewMock = jest.fn();
    
    // Mock scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoViewMock;
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i);
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Scroll test message');
    await user.click(sendButton);

    await waitFor(() => {
      expect(scrollIntoViewMock).toHaveBeenCalled();
    });
  });

  it('should display message timestamps', async () => {
    const propsWithThread = {
      ...defaultProps,
      threadId: 'thread-with-timestamps'
    };
    
    render(<AssistantChat {...propsWithThread} />, { wrapper: createWrapper() });

    await waitFor(() => {
      // Should show relative timestamps
      expect(screen.getByText(/\d+ (seconds?|minutes?|hours?) ago/i)).toBeInTheDocument();
    });
  });

  it('should handle different assistant types with appropriate styling', () => {
    const assistantTypes: AssistantType[] = ['citizen', 'professional', 'staff', 'developer'];

    assistantTypes.forEach(assistantType => {
      const { container } = render(
        <AssistantChat {...defaultProps} assistantType={assistantType} />, 
        { wrapper: createWrapper() }
      );

      expect(container.querySelector(`[data-assistant-type="${assistantType}"]`)).toBeInTheDocument();
    });
  });

  it('should clear input after sending message', async () => {
    const user = userEvent.setup();
    
    render(<AssistantChat {...defaultProps} />, { wrapper: createWrapper() });

    const input = screen.getByPlaceholderText(/ask a question about municipal services/i) as HTMLInputElement;
    const sendButton = screen.getByRole('button', { name: /send message/i });

    await user.type(input, 'Clear input test');
    expect(input.value).toBe('Clear input test');

    await user.click(sendButton);

    await waitFor(() => {
      expect(input.value).toBe('');
    });
  });
});