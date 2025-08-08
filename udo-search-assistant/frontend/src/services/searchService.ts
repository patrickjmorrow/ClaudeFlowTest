import { apiClient } from './api';
import { SearchQuery, SearchResponse, SearchHistoryItem, SavedSearch } from '@/types';

export const searchService = {
  // Perform search
  async search(query: SearchQuery): Promise<SearchResponse> {
    return apiClient.post<SearchResponse>('/search', query);
  },

  // Get search suggestions
  async getSuggestions(partialQuery: string, municipalityId?: string): Promise<string[]> {
    const params = new URLSearchParams({ q: partialQuery });
    if (municipalityId) {
      params.append('municipality_id', municipalityId);
    }
    return apiClient.get<string[]>(`/search/suggestions?${params.toString()}`);
  },

  // Get search history
  async getSearchHistory(limit = 50): Promise<SearchHistoryItem[]> {
    return apiClient.get<SearchHistoryItem[]>(`/search/history?limit=${limit}`);
  },

  // Save search to history
  async saveToHistory(search: Omit<SearchHistoryItem, 'id' | 'timestamp'>): Promise<SearchHistoryItem> {
    return apiClient.post<SearchHistoryItem>('/search/history', search);
  },

  // Delete search from history
  async deleteFromHistory(searchId: string): Promise<void> {
    return apiClient.delete(`/search/history/${searchId}`);
  },

  // Clear search history
  async clearHistory(): Promise<void> {
    return apiClient.delete('/search/history');
  },

  // Get saved searches
  async getSavedSearches(): Promise<SavedSearch[]> {
    return apiClient.get<SavedSearch[]>('/search/saved');
  },

  // Save search
  async saveSearch(search: Omit<SavedSearch, 'id' | 'createdAt' | 'lastExecuted'>): Promise<SavedSearch> {
    return apiClient.post<SavedSearch>('/search/saved', search);
  },

  // Update saved search
  async updateSavedSearch(searchId: string, updates: Partial<SavedSearch>): Promise<SavedSearch> {
    return apiClient.patch<SavedSearch>(`/search/saved/${searchId}`, updates);
  },

  // Delete saved search
  async deleteSavedSearch(searchId: string): Promise<void> {
    return apiClient.delete(`/search/saved/${searchId}`);
  },

  // Execute saved search
  async executeSavedSearch(searchId: string): Promise<SearchResponse> {
    return apiClient.post<SearchResponse>(`/search/saved/${searchId}/execute`);
  },

  // Get popular search terms
  async getPopularSearchTerms(municipalityId?: string): Promise<Array<{ term: string; count: number }>> {
    const params = municipalityId ? `?municipality_id=${municipalityId}` : '';
    return apiClient.get<Array<{ term: string; count: number }>>(`/search/popular${params}`);
  },

  // Get search analytics
  async getSearchAnalytics(dateRange?: { from: string; to: string }): Promise<{
    totalSearches: number;
    uniqueQueries: number;
    averageResultsPerSearch: number;
    topMunicipalities: Array<{ name: string; searchCount: number }>;
    topQueries: Array<{ query: string; count: number }>;
    searchTrends: Array<{ date: string; count: number }>;
  }> {
    const params = dateRange ? `?from=${dateRange.from}&to=${dateRange.to}` : '';
    return apiClient.get(`/search/analytics${params}`);
  },
};