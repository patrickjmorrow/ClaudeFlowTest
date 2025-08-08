import { Schema, model, Document } from 'mongoose';
import { IMunicipality, MunicipalityStatus } from '@/types';

interface IMunicipalityDocument extends IMunicipality, Document {}

const municipalitySchema = new Schema<IMunicipalityDocument>({
  name: {
    type: String,
    required: [true, 'Municipality name is required'],
    trim: true,
    minlength: [2, 'Municipality name must be at least 2 characters long'],
    maxlength: [100, 'Municipality name cannot exceed 100 characters']
  },
  code: {
    type: String,
    required: [true, 'Municipality code is required'],
    unique: true,
    uppercase: true,
    trim: true,
    minlength: [2, 'Municipality code must be at least 2 characters long'],
    maxlength: [10, 'Municipality code cannot exceed 10 characters'],
    match: [/^[A-Z0-9]+$/, 'Municipality code can only contain letters and numbers']
  },
  region: {
    type: String,
    required: [true, 'Region is required'],
    trim: true,
    minlength: [2, 'Region must be at least 2 characters long'],
    maxlength: [50, 'Region cannot exceed 50 characters']
  },
  population: {
    type: Number,
    min: [0, 'Population cannot be negative']
  },
  website: {
    type: String,
    trim: true,
    match: [/^https?:\/\/.+/, 'Please provide a valid URL']
  },
  contactEmail: {
    type: String,
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email']
  },
  contactPhone: {
    type: String,
    trim: true,
    match: [/^[\+]?[1-9]?[0-9]{7,15}$/, 'Please provide a valid phone number']
  },
  status: {
    type: String,
    enum: Object.values(MunicipalityStatus),
    default: MunicipalityStatus.PENDING,
    required: true
  },
  requestedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  approvedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  requestedAt: {
    type: Date,
    default: Date.now,
    required: true
  },
  approvedAt: {
    type: Date
  },
  rejectionReason: {
    type: String,
    trim: true,
    maxlength: [500, 'Rejection reason cannot exceed 500 characters']
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [1000, 'Notes cannot exceed 1000 characters']
  },
  // Statistics
  stats: {
    totalDocuments: {
      type: Number,
      default: 0,
      min: 0
    },
    totalUsers: {
      type: Number,
      default: 0,
      min: 0
    },
    lastDocumentUpload: {
      type: Date
    },
    totalSearches: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  // Configuration
  config: {
    allowPublicSearch: {
      type: Boolean,
      default: false
    },
    maxDocumentSize: {
      type: Number,
      default: 50 * 1024 * 1024, // 50MB
      min: 1024 * 1024 // 1MB
    },
    allowedFileTypes: [{
      type: String,
      enum: ['pdf', 'doc', 'docx', 'txt', 'html']
    }],
    searchFilters: {
      categories: [String],
      tags: [String]
    }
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
municipalitySchema.index({ code: 1 }, { unique: true });
municipalitySchema.index({ status: 1 });
municipalitySchema.index({ region: 1 });
municipalitySchema.index({ name: 1 });
municipalitySchema.index({ requestedAt: -1 });
municipalitySchema.index({ approvedAt: -1 });

// Text index for search
municipalitySchema.index({
  name: 'text',
  region: 'text',
  code: 'text'
});

// Virtual for approved status check
municipalitySchema.virtual('isApproved').get(function() {
  return this.status === MunicipalityStatus.APPROVED;
});

// Virtual for pending status check
municipalitySchema.virtual('isPending').get(function() {
  return this.status === MunicipalityStatus.PENDING;
});

// Pre-save middleware to set approval timestamp
municipalitySchema.pre('save', function(next) {
  if (this.isModified('status')) {
    if (this.status === MunicipalityStatus.APPROVED && !this.approvedAt) {
      this.approvedAt = new Date();
    }
  }
  next();
});

// Instance method to approve municipality
municipalitySchema.methods.approve = function(approvedBy: string) {
  this.status = MunicipalityStatus.APPROVED;
  this.approvedBy = approvedBy;
  this.approvedAt = new Date();
  this.rejectionReason = undefined;
  return this.save();
};

// Instance method to reject municipality
municipalitySchema.methods.reject = function(rejectedBy: string, reason?: string) {
  this.status = MunicipalityStatus.REJECTED;
  this.approvedBy = rejectedBy;
  this.approvedAt = new Date();
  if (reason) {
    this.rejectionReason = reason;
  }
  return this.save();
};

// Instance method to suspend municipality
municipalitySchema.methods.suspend = function(suspendedBy: string, reason?: string) {
  this.status = MunicipalityStatus.SUSPENDED;
  this.approvedBy = suspendedBy;
  this.approvedAt = new Date();
  if (reason) {
    this.rejectionReason = reason;
  }
  return this.save();
};

// Instance method to update stats
municipalitySchema.methods.updateStats = function(statType: string, increment: number = 1) {
  const updates: any = {};
  
  switch (statType) {
    case 'documents':
      updates['stats.totalDocuments'] = this.stats.totalDocuments + increment;
      updates['stats.lastDocumentUpload'] = new Date();
      break;
    case 'users':
      updates['stats.totalUsers'] = this.stats.totalUsers + increment;
      break;
    case 'searches':
      updates['stats.totalSearches'] = this.stats.totalSearches + increment;
      break;
  }
  
  return this.updateOne(updates);
};

// Static method to find by code
municipalitySchema.statics.findByCode = function(code: string) {
  return this.findOne({ code: code.toUpperCase() });
};

// Static method to find approved municipalities
municipalitySchema.statics.findApproved = function() {
  return this.find({ status: MunicipalityStatus.APPROVED });
};

// Static method to find pending municipalities
municipalitySchema.statics.findPending = function() {
  return this.find({ status: MunicipalityStatus.PENDING }).sort({ requestedAt: 1 });
};

// Static method to search municipalities
municipalitySchema.statics.search = function(query: string, filters: any = {}) {
  const searchQuery: any = {
    $text: { $search: query },
    ...filters
  };
  
  return this.find(searchQuery, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } });
};

// Static method to check if code exists
municipalitySchema.statics.codeExists = async function(code: string, excludeId?: string) {
  const query: any = { code: code.toUpperCase() };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  
  const municipality = await this.findOne(query);
  return !!municipality;
};

const Municipality = model<IMunicipalityDocument>('Municipality', municipalitySchema);

export default Municipality;
export { IMunicipalityDocument };
