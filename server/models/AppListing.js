const mongoose = require('mongoose');

const appReactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, required: true, trim: true }
  },
  { _id: false }
);

const appCommentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, default: '' },
    displayName: { type: String, default: '' },
    avatar: { type: String, default: '' },
    text: { type: String, required: true, trim: true, maxlength: 500 },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const appBugReportSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, default: '' },
    displayName: { type: String, default: '' },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open'
    },
    developerNote: { type: String, default: '', trim: true, maxlength: 500 },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const appListingSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    about: { type: String, default: '', trim: true },
    features: [{ type: String, trim: true }],
    iconUrl: { type: String, default: '' },
    bannerUrl: { type: String, default: '' },
    videoUrl: { type: String, default: '' },
    category: { type: String, default: 'General', trim: true },
    applicationUrl: { type: String, required: true, trim: true },
    isEnabled: { type: Boolean, default: true, index: true },
    isFeatured: { type: Boolean, default: false },
    displayOrder: { type: Number, default: 0, index: true },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved',
      index: true
    },
    approvalNote: { type: String, default: '', trim: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reactions: [appReactionSchema],
    comments: [appCommentSchema],
    bugReports: [appBugReportSchema]
  },
  { timestamps: true }
);

appListingSchema.index({ isEnabled: 1, displayOrder: 1 });

module.exports = mongoose.model('AppListing', appListingSchema);
