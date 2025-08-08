import React, { useState, useEffect, useMemo } from 'react';
import { Combobox } from '@headlessui/react';
import { ChevronUpDownIcon, CheckIcon, MapPinIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useQuery } from 'react-query';
import clsx from 'clsx';
import { Municipality } from '@/types';
import { municipalityService } from '@/services/municipalityService';
import { useDebounce } from '@/hooks/useDebounce';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import RequestMunicipalityModal from './RequestMunicipalityModal';

interface MunicipalitySelectorProps {
  selectedMunicipality?: Municipality | null;
  onMunicipalityChange: (municipality: Municipality | null) => void;
  className?: string;
  placeholder?: string;
  showRequestButton?: boolean;
  filterByState?: string;
}

export default function MunicipalitySelector({
  selectedMunicipality,
  onMunicipalityChange,
  className,
  placeholder = 'Select a municipality...',
  showRequestButton = true,
  filterByState,
}: MunicipalitySelectorProps) {
  const [query, setQuery] = useState('');
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const debouncedQuery = useDebounce(query, 300);

  // Fetch municipalities based on search query or state filter
  const { data: municipalities = [], isLoading, error } = useQuery(
    ['municipalities', debouncedQuery, filterByState],
    async () => {
      if (debouncedQuery.trim()) {
        return municipalityService.searchMunicipalities(debouncedQuery);
      } else if (filterByState) {
        return municipalityService.getMunicipalitiesByState(filterByState);
      } else {
        return municipalityService.getAllMunicipalities();
      }
    },
    {
      keepPreviousData: true,
      staleTime: 5 * 60 * 1000, // 5 minutes
    }
  );

  // Filter municipalities based on search query
  const filteredMunicipalities = useMemo(() => {
    if (!debouncedQuery.trim()) return municipalities;
    
    const searchTerm = debouncedQuery.toLowerCase();
    return municipalities.filter((municipality) =>
      municipality.name.toLowerCase().includes(searchTerm) ||
      municipality.state.toLowerCase().includes(searchTerm)
    );
  }, [municipalities, debouncedQuery]);

  // Group municipalities by state for better organization
  const groupedMunicipalities = useMemo(() => {
    const groups: Record<string, Municipality[]> = {};
    filteredMunicipalities.forEach((municipality) => {
      if (!groups[municipality.state]) {
        groups[municipality.state] = [];
      }
      groups[municipality.state].push(municipality);
    });
    
    // Sort municipalities within each state by name
    Object.keys(groups).forEach((state) => {
      groups[state].sort((a, b) => a.name.localeCompare(b.name));
    });
    
    return groups;
  }, [filteredMunicipalities]);

  const handleMunicipalitySelect = (municipality: Municipality | null) => {
    onMunicipalityChange(municipality);
    setQuery('');
  };

  return (
    <>
      <div className={clsx('relative', className)}>
        <Combobox value={selectedMunicipality} onChange={handleMunicipalitySelect}>
          <div className="relative">
            <Combobox.Input
              className={clsx(
                'w-full rounded-lg border border-gray-300 bg-white py-3 pl-4 pr-12',
                'text-sm leading-5 text-gray-900 shadow-sm transition-colors',
                'focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500',
                'disabled:bg-gray-50 disabled:text-gray-500'
              )}
              displayValue={(municipality: Municipality | null) =>
                municipality ? `${municipality.name}, ${municipality.state}` : ''
              }
              onChange={(event) => setQuery(event.target.value)}
              placeholder={placeholder}
            />
            
            <Combobox.Button className="absolute inset-y-0 right-0 flex items-center pr-3">
              <ChevronUpDownIcon className="h-5 w-5 text-gray-400" />
            </Combobox.Button>
          </div>

          <Combobox.Options className={clsx(
            'absolute z-50 mt-1 max-h-96 w-full overflow-auto rounded-lg',
            'bg-white py-1 shadow-lg ring-1 ring-black ring-opacity-5',
            'focus:outline-none'
          )}>
            {isLoading && (
              <div className="flex items-center justify-center py-4">
                <LoadingSpinner size="sm" />
                <span className="ml-2 text-sm text-gray-500">Loading municipalities...</span>
              </div>
            )}

            {error && (
              <div className="px-4 py-3 text-sm text-red-600">
                Failed to load municipalities. Please try again.
              </div>
            )}

            {!isLoading && !error && Object.keys(groupedMunicipalities).length === 0 && (
              <div className="px-4 py-6 text-center">
                <MapPinIcon className="mx-auto h-8 w-8 text-gray-400" />
                <p className="mt-2 text-sm text-gray-500">
                  {query ? 'No municipalities found' : 'No municipalities available'}
                </p>
                {showRequestButton && (
                  <button
                    onClick={() => setIsRequestModalOpen(true)}
                    className={clsx(
                      'mt-3 inline-flex items-center rounded-md bg-primary-600 px-3 py-2',
                      'text-sm font-medium text-white shadow-sm transition-colors',
                      'hover:bg-primary-700 focus:outline-none focus:ring-2',
                      'focus:ring-primary-500 focus:ring-offset-2'
                    )}
                  >
                    <PlusIcon className="mr-1.5 h-4 w-4" />
                    Request Municipality
                  </button>
                )}
              </div>
            )}

            {Object.entries(groupedMunicipalities).map(([state, municipalities]) => (
              <div key={state}>
                <div className="bg-gray-50 px-4 py-2">
                  <span className="text-xs font-medium text-gray-700 uppercase tracking-wide">
                    {state}
                  </span>
                </div>
                {municipalities.map((municipality) => (
                  <Combobox.Option
                    key={municipality.id}
                    value={municipality}
                    className={({ active }) =>
                      clsx(
                        'relative cursor-pointer select-none py-3 pl-10 pr-4 transition-colors',
                        active ? 'bg-primary-50 text-primary-900' : 'text-gray-900'
                      )
                    }
                  >
                    {({ selected, active }) => (
                      <>
                        <div className="flex items-center">
                          <div className="flex-1 min-w-0">
                            <p className={clsx('truncate', selected ? 'font-medium' : 'font-normal')}>
                              {municipality.name}
                            </p>
                            <p className="text-xs text-gray-500 truncate">
                              Population: {municipality.population.toLocaleString()}
                              {municipality.searchEnabled && (
                                <span className="ml-2 inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                                  Search Available
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        
                        {selected && (
                          <span className={clsx(
                            'absolute inset-y-0 left-0 flex items-center pl-3',
                            active ? 'text-primary-600' : 'text-primary-600'
                          )}>
                            <CheckIcon className="h-5 w-5" />
                          </span>
                        )}
                      </>
                    )}
                  </Combobox.Option>
                ))}
              </div>
            ))}

            {showRequestButton && Object.keys(groupedMunicipalities).length > 0 && (
              <div className="border-t border-gray-200 px-4 py-3">
                <button
                  onClick={() => setIsRequestModalOpen(true)}
                  className="flex w-full items-center justify-center rounded-md border border-transparent bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                >
                  <PlusIcon className="mr-1.5 h-4 w-4" />
                  Request New Municipality
                </button>
              </div>
            )}
          </Combobox.Options>
        </Combobox>
      </div>

      <RequestMunicipalityModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        initialQuery={query}
      />
    </>
  );
}