/**
 * Assistant Chat Component - Main chat interface for OpenAI Assistants
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  ChatMessage, 
  AssistantResponse, 
  AssistantType,
  ConversationThread 
} from '../../types/assistant.types';
import { ConversationHistory } from './ConversationHistory';
import { ResponseRenderer } from './ResponseRenderer';
import { AssistantSelector } from '../assistants/AssistantSelector';
import { useChatService } from '../../hooks/useChatService';
import { useAssistantService } from '../../hooks/useAssistantService';

interface AssistantChatProps {
  municipalityId: string;
  userId: string;
  initialAssistantType?: AssistantType;
  showAssistantSelector?: boolean;
  onMessageSent?: (message: string, response: AssistantResponse) => void;
  onThreadChanged?: (thread: ConversationThread) => void;
}

export const AssistantChat: React.FC<AssistantChatProps> = ({
  municipalityId,
  userId,
  initialAssistantType = 'citizen',
  showAssistantSelector = true,
  onMessageSent,
  onThreadChanged
}) => {
  const [currentAssistantType, setCurrentAssistantType] = useState<AssistantType>(initialAssistantType);
  const [currentThread, setCurrentThread] = useState<ConversationThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { sendMessage, getConversationHistory } = useChatService();
  const { getAssistant, createThread } = useAssistantService();

  // Initialize chat when assistant type changes
  useEffect(() => {
    initializeChat();
  }, [currentAssistantType, municipalityId, userId]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const initializeChat = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Get or create assistant
      const assistant = await getAssistant(municipalityId, currentAssistantType);
      if (!assistant) {
        throw new Error('Assistant not available');
      }

      // Get or create conversation thread
      const thread = await createThread(
        userId,
        municipalityId,
        assistant.id,
        currentAssistantType
      );

      setCurrentThread(thread);
      onThreadChanged?.(thread);

      // Load conversation history
      const history = await getConversationHistory(thread.id);
      setMessages(history);

    } catch (err: any) {
      setError(err.message || 'Failed to initialize chat');
      console.error('Chat initialization error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || !currentThread || isLoading) {
      return;
    }

    const message = inputMessage.trim();
    setInputMessage('');
    setIsLoading(true);
    setError(null);

    try {
      // Add user message to display immediately
      const userMessage: ChatMessage = {
        id: `temp-${Date.now()}`,
        threadId: currentThread.id,
        openaiMessageId: '',
        role: 'user',
        content: message,
        timestamp: new Date(),
        tokenCount: 0
      };

      setMessages(prev => [...prev, userMessage]);

      // Send message to assistant
      const response = await sendMessage(
        currentThread.id,
        message,
        currentThread.assistantId,
        userId
      );

      // Add assistant response
      const assistantMessage: ChatMessage = {
        id: `response-${Date.now()}`,
        threadId: currentThread.id,
        openaiMessageId: response.messageId,
        role: 'assistant',
        content: response.content,
        sources: response.sources,
        functionCalls: response.functionCalls,
        timestamp: new Date(),
        tokenCount: response.tokenUsage.total_tokens,
        responseTime: response.responseTime
      };

      setMessages(prev => [...prev.slice(0, -1), userMessage, assistantMessage]);
      onMessageSent?.(message, response);

    } catch (err: any) {
      setError(err.message || 'Failed to send message');
      console.error('Send message error:', err);
      
      // Remove the temporary user message on error
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleAssistantTypeChange = (assistantType: AssistantType) => {
    setCurrentAssistantType(assistantType);
    setMessages([]); // Clear messages when switching assistants
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const clearChat = () => {
    setMessages([]);
    setError(null);
    initializeChat();
  };

  return (
    <div className=\"assistant-chat-container\">
      {/* Header */}
      <div className=\"chat-header\">
        <div className=\"chat-title\">
          <h2>Municipal Assistant</h2>
          {currentThread && (
            <span className=\"thread-info\">
              {currentAssistantType.charAt(0).toUpperCase() + currentAssistantType.slice(1)} Assistant
            </span>
          )}
        </div>
        
        <div className=\"chat-controls\">
          {showAssistantSelector && (
            <AssistantSelector
              currentType={currentAssistantType}
              onTypeChange={handleAssistantTypeChange}
              disabled={isLoading}
            />
          )}
          <button 
            onClick={clearChat} 
            className=\"clear-chat-btn\"
            disabled={isLoading}
            title=\"Clear chat and start new conversation\"
          >
            🗑️
          </button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className=\"error-banner\">
          <span className=\"error-icon\">⚠️</span>
          <span className=\"error-message\">{error}</span>
          <button 
            onClick={() => setError(null)} 
            className=\"error-dismiss\"
          >
            ✕
          </button>
        </div>
      )}

      {/* Messages */}
      <div className=\"messages-container\">
        {messages.length === 0 && !isLoading ? (
          <div className=\"welcome-message\">
            <div className=\"welcome-icon\">🏛️</div>
            <h3>Welcome to Municipal Assistant</h3>
            <p>
              I'm here to help you with municipal services, regulations, and processes. 
              You can ask me about permits, zoning, ordinances, meetings, and more.
            </p>
            <div className=\"example-questions\">
              <p><strong>Try asking:</strong></p>
              <ul>
                <li>\"How do I apply for a building permit?\"</li>
                <li>\"What are the zoning requirements for my property?\"</li>
                <li>\"When is the next city council meeting?\"</li>
                <li>\"What documents do I need for a business license?\"</li>
              </ul>
            </div>
          </div>
        ) : (
          <ConversationHistory 
            messages={messages} 
            isLoading={isLoading}
            renderMessage={(message) => (
              <ResponseRenderer 
                message={message}
                assistantType={currentAssistantType}
              />
            )}
          />
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className=\"chat-input-container\">
        <div className=\"input-wrapper\">
          <input
            ref={inputRef}
            type=\"text\"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={
              isLoading 
                ? \"Assistant is typing...\" 
                : \"Ask me about municipal services, permits, zoning, or regulations...\"
            }
            disabled={isLoading}
            className=\"message-input\"
            maxLength={2000}
          />
          
          <button
            onClick={handleSendMessage}
            disabled={!inputMessage.trim() || isLoading}
            className=\"send-button\"
            title=\"Send message\"
          >
            {isLoading ? (
              <div className=\"loading-spinner\" />
            ) : (
              \"➤\"
            )}
          </button>
        </div>
        
        <div className=\"input-footer\">
          <span className=\"character-count\">
            {inputMessage.length}/2000
          </span>
          <span className=\"tip\">
            Press Enter to send, Shift+Enter for new line
          </span>
        </div>
      </div>
    </div>
  );
};

/* CSS Styles (would typically be in a separate .css file) */
const styles = `
.assistant-chat-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  max-height: 800px;
  border: 1px solid #e1e5e9;
  border-radius: 8px;
  background: white;
  overflow: hidden;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  background: #f8f9fa;
  border-bottom: 1px solid #e1e5e9;
}

.chat-title h2 {
  margin: 0;
  font-size: 1.2rem;
  color: #2c3e50;
}

.thread-info {
  font-size: 0.9rem;
  color: #6c757d;
  margin-left: 8px;
}

.chat-controls {
  display: flex;
  align-items: center;
  gap: 12px;
}

.clear-chat-btn {
  background: none;
  border: none;
  font-size: 1.2rem;
  cursor: pointer;
  padding: 8px;
  border-radius: 4px;
  transition: background-color 0.2s;
}

.clear-chat-btn:hover:not(:disabled) {
  background: #e9ecef;
}

.clear-chat-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.error-banner {
  display: flex;
  align-items: center;
  padding: 12px 20px;
  background: #fff3cd;
  border-bottom: 1px solid #ffeaa7;
  color: #856404;
}

.error-icon {
  margin-right: 8px;
}

.error-message {
  flex: 1;
  font-size: 0.9rem;
}

.error-dismiss {
  background: none;
  border: none;
  font-size: 1.1rem;
  cursor: pointer;
  padding: 4px;
  color: #856404;
}

.messages-container {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.welcome-message {
  text-align: center;
  max-width: 500px;
  margin: 0 auto;
  padding: 40px 20px;
}

.welcome-icon {
  font-size: 3rem;
  margin-bottom: 16px;
}

.welcome-message h3 {
  margin: 0 0 16px 0;
  color: #2c3e50;
}

.welcome-message p {
  color: #6c757d;
  line-height: 1.5;
  margin-bottom: 24px;
}

.example-questions {
  text-align: left;
  background: #f8f9fa;
  padding: 20px;
  border-radius: 8px;
}

.example-questions p {
  margin: 0 0 12px 0;
  font-weight: 600;
  color: #495057;
}

.example-questions ul {
  margin: 0;
  padding-left: 20px;
}

.example-questions li {
  margin-bottom: 8px;
  color: #6c757d;
  cursor: pointer;
  transition: color 0.2s;
}

.example-questions li:hover {
  color: #007bff;
}

.chat-input-container {
  border-top: 1px solid #e1e5e9;
  background: #f8f9fa;
}

.input-wrapper {
  display: flex;
  padding: 16px 20px;
  gap: 12px;
}

.message-input {
  flex: 1;
  padding: 12px 16px;
  border: 1px solid #ced4da;
  border-radius: 6px;
  font-size: 1rem;
  resize: none;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.message-input:focus {
  border-color: #007bff;
  box-shadow: 0 0 0 0.2rem rgba(0, 123, 255, 0.25);
}

.message-input:disabled {
  background: #e9ecef;
  cursor: not-allowed;
}

.send-button {
  padding: 12px 16px;
  background: #007bff;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 1.2rem;
  cursor: pointer;
  transition: background-color 0.2s;
  min-width: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.send-button:hover:not(:disabled) {
  background: #0056b3;
}

.send-button:disabled {
  background: #6c757d;
  cursor: not-allowed;
}

.loading-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid #ffffff;
  border-top: 2px solid transparent;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.input-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 20px 12px;
  font-size: 0.8rem;
  color: #6c757d;
}

.character-count {
  font-weight: 500;
}

@media (max-width: 768px) {
  .chat-header {
    padding: 12px 16px;
  }
  
  .chat-title h2 {
    font-size: 1.1rem;
  }
  
  .messages-container {
    padding: 16px;
  }
  
  .input-wrapper {
    padding: 12px 16px;
  }
  
  .welcome-message {
    padding: 20px 10px;
  }
  
  .input-footer .tip {
    display: none;
  }
}
`;

// Inject styles (in a real application, these would be in CSS modules or styled-components)
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement(\"style\");
  styleSheet.textContent = styles;
  document.head.appendChild(styleSheet);
}