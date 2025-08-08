import { Schema, model, Document as MongoDocument } from 'mongoose';
import { IDocument, DocumentStatus, DocumentMetadata, DocumentChunk } from '@/types';

interface IDocumentDocument extends IDocument, MongoDocument {}

const documentChunkSchema = new Schema<DocumentChunk>({
  id: {
    type: String,
    required: true
  },
  content: {
    type: String,
    required: true,
    maxlength: [10000, 'Chunk content cannot exceed 10000 characters']
  },
  startPage: {
    type: Number,
    min: 1
  },
  endPage: {
    type: Number,
    min: 1
  },
  embedding: [{
    type: Number
  }],
  metadata: {
    type: Schema.Types.Mixed,
    default: {}
  }
}, { _id: false });

const documentMetadataSchema = new Schema<DocumentMetadata>({
  title: {
    type: String,
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  author: {
    type: String,
    trim: true,
    maxlength: [100, 'Author cannot exceed 100 characters']
  },
  subject: {
    type: String,
    trim: true,
    maxlength: [200, 'Subject cannot exceed 200 characters']
  },
  keywords: [{
    type: String,
    trim: true,
    maxlength: [50, 'Keyword cannot exceed 50 characters']
  }],
  pageCount: {
    type: Number,
    min: [0, 'Page count cannot be negative']
  },
  language: {
    type: String,
    trim: true,
    maxlength: [10, 'Language code cannot exceed 10 characters']
  },
  category: {
    type: String,
    trim: true,
    maxlength: [50, 'Category cannot exceed 50 characters']
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [30, 'Tag cannot exceed 30 characters']
  }]
}, { _id: false });

const documentSchema = new Schema<IDocumentDocument>({
  filename: {
    type: String,
    required: [true, 'Filename is required'],
    trim: true,
    maxlength: [255, 'Filename cannot exceed 255 characters']
  },
  originalName: {
    type: String,
    required: [true, 'Original name is required'],
    trim: true,
    maxlength: [255, 'Original name cannot exceed 255 characters']
  },
  contentType: {
    type: String,
    required: [true, 'Content type is required'],
    enum: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/html'
    ]
  },
  size: {
    type: Number,
    required: [true, 'File size is required'],
    min: [1, 'File size must be greater than 0'],
    max: [100 * 1024 * 1024, 'File size cannot exceed 100MB']
  },
  municipalityId: {
    type: Schema.Types.ObjectId,
    ref: 'Municipality',
    required: [true, 'Municipality ID is required']
  },
  uploadedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Uploaded by user ID is required']
  },
  azureBlobUrl: {
    type: String,
    required: [true, 'Azure blob URL is required'],
    trim: true
  },
  searchIndexId: {
    type: String,
    trim: true
  },
  processingStatus: {
    type: String,
    enum: Object.values(DocumentStatus),
    default: DocumentStatus.UPLOADED,
    required: true
  },
  extractedText: {
    type: String,
    maxlength: [1000000, 'Extracted text cannot exceed 1MB']
  },
  metadata: {
    type: documentMetadataSchema,
    default: {}
  },
  chunks: [documentChunkSchema],
  // Processing details
  processingDetails: {
    startedAt: Date,
    completedAt: Date,
    error: {
      type: String,
      maxlength: [1000, 'Error message cannot exceed 1000 characters']
    },
    retryCount: {
      type: Number,
      default: 0,
      min: 0,
      max: 3
    }
  },
  // Search optimization
  searchVector: [{
    type: Number
  }],
  searchKeywords: [{
    type: String,
    trim: true
  }],
  // Access control
  isPublic: {
    type: Boolean,
    default: false
  },
  accessLevel: {
    type: String,
    enum: ['public', 'municipality', 'restricted'],
    default: 'municipality'
  },
  // Analytics
  analytics: {
    viewCount: {
      type: Number,
      default: 0,
      min: 0
    },
    downloadCount: {
      type: Number,
      default: 0,
      min: 0
    },
    searchCount: {
      type: Number,
      default: 0,
      min: 0
    },
    lastAccessed: Date
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes
documentSchema.index({ municipalityId: 1 });
documentSchema.index({ uploadedBy: 1 });
documentSchema.index({ processingStatus: 1 });
documentSchema.index({ createdAt: -1 });
documentSchema.index({ filename: 1 });
documentSchema.index({ contentType: 1 });
documentSchema.index({ isPublic: 1 });
documentSchema.index({ accessLevel: 1 });

// Compound indexes
documentSchema.index({ municipalityId: 1, processingStatus: 1 });
documentSchema.index({ municipalityId: 1, createdAt: -1 });
documentSchema.index({ processingStatus: 1, createdAt: 1 });

// Text index for search
documentSchema.index({
  filename: 'text',
  originalName: 'text',
  'metadata.title': 'text',
  'metadata.author': 'text',
  'metadata.subject': 'text',
  'metadata.keywords': 'text',
  extractedText: 'text'
});

// Sparse indexes
documentSchema.index({ searchIndexId: 1 }, { sparse: true });
documentSchema.index({ 'processingDetails.completedAt': -1 }, { sparse: true });

// Virtual for file extension
documentSchema.virtual('fileExtension').get(function() {
  return this.originalName.split('.').pop()?.toLowerCase();
});

// Virtual for processing duration
documentSchema.virtual('processingDuration').get(function() {
  if (this.processingDetails?.startedAt && this.processingDetails?.completedAt) {
    return this.processingDetails.completedAt.getTime() - this.processingDetails.startedAt.getTime();
  }
  return null;
});

// Virtual for size in MB
documentSchema.virtual('sizeInMB').get(function() {
  return Math.round((this.size / (1024 * 1024)) * 100) / 100;
});

// Instance method to start processing
documentSchema.methods.startProcessing = function() {
  this.processingStatus = DocumentStatus.PROCESSING;
  this.processingDetails = {
    ...this.processingDetails,
    startedAt: new Date()
  };
  return this.save();
};

// Instance method to complete processing
documentSchema.methods.completeProcessing = function(extractedText?: string, chunks?: DocumentChunk[]) {
  this.processingStatus = DocumentStatus.PROCESSED;
  this.processingDetails = {
    ...this.processingDetails,
    completedAt: new Date()
  };
  
  if (extractedText) {
    this.extractedText = extractedText;
  }
  
  if (chunks) {
    this.chunks = chunks;
  }
  
  return this.save();
};

// Instance method to mark as indexed
documentSchema.methods.markAsIndexed = function(searchIndexId: string) {
  this.processingStatus = DocumentStatus.INDEXED;
  this.searchIndexId = searchIndexId;
  return this.save();
};

// Instance method to mark as failed
documentSchema.methods.markAsFailed = function(error: string) {
  this.processingStatus = DocumentStatus.FAILED;
  this.processingDetails = {
    ...this.processingDetails,
    completedAt: new Date(),
    error: error.substring(0, 1000) // Limit error length
  };
  return this.save();
};

// Instance method to increment analytics
documentSchema.methods.incrementAnalytics = function(type: 'view' | 'download' | 'search') {
  const updates: any = {
    'analytics.lastAccessed': new Date()
  };
  
  switch (type) {
    case 'view':
      updates['analytics.viewCount'] = (this.analytics?.viewCount || 0) + 1;
      break;
    case 'download':
      updates['analytics.downloadCount'] = (this.analytics?.downloadCount || 0) + 1;
      break;
    case 'search':
      updates['analytics.searchCount'] = (this.analytics?.searchCount || 0) + 1;
      break;
  }
  
  return this.updateOne(updates);
};

// Static method to find by municipality
documentSchema.statics.findByMunicipality = function(municipalityId: string) {
  return this.find({ municipalityId }).populate('uploadedBy', 'firstName lastName email');
};

// Static method to find processed documents
documentSchema.statics.findProcessed = function() {
  return this.find({ processingStatus: DocumentStatus.PROCESSED });
};

// Static method to find failed documents
documentSchema.statics.findFailed = function() {
  return this.find({ processingStatus: DocumentStatus.FAILED });
};

// Static method to get processing statistics
documentSchema.statics.getProcessingStats = async function() {
  return this.aggregate([
    {
      $group: {
        _id: '$processingStatus',
        count: { $sum: 1 },
        totalSize: { $sum: '$size' },
        avgSize: { $avg: '$size' }
      }
    }
  ]);
};

// Static method to search documents
documentSchema.statics.searchDocuments = function(query: string, filters: any = {}) {
  const searchQuery: any = {
    $text: { $search: query },
    ...filters
  };
  
  return this.find(searchQuery, { score: { $meta: 'textScore' } })
    .populate('municipalityId', 'name code')
    .populate('uploadedBy', 'firstName lastName')
    .sort({ score: { $meta: 'textScore' } });
};

const Document = model<IDocumentDocument>('Document', documentSchema);

export default Document;
export { IDocumentDocument };
