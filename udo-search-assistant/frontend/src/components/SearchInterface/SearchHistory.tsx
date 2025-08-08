import React, { useRef, useEffect } from 'react';
import { ClockIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';
import { SearchHistoryItem } from '@/types';

interface SearchHistoryProps {
  history: SearchHistoryItem[];
  onSelect: (item: SearchHistoryItem) => void;
  onClose: () => void;
}

export default function SearchHistory({
  history,
  onSelect,
  onClose,
}: SearchHistoryProps) {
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

  if (!history.length) {
    return (
      <div
        ref={containerRef}
        className={clsx(
          'absolute z-50 mt-2 w-full bg-white rounded-lg shadow-lg',
          'border border-gray-200 p-6 text-center'
        )}
      >
        <ClockIcon className="mx-auto h-8 w-8 text-gray-400" />
        <p className="mt-2 text-sm text-gray-500">No search history yet</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={clsx(
        'absolute z-50 mt-2 w-full bg-white rounded-lg shadow-lg',
        'border border-gray-200 max-h-96 overflow-auto'
      )}
    >
      <div className="py-2">
        <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
          <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Recent Searches
          </span>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
        
        {history.map((item) => (
          <button
            key={item.id}
            onClick={() => onSelect(item)}
            className={clsx(
              'flex items-start w-full px-4 py-3 text-left text-sm',
              'hover:bg-gray-50 transition-colors',
              'focus:outline-none focus:bg-gray-50'
            )}
          >
            <ClockIcon className="h-4 w-4 text-gray-400 mt-0.5 mr-3 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="font-medium text-gray-900 truncate">
                  {item.query}
                </span>
                <span className="ml-2 text-xs text-gray-400 flex-shrink-0">
                  {formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })}
                </span>
              </div>
              <div className="flex items-center mt-1 text-xs text-gray-500">
                <span className="truncate">{item.municipalityName}</span>
                <span className="mx-1">•</span>
                <span>{item.resultCount} results</span>
                {(item.filters.documentTypes.length > 0 || 
                  item.filters.sections.length > 0 ||
                  item.filters.tags.length > 0) && (
                  <>
                    <span className="mx-1">•</span>
                    <span className="text-primary-600">Filtered</span>
                  </>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}