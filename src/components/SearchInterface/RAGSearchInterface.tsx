import React, { useState, useEffect, useCallback } from 'react';
import { Search, MessageCircle, Sparkles, BookOpen, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { useDebounce } from '../../hooks/useDebounce';
import { searchService } from '../../services/searchService';
import type { RAGSearchResults, AssistantResponse, SearchResult } from '../../types';

interface RAGSearchInterfaceProps {
  municipalityId: string;
  municipalityName: string;
  onSearchResults?: (results: RAGSearchResults) => void;
}

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sources?: string[];
  followUpQuestions?: string[];
}

export const RAGSearchInterface: React.FC<RAGSearchInterfaceProps> = ({
  municipalityId,
  municipalityName,
  onSearchResults
}) => {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [conversation, setConversation] = useState<ConversationMessage[]>([]);
  const [showAssistant, setShowAssistant] = useState(false);
  const [ragAvailable, setRagAvailable] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  const debouncedQuery = useDebounce(query, 300);

  // Check if RAG is available for this municipality
  useEffect(() => {
    const checkRAGAvailability = async () => {
      try {
        const isAvailable = await searchService.checkRAGAvailability(municipalityId);
        setRagAvailable(isAvailable);
      } catch (error) {
        console.error('Failed to check RAG availability:', error);
        setRagAvailable(false);
      }
    };

    checkRAGAvailability();
  }, [municipalityId]);

  // Generate search suggestions
  useEffect(() => {
    if (debouncedQuery.length > 2 && ragAvailable) {
      const fetchSuggestions = async () => {
        try {
          const suggestions = await searchService.getSearchSuggestions(
            debouncedQuery,
            municipalityId
          );
          setSuggestions(suggestions);
        } catch (error) {
          console.error('Failed to fetch suggestions:', error);
          setSuggestions([]);
        }
      };

      fetchSuggestions();
    } else {
      setSuggestions([]);
    }
  }, [debouncedQuery, municipalityId, ragAvailable]);

  const handleSearch = useCallback(async (searchQuery: string, includeAI: boolean = false) => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      let results;
      
      if (ragAvailable) {
        // Use RAG-enabled search
        results = await searchService.performRAGSearch(searchQuery, municipalityId, {
          includeAI,
          limit: 10,
          includeContent: true
        });
        
        if (results.assistantResponse && includeAI) {
          // Add assistant response to conversation
          const assistantMessage: ConversationMessage = {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            content: results.assistantResponse.answer,
            timestamp: new Date(),
            sources: results.assistantResponse.sources,
            followUpQuestions: results.assistantResponse.followUpQuestions
          };
          
          setConversation(prev => [
            ...prev,
            {
              id: `user-${Date.now()}`,
              role: 'user',
              content: searchQuery,
              timestamp: new Date()
            },
            assistantMessage
          ]);
        }
      } else {
        // Fall back to standard search
        results = await searchService.performSearch(searchQuery, municipalityId, {
          limit: 10,
          includeContent: true
        });
      }

      setSearchResults(results.searchResults || results.results || []);
      onSearchResults?.(results);

    } catch (error) {
      console.error('Search failed:', error);
      // Handle error appropriately
    } finally {
      setIsSearching(false);
    }
  }, [municipalityId, ragAvailable, onSearchResults]);

  const handleAssistantChat = async (message: string) => {
    if (!message.trim() || !ragAvailable) return;

    setIsSearching(true);
    try {
      const response = await searchService.chatWithAssistant(
        message,
        municipalityId
      );

      const userMessage: ConversationMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: message,
        timestamp: new Date()
      };

      const assistantMessage: ConversationMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date(),
        sources: response.sources,
        followUpQuestions: response.followUpQuestions
      };

      setConversation(prev => [...prev, userMessage, assistantMessage]);
    } catch (error) {
      console.error('Assistant chat failed:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setQuery(suggestion);
    handleSearch(suggestion, showAssistant);
  };

  const handleFollowUpQuestion = (question: string) => {
    setQuery(question);
    if (showAssistant) {
      handleAssistantChat(question);
    } else {
      handleSearch(question);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* RAG Status Indicator */}
      {ragAvailable && (
        <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span className="text-sm text-blue-800">
            AI-powered search enabled for {municipalityName}
          </span>
        </div>
      )}

      {/* Search Interface */}
      <div className="relative">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              type="text"
              placeholder={`Search ${municipalityName} UDO and design documents...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleSearch(query, showAssistant);
                }
              }}
              className="pl-10 pr-4"
              disabled={isSearching}
            />
          </div>
          
          <Button
            onClick={() => handleSearch(query, showAssistant)}
            disabled={isSearching || !query.trim()}
            className="px-6"
          >
            {isSearching ? <LoadingSpinner size="sm" /> : 'Search'}
          </Button>

          {ragAvailable && (
            <Button
              variant={showAssistant ? 'primary' : 'secondary'}
              onClick={() => setShowAssistant(!showAssistant)}
              className="px-4"
              title="Toggle AI Assistant"
            >
              <MessageCircle className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Search Suggestions */}
        {suggestions.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
            {suggestions.map((suggestion, index) => (
              <button
                key={index}
                onClick={() => handleSuggestionClick(suggestion)}
                className="w-full text-left px-4 py-2 hover:bg-gray-50 first:rounded-t-lg last:rounded-b-lg"
              >
                <span className="text-gray-700">{suggestion}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mode Indicator */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-gray-500" />
          <span className="text-sm text-gray-600">
            {ragAvailable 
              ? showAssistant 
                ? 'AI Assistant Mode - Get detailed explanations and guidance'
                : 'Search Mode - Find relevant documents and sections'
              : 'Standard Search - Basic document search'
            }
          </span>
        </div>
        
        {searchResults.length > 0 && (
          <span className="text-sm text-gray-500">
            {searchResults.length} results found
          </span>
        )}
      </div>

      {/* Conversation View (when assistant is enabled) */}
      {showAssistant && conversation.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-4 max-h-96 overflow-y-auto">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <MessageCircle className="w-4 h-4" />
            Conversation with {municipalityName} Assistant
          </h3>
          
          {conversation.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-3xl rounded-lg px-4 py-2 ${
                  message.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-900'
                }`}
              >
                <div className="whitespace-pre-wrap">{message.content}</div>
                
                {/* Sources for assistant messages */}
                {message.role === 'assistant' && message.sources && message.sources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-300">
                    <div className="text-xs text-gray-600 mb-1">Sources:</div>
                    <div className="space-y-1">
                      {message.sources.map((source, index) => (
                        <div key={index} className="text-xs bg-white bg-opacity-50 rounded px-2 py-1">
                          {source}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Follow-up questions */}
                {message.role === 'assistant' && message.followUpQuestions && message.followUpQuestions.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-300">
                    <div className="text-xs text-gray-600 mb-2">Related questions:</div>
                    <div className="space-y-1">
                      {message.followUpQuestions.map((question, index) => (
                        <button
                          key={index}
                          onClick={() => handleFollowUpQuestion(question)}
                          className="block text-xs text-blue-600 hover:text-blue-800 text-left underline"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Search Results */}
      {searchResults.length > 0 && (
        <div className="space-y-4">
          <h3 className="font-semibold text-gray-900">Search Results</h3>
          {searchResults.map((result, index) => (
            <SearchResultCard
              key={result.documentId || index}
              result={result}
              showRAGFeatures={ragAvailable}
            />
          ))}
        </div>
      )}

      {/* No results message */}
      {!isSearching && query && searchResults.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <AlertCircle className="w-8 h-8 mx-auto mb-2" />
          <p>No results found for "{query}"</p>
          {ragAvailable && (
            <p className="text-sm mt-1">
              Try asking the AI assistant for help with your search.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

// Search Result Card Component
interface SearchResultCardProps {
  result: SearchResult;
  showRAGFeatures: boolean;
}

const SearchResultCard: React.FC<SearchResultCardProps> = ({ result, showRAGFeatures }) => {
  return (
    <div className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-2">
        <h4 className="font-medium text-gray-900 text-lg">{result.title}</h4>
        {result.score && showRAGFeatures && (
          <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
            {Math.round(result.score * 100)}% match
          </span>
        )}
      </div>
      
      {/* Enhanced metadata for RAG results */}
      {result.metadata && showRAGFeatures && (
        <div className="flex flex-wrap gap-2 mb-2">
          {result.metadata.sectionNumber && (
            <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">
              Section {result.metadata.sectionNumber}
            </span>
          )}
          {result.metadata.documentType && (
            <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">
              {result.metadata.documentType}
            </span>
          )}
          {result.metadata.keywords && result.metadata.keywords.length > 0 && (
            result.metadata.keywords.slice(0, 3).map((keyword, index) => (
              <span key={index} className="text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded">
                {keyword}
              </span>
            ))
          )}
        </div>
      )}
      
      {result.content && (
        <div className="text-gray-700 mb-3">
          {result.highlights ? (
            <div dangerouslySetInnerHTML={{ __html: result.highlights.join('... ') }} />
          ) : (
            result.content.length > 300 
              ? result.content.substring(0, 300) + '...'
              : result.content
          )}
        </div>
      )}
      
      <div className="flex justify-between items-center">
        <span className="text-sm text-gray-500">
          {result.municipality}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.open(result.url, '_blank')}
        >
          View Document
        </Button>
      </div>
    </div>
  );
};

export default RAGSearchInterface;