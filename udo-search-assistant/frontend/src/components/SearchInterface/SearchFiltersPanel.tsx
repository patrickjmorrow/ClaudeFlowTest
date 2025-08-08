import React, { useState } from 'react';
import { XMarkIcon, FunnelIcon, CalendarIcon } from '@heroicons/react/24/outline';
import { useQuery } from 'react-query';
import clsx from 'clsx';
import { SearchFilters } from '@/types';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

interface SearchFiltersPanelProps {
  filters: SearchFilters;
  onFiltersChange: (filters: SearchFilters) => void;
  municipalityId?: string;
  onClose: () => void;
}

// Mock data - in real app, this would come from API
const DOCUMENT_TYPES = [
  { id: 'zoning', label: 'Zoning Regulations', count: 45 },
  { id: 'development', label: 'Development Standards', count: 32 },
  { id: 'subdivision', label: 'Subdivision Regulations', count: 28 },
  { id: 'parking', label: 'Parking Requirements', count: 15 },
  { id: 'signage', label: 'Signage Standards', count: 12 },
  { id: 'environmental', label: 'Environmental Standards', count: 8 },
];

const COMMON_SECTIONS = [
  { id: 'definitions', label: 'Definitions', count: 89 },
  { id: 'general-provisions', label: 'General Provisions', count: 67 },
  { id: 'use-regulations', label: 'Use Regulations', count: 156 },
  { id: 'dimensional-standards', label: 'Dimensional Standards', count: 134 },
  { id: 'design-standards', label: 'Design Standards', count: 98 },
  { id: 'procedures', label: 'Procedures', count: 76 },
];

const COMMON_TAGS = [
  'residential', 'commercial', 'industrial', 'mixed-use', 'height', 
  'setback', 'parking', 'landscaping', 'signage', 'variance',
  'special-permit', 'conditional-use', 'overlay', 'historic'
];

export default function SearchFiltersPanel({
  filters,
  onFiltersChange,
  municipalityId,
  onClose,
}: SearchFiltersPanelProps) {
  const [localFilters, setLocalFilters] = useState<SearchFilters>(filters);
  const [customTag, setCustomTag] = useState('');

  const handleFilterChange = (key: keyof SearchFilters, value: any) => {
    const newFilters = { ...localFilters, [key]: value };
    setLocalFilters(newFilters);
  };

  const toggleArrayItem = (array: string[], item: string) => {
    return array.includes(item) 
      ? array.filter(i => i !== item)
      : [...array, item];
  };

  const applyFilters = () => {
    onFiltersChange(localFilters);
    onClose();
  };

  const clearFilters = () => {
    const clearedFilters: SearchFilters = {
      documentTypes: [],
      sections: [],
      dateRange: undefined,
      tags: [],
      entities: [],
    };
    setLocalFilters(clearedFilters);
    onFiltersChange(clearedFilters);
  };

  const addCustomTag = () => {
    if (customTag.trim() && !localFilters.tags.includes(customTag.trim())) {
      handleFilterChange('tags', [...localFilters.tags, customTag.trim()]);
      setCustomTag('');
    }
  };

  const hasActiveFilters = 
    localFilters.documentTypes.length > 0 ||
    localFilters.sections.length > 0 ||
    localFilters.tags.length > 0 ||
    localFilters.entities.length > 0 ||
    !!localFilters.dateRange;

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <div className="flex items-center">
          <FunnelIcon className="h-5 w-5 text-gray-500 mr-2" />
          <h3 className="text-lg font-medium text-gray-900">Search Filters</h3>
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="p-6 space-y-6">
        {/* Document Types */}
        <div>
          <h4 className="text-sm font-medium text-gray-900 mb-3">Document Types</h4>
          <div className="space-y-2">
            {DOCUMENT_TYPES.map((type) => (
              <label key={type.id} className="flex items-center">
                <input
                  type="checkbox"
                  checked={localFilters.documentTypes.includes(type.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      handleFilterChange('documentTypes', [...localFilters.documentTypes, type.id]);
                    } else {
                      handleFilterChange('documentTypes', localFilters.documentTypes.filter(t => t !== type.id));
                    }
                  }}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span className="ml-3 text-sm text-gray-700 flex-1">{type.label}</span>
                <span className="text-xs text-gray-500">({type.count})</span>
              </label>
            ))}
          </div>
        </div>

        {/* Sections */}
        <div>
          <h4 className="text-sm font-medium text-gray-900 mb-3">Document Sections</h4>
          <div className="space-y-2">
            {COMMON_SECTIONS.map((section) => (
              <label key={section.id} className="flex items-center">
                <input
                  type="checkbox"
                  checked={localFilters.sections.includes(section.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      handleFilterChange('sections', [...localFilters.sections, section.id]);
                    } else {
                      handleFilterChange('sections', localFilters.sections.filter(s => s !== section.id));
                    }
                  }}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span className="ml-3 text-sm text-gray-700 flex-1">{section.label}</span>
                <span className="text-xs text-gray-500">({section.count})</span>
              </label>
            ))}
          </div>
        </div>

        {/* Date Range */}
        <div>
          <h4 className="text-sm font-medium text-gray-900 mb-3">Date Range</h4>
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label="From"
              value={localFilters.dateRange?.from || ''}
              onChange={(e) => handleFilterChange('dateRange', {
                ...localFilters.dateRange,
                from: e.target.value,
              })}
              leftIcon={<CalendarIcon />}
            />
            <Input
              type="date"
              label="To"
              value={localFilters.dateRange?.to || ''}
              onChange={(e) => handleFilterChange('dateRange', {
                ...localFilters.dateRange,
                to: e.target.value,
              })}
              leftIcon={<CalendarIcon />}
            />
          </div>
        </div>

        {/* Tags */}
        <div>
          <h4 className="text-sm font-medium text-gray-900 mb-3">Tags</h4>
          
          {/* Selected Tags */}
          {localFilters.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {localFilters.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center px-2.5 py-1 rounded-md text-sm bg-primary-100 text-primary-800"
                >
                  {tag}
                  <button
                    onClick={() => handleFilterChange('tags', localFilters.tags.filter(t => t !== tag))}
                    className="ml-1.5 text-primary-600 hover:text-primary-800"
                  >
                    <XMarkIcon className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Add Custom Tag */}
          <div className="flex gap-2 mb-3">
            <Input
              placeholder="Add custom tag..."
              value={customTag}
              onChange={(e) => setCustomTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomTag();
                }
              }}
              fullWidth={false}
              className="flex-1"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={addCustomTag}
              disabled={!customTag.trim()}
            >
              Add
            </Button>
          </div>

          {/* Common Tags */}
          <div className="flex flex-wrap gap-1">
            {COMMON_TAGS.map((tag) => (
              <button
                key={tag}
                onClick={() => {
                  if (!localFilters.tags.includes(tag)) {
                    handleFilterChange('tags', [...localFilters.tags, tag]);
                  }
                }}
                disabled={localFilters.tags.includes(tag)}
                className={clsx(
                  'px-2.5 py-1 rounded-md text-sm transition-colors',
                  localFilters.tags.includes(tag)
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                    : 'bg-gray-50 text-gray-700 hover:bg-gray-100 cursor-pointer'
                )}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-between p-4 border-t border-gray-200 bg-gray-50 rounded-b-lg">
        <Button
          variant="ghost"
          onClick={clearFilters}
          disabled={!hasActiveFilters}
        >
          Clear All
        </Button>
        
        <div className="flex space-x-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={applyFilters}>
            Apply Filters
            {hasActiveFilters && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-white bg-opacity-20 rounded">
                {[
                  ...localFilters.documentTypes,
                  ...localFilters.sections,
                  ...localFilters.tags,
                  ...localFilters.entities,
                  ...(localFilters.dateRange ? ['date'] : [])
                ].length}
              </span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}