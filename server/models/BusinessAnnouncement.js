const mongoose = require('mongoose');

const businessAnnouncementSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },
    imageUrl: {
      type: String,
      default: ''
    },
    category: {
      type: String,
      enum: ['notice', 'promotion', 'update', 'offer'],
      default: 'notice'
    },
    isPinned: {
      type: Boolean,
      default: false
    },
    notifyCustomers: {
      type: Boolean,
      default: false
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

businessAnnouncementSchema.index({ business: 1, isPinned: -1, createdAt: -1 });

module.exports = mongoose.model('BusinessAnnouncement', businessAnnouncementSchema);
