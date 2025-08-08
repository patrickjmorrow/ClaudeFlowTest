import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  Play,
  Pause,
  Settings,
  BarChart3,
  Eye,
  Download
} from 'lucide-react';
import { ProcessingStatus as ProcessingStatusEnum, ProcessingStage } from '../../types/document.types';

interface DocumentStatus {
  document: {
    id: string;
    originalFilename: string;
    fileSize: number;
    documentType: string;
    category: string;
    processingStatus: ProcessingStatusEnum;
    uploadedAt: string;
    qualityScore?: number;
    completenessScore?: number;
  };
  processing: {
    status: string;
    progress: number;
    currentStage: ProcessingStage;
    error?: string;
    startedAt?: string;
    completedAt?: string;
  } | null;
}

interface ProcessingStatusProps {
  documentId: string;
  onStatusUpdate?: (status: DocumentStatus) => void;
  autoRefresh?: boolean;
  refreshInterval?: number; // in seconds
  showDetails?: boolean;
  showActions?: boolean;
}

const PROCESSING_STAGES = [
  { stage: 'UPLOAD', label: 'Upload', description: 'Uploading to storage' },
  { stage: 'VALIDATION', label: 'Validation', description: 'Validating file format and content' },
  { stage: 'EXTRACTION', label: 'Extraction', description: 'Extracting text and structure' },
  { stage: 'ANALYSIS', label: 'Analysis', description: 'Analyzing legal content' },
  { stage: 'CHUNKING', label: 'Chunking', description: 'Segmenting into searchable chunks' },
  { stage: 'EMBEDDING', label: 'Embedding', description: 'Generating AI embeddings' },
  { stage: 'INDEXING', label: 'Indexing', description: 'Adding to search index' },
  { stage: 'COMPLETION', label: 'Complete', description: 'Processing complete' }
];

export const ProcessingStatus: React.FC<ProcessingStatusProps> = ({
  documentId,
  onStatusUpdate,
  autoRefresh = true,
  refreshInterval = 5,
  showDetails = true,
  showActions = true
}) => {
  const [status, setStatus] = useState<DocumentStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(autoRefresh);

  const fetchStatus = useCallback(async (showRefreshIndicator = false) => {
    if (showRefreshIndicator) setIsRefreshing(true);
    
    try {
      const response = await fetch(`/api/documents/${documentId}/status`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch status: ${response.statusText}`);
      }

      const data: DocumentStatus = await response.json();
      setStatus(data);
      setError(null);
      
      if (onStatusUpdate) {
        onStatusUpdate(data);
      }

    } catch (error: any) {
      setError(error.message);
      console.error('Error fetching document status:', error);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [documentId, onStatusUpdate]);

  // Initial fetch
  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Auto-refresh setup
  useEffect(() => {
    if (!autoRefreshEnabled || !status) return;

    // Don't auto-refresh if processing is complete or failed
    const isProcessingComplete = status.document.processingStatus === ProcessingStatusEnum.COMPLETED ||
                                status.document.processingStatus === ProcessingStatusEnum.FAILED ||
                                status.document.processingStatus === ProcessingStatusEnum.CANCELLED;

    if (isProcessingComplete) return;

    const interval = setInterval(() => {
      fetchStatus();
    }, refreshInterval * 1000);

    return () => clearInterval(interval);
  }, [autoRefreshEnabled, refreshInterval, fetchStatus, status]);

  const handleRefresh = () => {
    fetchStatus(true);
  };

  const toggleAutoRefresh = () => {
    setAutoRefreshEnabled(!autoRefreshEnabled);
  };

  const getStatusIcon = (processingStatus: ProcessingStatusEnum) => {
    switch (processingStatus) {
      case ProcessingStatusEnum.PENDING:
      case ProcessingStatusEnum.UPLOADING:
      case ProcessingStatusEnum.VALIDATING:
      case ProcessingStatusEnum.EXTRACTING:
      case ProcessingStatusEnum.ANALYZING:
      case ProcessingStatusEnum.CHUNKING:
      case ProcessingStatusEnum.EMBEDDING:
      case ProcessingStatusEnum.INDEXING:
        return <RefreshCw className="w-5 h-5 text-blue-500 animate-spin" />;
      case ProcessingStatusEnum.COMPLETED:
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case ProcessingStatusEnum.FAILED:
        return <XCircle className="w-5 h-5 text-red-500" />;
      case ProcessingStatusEnum.CANCELLED:
        return <AlertCircle className="w-5 h-5 text-yellow-500" />;
      default:
        return <Clock className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusColor = (processingStatus: ProcessingStatusEnum) => {
    switch (processingStatus) {
      case ProcessingStatusEnum.COMPLETED:
        return 'text-green-600';
      case ProcessingStatusEnum.FAILED:
        return 'text-red-600';
      case ProcessingStatusEnum.CANCELLED:
        return 'text-yellow-600';
      default:
        return 'text-blue-600';
    }
  };

  const getCurrentStageIndex = (stage: ProcessingStage | null): number => {
    if (!stage) return 0;
    return PROCESSING_STAGES.findIndex(s => s.stage === stage);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDuration = (startTime: string, endTime?: string): string => {
    const start = new Date(startTime);
    const end = endTime ? new Date(endTime) : new Date();
    const durationMs = end.getTime() - start.getTime();
    
    const seconds = Math.floor(durationMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) return `${hours}h ${minutes % 60}m`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  };

  if (loading && !status) {
    return (
      <div className="flex items-center justify-center p-8 bg-white rounded-lg border">
        <RefreshCw className="w-6 h-6 text-blue-500 animate-spin mr-2" />
        <span className="text-gray-600">Loading document status...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-lg">
        <div className="flex items-center">
          <XCircle className="w-5 h-5 text-red-400 mr-2" />
          <span className="text-red-800 font-medium">Error loading status</span>
        </div>
        <p className="text-red-600 mt-2">{error}</p>
        <button
          onClick={handleRefresh}
          className="mt-3 px-4 py-2 text-sm bg-red-100 text-red-700 rounded-md hover:bg-red-200"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!status) return null;

  const { document, processing } = status;
  const currentStageIndex = getCurrentStageIndex(processing?.currentStage || null);
  const progress = processing?.progress || 0;

  return (
    <div className="bg-white rounded-lg border shadow-sm">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <FileText className="w-6 h-6 text-gray-400" />
            <div>
              <h3 className="text-lg font-medium text-gray-900 truncate">
                {document.originalFilename}
              </h3>
              <div className="flex items-center space-x-4 text-sm text-gray-500 mt-1">
                <span>{formatFileSize(document.fileSize)}</span>
                <span>{document.documentType}</span>
                <span className="capitalize">{document.category.toLowerCase().replace('_', ' ')}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {showActions && (
              <>
                <button
                  onClick={toggleAutoRefresh}
                  className={`p-2 rounded-md text-sm ${
                    autoRefreshEnabled 
                      ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' 
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                  title={`Auto-refresh ${autoRefreshEnabled ? 'enabled' : 'disabled'}`}
                >
                  {autoRefreshEnabled ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                
                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="p-2 rounded-md text-sm bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-50"
                  title="Refresh status"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Status Overview */}
      <div className="px-6 py-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            {getStatusIcon(document.processingStatus)}
            <span className={`font-medium ${getStatusColor(document.processingStatus)}`}>
              {document.processingStatus.replace('_', ' ').toLowerCase()
                .split(' ')
                .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' ')}
            </span>
          </div>

          {processing && document.processingStatus !== ProcessingStatusEnum.COMPLETED && (
            <div className="text-right">
              <div className="text-sm text-gray-600">{progress}% complete</div>
              {processing.startedAt && (
                <div className="text-xs text-gray-400">
                  {formatDuration(processing.startedAt, processing.completedAt)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Progress Bar */}
        {document.processingStatus !== ProcessingStatusEnum.COMPLETED && 
         document.processingStatus !== ProcessingStatusEnum.FAILED && (
          <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* Error Message */}
        {processing?.error && document.processingStatus === ProcessingStatusEnum.FAILED && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
            <div className="flex items-start">
              <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 mr-2 flex-shrink-0" />
              <div className="text-sm text-red-700">
                <strong>Processing Error:</strong>
                <div className="mt-1">{processing.error}</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Processing Stages */}
      {showDetails && (
        <div className="px-6 py-4 border-t border-gray-200">
          <h4 className="text-sm font-medium text-gray-900 mb-3">Processing Stages</h4>
          <div className="space-y-2">
            {PROCESSING_STAGES.map((stage, index) => {
              const isCompleted = index < currentStageIndex || 
                                 (index === currentStageIndex && document.processingStatus === ProcessingStatusEnum.COMPLETED);
              const isCurrent = index === currentStageIndex && 
                               document.processingStatus !== ProcessingStatusEnum.COMPLETED &&
                               document.processingStatus !== ProcessingStatusEnum.FAILED;
              const isPending = index > currentStageIndex;

              return (
                <div key={stage.stage} className="flex items-center space-x-3">
                  <div className="flex-shrink-0">
                    {isCompleted ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : isCurrent ? (
                      <RefreshCw className="w-4 h-4 text-blue-500 animate-spin" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border-2 border-gray-300" />
                    )}
                  </div>
                  <div className="flex-grow">
                    <div className={`text-sm font-medium ${
                      isCompleted ? 'text-green-700' : 
                      isCurrent ? 'text-blue-700' : 
                      'text-gray-500'
                    }`}>
                      {stage.label}
                    </div>
                    <div className="text-xs text-gray-500">
                      {stage.description}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quality Metrics */}
      {document.processingStatus === ProcessingStatusEnum.COMPLETED && 
       (document.qualityScore !== undefined || document.completenessScore !== undefined) && (
        <div className="px-6 py-4 border-t border-gray-200">
          <h4 className="text-sm font-medium text-gray-900 mb-3">Quality Metrics</h4>
          <div className="grid grid-cols-2 gap-4">
            {document.qualityScore !== undefined && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-gray-600">Overall Quality</span>
                  <span className="text-xs font-medium text-gray-900">
                    {Math.round(document.qualityScore * 100)}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${
                      document.qualityScore >= 0.8 ? 'bg-green-500' :
                      document.qualityScore >= 0.6 ? 'bg-yellow-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${document.qualityScore * 100}%` }}
                  />
                </div>
              </div>
            )}

            {document.completenessScore !== undefined && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-gray-600">Completeness</span>
                  <span className="text-xs font-medium text-gray-900">
                    {Math.round(document.completenessScore * 100)}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${
                      document.completenessScore >= 0.8 ? 'bg-green-500' :
                      document.completenessScore >= 0.6 ? 'bg-yellow-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${document.completenessScore * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      {showActions && document.processingStatus === ProcessingStatusEnum.COMPLETED && (
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">Document ready for use</span>
            <div className="flex space-x-2">
              <button className="px-3 py-1 text-xs bg-blue-600 text-white rounded-md hover:bg-blue-700 flex items-center">
                <Eye className="w-3 h-3 mr-1" />
                View
              </button>
              <button className="px-3 py-1 text-xs bg-gray-600 text-white rounded-md hover:bg-gray-700 flex items-center">
                <Download className="w-3 h-3 mr-1" />
                Download
              </button>
              <button className="px-3 py-1 text-xs bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 flex items-center">
                <Settings className="w-3 h-3 mr-1" />
                Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Processing Timeline */}
      {processing && processing.startedAt && showDetails && (
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
          <div className="text-xs text-gray-600">
            <div className="flex justify-between">
              <span>Started: {new Date(processing.startedAt).toLocaleString()}</span>
              {processing.completedAt && (
                <span>Completed: {new Date(processing.completedAt).toLocaleString()}</span>
              )}
            </div>
            {processing.completedAt && (
              <div className="mt-1 text-center">
                Total processing time: {formatDuration(processing.startedAt, processing.completedAt)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};