import { apiClient } from './api';
import { Municipality, MunicipalityRequest } from '@/types';

export const municipalityService = {
  // Get all municipalities
  async getAllMunicipalities(): Promise<Municipality[]> {
    return apiClient.get<Municipality[]>('/municipalities');
  },

  // Get municipalities by state
  async getMunicipalitiesByState(state: string): Promise<Municipality[]> {
    return apiClient.get<Municipality[]>(`/municipalities?state=${encodeURIComponent(state)}`);
  },

  // Search municipalities
  async searchMunicipalities(query: string): Promise<Municipality[]> {
    return apiClient.get<Municipality[]>(`/municipalities/search?q=${encodeURIComponent(query)}`);
  },

  // Get municipality by ID
  async getMunicipalityById(id: string): Promise<Municipality> {
    return apiClient.get<Municipality>(`/municipalities/${id}`);
  },

  // Request new municipality
  async requestMunicipality(request: Omit<MunicipalityRequest, 'id' | 'submittedAt' | 'status'>): Promise<MunicipalityRequest> {
    return apiClient.post<MunicipalityRequest>('/municipalities/request', request);
  },

  // Get municipality requests (admin only)
  async getMunicipalityRequests(): Promise<MunicipalityRequest[]> {
    return apiClient.get<MunicipalityRequest[]>('/municipalities/requests');
  },

  // Update municipality request status (admin only)
  async updateRequestStatus(requestId: string, status: MunicipalityRequest['status'], notes?: string): Promise<MunicipalityRequest> {
    return apiClient.patch<MunicipalityRequest>(`/municipalities/requests/${requestId}`, {
      status,
      notes,
    });
  },

  // Get states with municipalities
  async getStates(): Promise<Array<{ state: string; count: number }>> {
    return apiClient.get<Array<{ state: string; count: number }>>('/municipalities/states');
  },

  // Get municipality statistics
  async getMunicipalityStats(): Promise<{
    total: number;
    byState: Record<string, number>;
    searchEnabled: number;
    recentlyAdded: number;
  }> {
    return apiClient.get('/municipalities/stats');
  },

  // Check if municipality search is available
  async checkSearchAvailability(municipalityId: string): Promise<{
    available: boolean;
    lastIndexed?: string;
    sectionCount?: number;
  }> {
    return apiClient.get(`/municipalities/${municipalityId}/search-status`);
  },
};