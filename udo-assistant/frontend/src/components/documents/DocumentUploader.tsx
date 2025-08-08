import React, { useState, useCallback, useRef } from 'react';
import {
  Upload,
  File,
  FileText,
  AlertCircle,
  CheckCircle,
  X,
  FileIcon,
  Loader2,
  Tag,
  FolderOpen
} from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { DocumentType, DocumentCategory } from '../../types/document.types';

interface UploadFile extends File {
  id: string;
  progress: number;
  status: 'pending' | 'uploading' | 'completed' | 'error';
  error?: string;
  documentId?: string;
}

interface DocumentUploaderProps {
  municipalityId: string;
  onUploadComplete?: (documents: any[]) => void;
  onUploadProgress?: (progress: { [fileId: string]: number }) => void;
  maxFiles?: number;
  maxFileSize?: number; // in bytes
  allowedTypes?: string[];
  defaultCategory?: DocumentCategory;
  defaultTags?: string[];
}

const DOCUMENT_CATEGORIES = [
  { value: DocumentCategory.ZONING, label: 'Zoning' },
  { value: DocumentCategory.SUBDIVISION, label: 'Subdivision' },
  { value: DocumentCategory.BUILDING_CODES, label: 'Building Codes' },
  { value: DocumentCategory.ENVIRONMENTAL, label: 'Environmental' },
  { value: DocumentCategory.TRANSPORTATION, label: 'Transportation' },
  { value: DocumentCategory.UTILITIES, label: 'Utilities' },
  { value: DocumentCategory.DESIGN_STANDARDS, label: 'Design Standards' },
  { value: DocumentCategory.PROCEDURES, label: 'Procedures' },
  { value: DocumentCategory.FORMS, label: 'Forms' },
  { value: DocumentCategory.GENERAL, label: 'General' }
];

const DEFAULT_ALLOWED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/html',
  'text/plain',
  'text/xml',
  'application/xml'
];

export const DocumentUploader: React.FC<DocumentUploaderProps> = ({
  municipalityId,
  onUploadComplete,
  onUploadProgress,
  maxFiles = 10,
  maxFileSize = 100 * 1024 * 1024, // 100MB
  allowedTypes = DEFAULT_ALLOWED_TYPES,
  defaultCategory = DocumentCategory.GENERAL,
  defaultTags = []
}) => {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [category, setCategory] = useState<DocumentCategory>(defaultCategory);
  const [tags, setTags] = useState<string[]>(defaultTags);
  const [newTag, setNewTag] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: any[]) => {
    setUploadError(null);

    // Handle rejected files
    if (rejectedFiles.length > 0) {
      const errors = rejectedFiles.map(({ file, errors }) => 
        `${file.name}: ${errors.map((e: any) => e.message).join(', ')}`
      ).join('\n');
      setUploadError(`Some files were rejected:\n${errors}`);
    }

    // Add accepted files
    const newFiles: UploadFile[] = acceptedFiles.map(file => ({
      ...file,
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      progress: 0,
      status: 'pending'
    }));

    setFiles(prev => {
      const combined = [...prev, ...newFiles];
      if (combined.length > maxFiles) {
        setUploadError(`Maximum ${maxFiles} files allowed. Some files were not added.`);
        return combined.slice(0, maxFiles);
      }
      return combined;
    });
  }, [maxFiles]);

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: allowedTypes.reduce((acc, type) => ({ ...acc, [type]: [] }), {}),
    maxSize: maxFileSize,
    maxFiles,
    multiple: true
  });

  const removeFile = useCallback((fileId: string) => {
    setFiles(prev => prev.filter(f => f.id !== fileId));
  }, []);

  const addTag = useCallback(() => {
    if (newTag.trim() && !tags.includes(newTag.trim())) {
      setTags(prev => [...prev, newTag.trim()]);
      setNewTag('');
    }
  }, [newTag, tags]);

  const removeTag = useCallback((tagToRemove: string) => {
    setTags(prev => prev.filter(tag => tag !== tagToRemove));
  }, []);

  const handleTagKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    }
  }, [addTag]);

  const uploadFiles = useCallback(async () => {
    if (files.length === 0 || isUploading) return;

    setIsUploading(true);
    setUploadError(null);
    abortControllerRef.current = new AbortController();

    const completedDocuments: any[] = [];
    const updatedFiles = [...files];

    try {
      for (let i = 0; i < updatedFiles.length; i++) {
        const file = updatedFiles[i];
        
        if (file.status !== 'pending') continue;

        // Update file status to uploading
        updatedFiles[i] = { ...file, status: 'uploading', progress: 0 };
        setFiles([...updatedFiles]);

        try {
          const formData = new FormData();
          formData.append('document', file);
          formData.append('municipalityId', municipalityId);
          formData.append('category', category);
          formData.append('tags', JSON.stringify(tags));

          const response = await fetch('/api/documents/upload', {
            method: 'POST',
            body: formData,
            signal: abortControllerRef.current.signal,
            // Note: In a real implementation, you'd track upload progress
            // using XMLHttpRequest or a similar approach
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Upload failed');
          }

          const result = await response.json();
          
          // Update file status to completed
          updatedFiles[i] = {
            ...file,
            status: 'completed',
            progress: 100,
            documentId: result.document.id
          };
          
          completedDocuments.push(result.document);
          
        } catch (error: any) {
          if (error.name === 'AbortError') {
            updatedFiles[i] = { ...file, status: 'pending', progress: 0 };
          } else {
            updatedFiles[i] = {
              ...file,
              status: 'error',
              progress: 0,
              error: error.message
            };
          }
        }

        setFiles([...updatedFiles]);
        
        // Emit progress update
        if (onUploadProgress) {
          const progress = updatedFiles.reduce((acc, f) => {
            acc[f.id] = f.progress;
            return acc;
          }, {} as { [fileId: string]: number });
          onUploadProgress(progress);
        }
      }

      if (completedDocuments.length > 0 && onUploadComplete) {
        onUploadComplete(completedDocuments);
      }

    } catch (error: any) {
      setUploadError(`Upload failed: ${error.message}`);
    } finally {
      setIsUploading(false);
      abortControllerRef.current = null;
    }
  }, [files, isUploading, municipalityId, category, tags, onUploadComplete, onUploadProgress]);

  const cancelUpload = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsUploading(false);
      
      // Reset uploading files to pending
      setFiles(prev => prev.map(file => 
        file.status === 'uploading' 
          ? { ...file, status: 'pending', progress: 0 }
          : file
      ));
    }
  }, []);

  const clearCompleted = useCallback(() => {
    setFiles(prev => prev.filter(f => f.status !== 'completed'));
  }, []);

  const clearAll = useCallback(() => {
    if (!isUploading) {
      setFiles([]);
      setUploadError(null);
    }
  }, [isUploading]);

  const getFileIcon = (file: File) => {
    const type = file.type;
    if (type === 'application/pdf') return <FileText className="w-6 h-6 text-red-500" />;
    if (type.includes('word')) return <FileText className="w-6 h-6 text-blue-500" />;
    if (type.includes('html')) return <FileIcon className="w-6 h-6 text-orange-500" />;
    return <File className="w-6 h-6 text-gray-500" />;
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getStatusIcon = (status: UploadFile['status']) => {
    switch (status) {
      case 'uploading':
        return <Loader2 className="w-4 h-4 animate-spin text-blue-500" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      default:
        return <Upload className="w-4 h-4 text-gray-400" />;
    }
  };

  const completedCount = files.filter(f => f.status === 'completed').length;
  const errorCount = files.filter(f => f.status === 'error').length;
  const pendingCount = files.filter(f => f.status === 'pending').length;

  return (
    <div className="w-full max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Upload Documents</h2>
        <p className="text-gray-600">
          Upload UDO, Design Manual, and other municipal documents for processing and indexing.
        </p>
      </div>

      {/* Upload Configuration */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-2">
            Document Category
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {DOCUMENT_CATEGORIES.map(cat => (
              <option key={cat.value} value={cat.value}>{cat.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="tags" className="block text-sm font-medium text-gray-700 mb-2">
            Tags
          </label>
          <div className="flex flex-wrap gap-2 mb-2">
            {tags.map(tag => (
              <span
                key={tag}
                className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
              >
                <Tag className="w-3 h-3 mr-1" />
                {tag}
                <button
                  onClick={() => removeTag(tag)}
                  className="ml-1 text-blue-600 hover:text-blue-800"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <input
            type="text"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyPress={handleTagKeyPress}
            placeholder="Add tag and press Enter"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
          ${isDragActive && !isDragReject ? 'border-blue-500 bg-blue-50' : ''}
          ${isDragReject ? 'border-red-500 bg-red-50' : ''}
          ${!isDragActive ? 'border-gray-300 hover:border-gray-400' : ''}
        `}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center">
          <FolderOpen className="w-12 h-12 text-gray-400 mb-4" />
          {isDragActive ? (
            isDragReject ? (
              <p className="text-red-600">Some files are not supported</p>
            ) : (
              <p className="text-blue-600">Drop the files here...</p>
            )
          ) : (
            <>
              <p className="text-lg font-medium text-gray-900 mb-2">
                Drop files here, or click to browse
              </p>
              <p className="text-sm text-gray-500">
                Support for PDF, Word, HTML, and text files up to {formatFileSize(maxFileSize)}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Maximum {maxFiles} files
              </p>
            </>
          )}
        </div>
      </div>

      {/* Error Display */}
      {uploadError && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
          <div className="flex">
            <AlertCircle className="w-5 h-5 text-red-400 mr-2 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-red-700 whitespace-pre-line">
              {uploadError}
            </div>
          </div>
        </div>
      )}

      {/* File List */}
      {files.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-gray-900">
              Files ({files.length})
            </h3>
            <div className="flex gap-2">
              {completedCount > 0 && (
                <button
                  onClick={clearCompleted}
                  className="px-3 py-1 text-sm text-green-600 hover:text-green-800"
                >
                  Clear Completed ({completedCount})
                </button>
              )}
              <button
                onClick={clearAll}
                disabled={isUploading}
                className="px-3 py-1 text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {files.map(file => (
              <div
                key={file.id}
                className="flex items-center p-3 bg-gray-50 rounded-lg border"
              >
                <div className="flex-shrink-0 mr-3">
                  {getFileIcon(file)}
                </div>
                
                <div className="flex-grow min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {file.name}
                    </p>
                    <div className="flex items-center ml-2">
                      {getStatusIcon(file.status)}
                    </div>
                  </div>
                  
                  <div className="flex items-center text-xs text-gray-500 mt-1">
                    <span>{formatFileSize(file.size)}</span>
                    {file.status === 'uploading' && (
                      <span className="ml-2">• {file.progress}%</span>
                    )}
                    {file.status === 'completed' && file.documentId && (
                      <span className="ml-2 text-green-600">• Uploaded</span>
                    )}
                    {file.status === 'error' && file.error && (
                      <span className="ml-2 text-red-600">• {file.error}</span>
                    )}
                  </div>

                  {/* Progress bar */}
                  {file.status === 'uploading' && (
                    <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2">
                      <div
                        className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                        style={{ width: `${file.progress}%` }}
                      />
                    </div>
                  )}
                </div>

                <button
                  onClick={() => removeFile(file.id)}
                  disabled={file.status === 'uploading'}
                  className="ml-3 text-gray-400 hover:text-red-500 disabled:opacity-50 disabled:hover:text-gray-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Status Summary */}
          {(completedCount > 0 || errorCount > 0 || isUploading) && (
            <div className="mt-4 p-3 bg-gray-50 rounded-lg">
              <div className="flex items-center justify-between text-sm">
                <div className="space-x-4">
                  {completedCount > 0 && (
                    <span className="text-green-600">
                      ✓ {completedCount} completed
                    </span>
                  )}
                  {errorCount > 0 && (
                    <span className="text-red-600">
                      ✗ {errorCount} failed
                    </span>
                  )}
                  {pendingCount > 0 && (
                    <span className="text-gray-600">
                      ⏳ {pendingCount} pending
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Upload Controls */}
          <div className="mt-4 flex justify-between">
            <div />
            <div className="flex gap-2">
              {isUploading && (
                <button
                  onClick={cancelUpload}
                  className="px-4 py-2 text-sm font-medium text-red-600 bg-white border border-red-300 rounded-md hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                >
                  Cancel Upload
                </button>
              )}
              <button
                onClick={uploadFiles}
                disabled={isUploading || pendingCount === 0}
                className="px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 flex items-center"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Upload {pendingCount} File{pendingCount !== 1 ? 's' : ''}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};