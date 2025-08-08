import React, { useState } from 'react';
import { 
  DocumentTextIcon, 
  EyeIcon, 
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon
} from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolidIcon } from '@heroicons/react/24/solid';
import clsx from 'clsx';
import { format } from 'date-fns';
import { SearchResponse, Municipality, SearchResult } from '@/types';
import Button from '@/components/ui/Button';

interface SearchResultsProps {
  results: SearchResponse;
  currentPage: number;
  onPageChange: (page: number) => void;
  municipality?: Municipality | null;
  query: string;
}

interface SearchResultItemProps {
  result: SearchResult;
  query: string;
  onView: (result: SearchResult) => void;
  onBookmark: (result: SearchResult) => void;
  isBookmarked: boolean;
}

function SearchResultItem({ 
  result, 
  query, 
  onView, 
  onBookmark, 
  isBookmarked 
}: SearchResultItemProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 hover:border-primary-200 transition-colors">
      <div className="flex justify-between items-start mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-medium text-gray-900 mb-1">
            {result.title}
          </h3>
          <div className="flex items-center space-x-3 text-sm text-gray-500">
            <span className="flex items-center">
              <DocumentTextIcon className="h-4 w-4 mr-1" />
              Section {result.sectionNumber}
            </span>
            <span className="flex items-center">
              <ClockIcon className="h-4 w-4 mr-1" />
              {format(new Date(result.metadata.lastModified), 'MMM d, yyyy')}
            </span>
            <span className="text-primary-600 font-medium">
              {Math.round(result.relevanceScore * 100)}% match
            </span>
          </div>
        </div>
        
        <div className="flex items-center space-x-2 ml-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onBookmark(result)}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark this result'}
          >
            {isBookmarked ? (
              <BookmarkSolidIcon className="h-5 w-5 text-yellow-500" />
            ) : (
              <BookmarkIcon className="h-5 w-5" />
            )}
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => onView(result)}
            leftIcon={<EyeIcon className="h-4 w-4" />}
          >
            View
          </Button>
        </div>
      </div>

      {/* Content Preview */}
      <div className="mb-4">
        <div
          className="text-gray-700 prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: result.highlightedContent || result.snippet }}
        />
      </div>

      {/* Tags */}
      {result.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {result.tags.slice(0, 5).map((tag, index) => (
            <span
              key={index}
              className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700"
            >
              {tag}
            </span>
          ))}
          {result.tags.length > 5 && (
            <span className="text-xs text-gray-500">
              +{result.tags.length - 5} more
            </span>
          )}
        </div>
      )}

      {/* Document Info */}
      <div className="text-xs text-gray-500 border-t pt-3">
        <span className="font-medium">{result.metadata.documentTitle}</span>
        <span className="mx-2">•</span>
        <span>{result.metadata.wordCount} words</span>
        <span className="mx-2">•</span>
        <span>{result.municipalityName}</span>
      </div>
    </div>
  );
}

export default function SearchResults({
  results,
  currentPage,
  onPageChange,
  municipality,
  query,
}: SearchResultsProps) {
  const [bookmarkedResults, setBookmarkedResults] = useState<Set<string>>(new Set());

  const handleView = (result: SearchResult) => {
    // Open document viewer or navigate to document
    console.log('View result:', result);
  };

  const handleBookmark = (result: SearchResult) => {
    const newBookmarked = new Set(bookmarkedResults);
    if (bookmarkedResults.has(result.id)) {
      newBookmarked.delete(result.id);
    } else {
      newBookmarked.add(result.id);
    }
    setBookmarkedResults(newBookmarked);
  };

  if (!results.results.length) {
    return (
      <div className="text-center py-12 bg-gray-50 rounded-lg">
        <DocumentTextIcon className="mx-auto h-12 w-12 text-gray-400" />
        <h3 className="mt-4 text-lg font-medium text-gray-900">No Results Found</h3>
        <p className="mt-2 text-gray-500">
          No documents found matching "{query}" in {municipality?.name}.
          Try adjusting your search terms or filters.
        </p>
        {results.suggestions.length > 0 && (
          <div className="mt-4">
            <p className="text-sm text-gray-600 mb-2">Did you mean:</p>
            <div className="flex justify-center space-x-2">
              {results.suggestions.slice(0, 3).map((suggestion, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // Handle suggestion click
                    console.log('Suggestion clicked:', suggestion);
                  }}
                >
                  "{suggestion}"
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const startResult = (currentPage - 1) * 20 + 1;
  const endResult = Math.min(currentPage * 20, results.totalCount);

  return (
    <div className="space-y-6">
      {/* Results Header */}
      <div className="flex justify-between items-center bg-white rounded-lg border border-gray-200 px-6 py-4">
        <div>
          <h2 className="text-lg font-medium text-gray-900">
            Search Results
          </h2>
          <p className="text-sm text-gray-600">
            Showing {startResult}-{endResult} of {results.totalCount.toLocaleString()} results
            for "{query}" in {municipality?.name}
            {results.searchTime && (
              <span className="ml-2 text-gray-400">
                ({results.searchTime.toFixed(2)}s)
              </span>
            )}
          </p>
        </div>
        
        {/* Search Facets Summary */}
        {(results.facets.municipalities.length > 1 || 
          results.facets.documentTypes.length > 0 ||
          results.facets.sections.length > 0) && (
          <div className="text-sm text-gray-500">
            <span>Narrow by: </span>
            {results.facets.documentTypes.length > 0 && (
              <span className="font-medium">
                {results.facets.documentTypes.length} doc types
              </span>
            )}
          </div>
        )}
      </div>

      {/* Search Results */}
      <div className="space-y-4">
        {results.results.map((result) => (
          <SearchResultItem
            key={result.id}
            result={result}
            query={query}
            onView={handleView}
            onBookmark={handleBookmark}
            isBookmarked={bookmarkedResults.has(result.id)}
          />
        ))}
      </div>

      {/* Pagination */}
      {results.totalPages > 1 && (
        <div className="flex items-center justify-between bg-white rounded-lg border border-gray-200 px-6 py-4">
          <div className="flex items-center text-sm text-gray-700">
            <span>Page {currentPage} of {results.totalPages}</span>
          </div>
          
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage === 1}
              leftIcon={<ChevronLeftIcon className="h-4 w-4" />}
            >
              Previous
            </Button>
            
            {/* Page Numbers */}
            <div className="flex space-x-1">
              {Array.from({ length: Math.min(7, results.totalPages) }, (_, i) => {
                let pageNum;
                if (results.totalPages <= 7) {
                  pageNum = i + 1;
                } else if (currentPage <= 4) {
                  pageNum = i + 1;
                } else if (currentPage >= results.totalPages - 3) {
                  pageNum = results.totalPages - 6 + i;
                } else {
                  pageNum = currentPage - 3 + i;
                }
                
                return (
                  <Button
                    key={pageNum}
                    variant={pageNum === currentPage ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => onPageChange(pageNum)}
                    className="min-w-[2.5rem]"
                  >
                    {pageNum}
                  </Button>
                );
              })}
            </div>
            
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage === results.totalPages}
              rightIcon={<ChevronRightIcon className="h-4 w-4" />}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}