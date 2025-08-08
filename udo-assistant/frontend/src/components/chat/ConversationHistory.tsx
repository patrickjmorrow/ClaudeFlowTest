/**
 * Conversation History Component - Display chat message history
 */

import React from 'react';
import { ChatMessage } from '../../types/assistant.types';

interface ConversationHistoryProps {
  messages: ChatMessage[];
  isLoading?: boolean;
  renderMessage?: (message: ChatMessage) => React.ReactNode;
  onMessageClick?: (message: ChatMessage) => void;
  showTimestamps?: boolean;
  showMetadata?: boolean;
}

export const ConversationHistory: React.FC<ConversationHistoryProps> = ({
  messages,
  isLoading = false,
  renderMessage,
  onMessageClick,
  showTimestamps = true,
  showMetadata = false
}) => {
  const formatTimestamp = (timestamp: Date) => {
    const now = new Date();
    const messageTime = new Date(timestamp);
    const diff = now.getTime() - messageTime.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    
    return messageTime.toLocaleDateString();
  };

  const defaultMessageRenderer = (message: ChatMessage) => (
    <div
      key={message.id}
      className={`message ${message.role}`}
      onClick={() => onMessageClick?.(message)}
    >
      <div className=\"message-content\">
        <div className=\"message-text\">
          {message.content}
        </div>

        {/* Sources */}
        {message.sources && message.sources.length > 0 && (
          <div className=\"message-sources\">
            <div className=\"sources-header\">📚 Sources:</div>
            <div className=\"sources-list\">
              {message.sources.map((source, index) => (
                <div key={index} className=\"source-item\">
                  <span className=\"source-title\">{source.title}</span>
                  {source.section && (
                    <span className=\"source-section\"> - {source.section}</span>
                  )}
                  {source.page && (
                    <span className=\"source-page\"> (Page {source.page})</span>
                  )}
                  <span className=\"relevance-score\">
                    {Math.round(source.relevanceScore * 100)}% relevant
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Function Calls */}
        {message.functionCalls && message.functionCalls.length > 0 && showMetadata && (
          <div className=\"message-function-calls\">
            <div className=\"function-calls-header\">🔧 Function Calls:</div>
            <div className=\"function-calls-list\">
              {message.functionCalls.map((call, index) => (
                <div key={index} className=\"function-call-item\">
                  <span className=\"function-name\">{call.name}</span>
                  <span className=\"execution-time\">
                    ({call.executionTime}ms)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Timestamp and Metadata */}
        <div className=\"message-footer\">
          {showTimestamps && (
            <span className=\"message-timestamp\">
              {formatTimestamp(message.timestamp)}
            </span>
          )}
          
          {showMetadata && message.role === 'assistant' && (
            <div className=\"message-metadata\">
              {message.responseTime && (
                <span className=\"response-time\">
                  Response: {message.responseTime}ms
                </span>
              )}
              {message.tokenCount > 0 && (
                <span className=\"token-count\">
                  Tokens: {message.tokenCount}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className=\"conversation-history\">
      {messages.map(message => 
        renderMessage ? renderMessage(message) : defaultMessageRenderer(message)
      )}
      
      {isLoading && (
        <div className=\"message assistant loading\">
          <div className=\"message-content\">
            <div className=\"typing-indicator\">
              <div className=\"typing-dots\">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <span className=\"typing-text\">Assistant is thinking...</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* CSS Styles */
const styles = `
.conversation-history {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.message {
  display: flex;
  max-width: 80%;
  margin-bottom: 12px;
}

.message.user {
  align-self: flex-end;
  margin-left: auto;
}

.message.assistant {
  align-self: flex-start;
  margin-right: auto;
}

.message.loading {
  opacity: 0.7;
}

.message-content {
  background: #ffffff;
  border: 1px solid #e1e5e9;
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  word-wrap: break-word;
  overflow-wrap: break-word;
}

.message.user .message-content {
  background: #007bff;
  color: white;
  border-color: #007bff;
}

.message.assistant .message-content {
  background: #f8f9fa;
  border-color: #dee2e6;
}

.message-text {
  line-height: 1.5;
  margin-bottom: 8px;
  white-space: pre-wrap;
}

.message-text:last-child {
  margin-bottom: 0;
}

.message-sources {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #e9ecef;
}

.sources-header {
  font-weight: 600;
  margin-bottom: 8px;
  color: #495057;
  font-size: 0.9rem;
}

.sources-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.source-item {
  padding: 8px 12px;
  background: #ffffff;
  border: 1px solid #dee2e6;
  border-radius: 6px;
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.source-title {
  font-weight: 600;
  color: #007bff;
}

.source-section {
  color: #6c757d;
}

.source-page {
  color: #6c757d;
}

.relevance-score {
  background: #e9ecef;
  padding: 2px 6px;
  border-radius: 12px;
  font-size: 0.75rem;
  margin-left: auto;
  color: #495057;
}

.message-function-calls {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e9ecef;
}

.function-calls-header {
  font-weight: 600;
  margin-bottom: 8px;
  color: #495057;
  font-size: 0.9rem;
}

.function-calls-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.function-call-item {
  background: #fff3cd;
  border: 1px solid #ffeaa7;
  padding: 4px 8px;
  border-radius: 12px;
  font-size: 0.8rem;
  display: flex;
  align-items: center;
  gap: 4px;
}

.function-name {
  font-weight: 600;
  color: #856404;
}

.execution-time {
  color: #6c757d;
  font-size: 0.75rem;
}

.message-footer {
  margin-top: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.75rem;
  color: #6c757d;
}

.message.user .message-footer {
  color: rgba(255, 255, 255, 0.8);
}

.message-timestamp {
  font-size: 0.75rem;
}

.message-metadata {
  display: flex;
  gap: 12px;
}

.response-time,
.token-count {
  font-size: 0.75rem;
}

.typing-indicator {
  display: flex;
  align-items: center;
  gap: 8px;
}

.typing-dots {
  display: flex;
  gap: 4px;
}

.typing-dots span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #6c757d;
  animation: typing 1.4s infinite ease-in-out;
}

.typing-dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.typing-dots span:nth-child(3) {
  animation-delay: 0.4s;
}

.typing-text {
  color: #6c757d;
  font-style: italic;
  font-size: 0.9rem;
}

@keyframes typing {
  0%, 60%, 100% {
    transform: scale(1);
    opacity: 0.5;
  }
  30% {
    transform: scale(1.2);
    opacity: 1;
  }
}

/* Responsive Design */
@media (max-width: 768px) {
  .message {
    max-width: 90%;
  }
  
  .message-content {
    padding: 12px;
  }
  
  .source-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
  
  .relevance-score {
    margin-left: 0;
    align-self: flex-end;
  }
  
  .message-metadata {
    flex-direction: column;
    gap: 4px;
  }
}

/* Dark mode support */
@media (prefers-color-scheme: dark) {
  .message-content {
    background: #2c3e50;
    border-color: #34495e;
    color: #ecf0f1;
  }
  
  .message.assistant .message-content {
    background: #34495e;
    border-color: #4a5f7a;
  }
  
  .source-item {
    background: #2c3e50;
    border-color: #4a5f7a;
    color: #ecf0f1;
  }
  
  .source-title {
    color: #3498db;
  }
  
  .function-call-item {
    background: #f39c12;
    border-color: #e67e22;
    color: #2c3e50;
  }
  
  .function-name {
    color: #2c3e50;
  }
  
  .message-footer {
    color: #95a5a6;
  }
  
  .message.user .message-footer {
    color: rgba(255, 255, 255, 0.8);
  }
}

/* Print styles */
@media print {
  .message-footer {
    display: none;
  }
  
  .typing-indicator {
    display: none;
  }
  
  .message {
    max-width: 100%;
    page-break-inside: avoid;
  }
  
  .message-content {
    box-shadow: none;
    border: 1px solid #ccc;
  }
}
`;

// Inject styles (in a real application, these would be in CSS modules or styled-components)
if (typeof document !== 'undefined') {
  const existingStyle = document.getElementById('conversation-history-styles');
  if (!existingStyle) {
    const styleSheet = document.createElement(\"style\");
    styleSheet.id = 'conversation-history-styles';
    styleSheet.textContent = styles;
    document.head.appendChild(styleSheet);
  }
}