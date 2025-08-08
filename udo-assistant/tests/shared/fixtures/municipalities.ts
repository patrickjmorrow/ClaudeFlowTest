/**
 * Test fixtures for municipalities
 */

import { Municipality, MunicipalitySettings, AssistantType } from '@backend/types/assistant.types';

export const mockMunicipalitySettings: MunicipalitySettings = {
  enabledAssistantTypes: ['citizen', 'professional', 'staff'] as AssistantType[],
  customPrompts: {
    greeting: 'Welcome to our municipal assistant!',
    closing: 'Thank you for using our service.'
  },
  responseSettings: {
    maxLength: 2000,
    includeSourceCitations: true,
    preferredLanguage: 'en',
    simplifyLanguage: false
  },
  integrations: {
    websiteUrl: 'https://example-municipality.gov',
    permitSystem: 'https://permits.example-municipality.gov',
    gisSystem: 'https://gis.example-municipality.gov'
  }
};

export const mockMunicipalitySmall: Municipality = {
  id: 'test-municipality-small',
  name: 'Smallville',
  type: 'city',
  size: 'small',
  population: 15000,
  state: 'KS',
  timeZone: 'America/Chicago',
  languages: ['en'],
  specializations: ['residential', 'agricultural'],
  settings: mockMunicipalitySettings
};

export const mockMunicipalityLarge: Municipality = {
  id: 'test-municipality-large',
  name: 'Metro City',
  type: 'city',
  size: 'large',
  population: 850000,
  state: 'CA',
  timeZone: 'America/Los_Angeles',
  languages: ['en', 'es'],
  specializations: ['commercial', 'industrial', 'mixed-use', 'transit-oriented'],
  settings: {
    ...mockMunicipalitySettings,
    enabledAssistantTypes: ['citizen', 'professional', 'staff', 'developer'] as AssistantType[],
    responseSettings: {
      ...mockMunicipalitySettings.responseSettings,
      maxLength: 3000,
      simplifyLanguage: true
    }
  }
};

export const mockMunicipalityCounty: Municipality = {
  id: 'test-municipality-county',
  name: 'Example County',
  type: 'county',
  size: 'medium',
  population: 125000,
  state: 'TX',
  timeZone: 'America/Chicago',
  languages: ['en', 'es'],
  specializations: ['rural', 'suburban', 'environmental'],
  settings: mockMunicipalitySettings
};

export const mockMunicipalities = [
  mockMunicipalitySmall,
  mockMunicipalityLarge,
  mockMunicipalityCounty
];

export const createMockMunicipality = (overrides: Partial<Municipality> = {}): Municipality => ({
  ...mockMunicipalitySmall,
  ...overrides,
  settings: {
    ...mockMunicipalitySettings,
    ...overrides.settings
  }
});