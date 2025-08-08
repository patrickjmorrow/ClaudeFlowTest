import React, { useRef, useEffect } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';

interface SearchSuggestionsProps {
  suggestions: string[];
  onSelect: (suggestion: string) => void;
  onClose: () => void;
}

export default function SearchSuggestions({
  suggestions,
  onSelect,
  onClose,
}: SearchSuggestionsProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  if (!suggestions.length) return null;

  return (
    <div
      ref={containerRef}
      className={clsx(
        'absolute z-50 mt-2 w-full bg-white rounded-lg shadow-lg',
        'border border-gray-200 max-h-96 overflow-auto'
      )}
    >
      <div className="py-2">
        <div className="px-4 py-2 text-xs font-medium text-gray-500 uppercase tracking-wide border-b border-gray-100">
          Suggestions
        </div>
        {suggestions.map((suggestion, index) => (
          <button
            key={index}
            onClick={() => onSelect(suggestion)}
            className={clsx(
              'flex items-center w-full px-4 py-3 text-left text-sm text-gray-700',
              'hover:bg-gray-50 transition-colors',
              'focus:outline-none focus:bg-gray-50'
            )}
          >
            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 mr-3 flex-shrink-0" />
            <span className="truncate">{suggestion}</span>
          </button>
        ))}
      </div>
    </div>
  );
}