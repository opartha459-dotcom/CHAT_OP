const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['private', 'group'],
      required: true,
      default: 'private'
    },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      }
    ],
    groupDetails: {
      name: {
        type: String,
        trim: true,
        maxlength: [60, 'Group name cannot exceed 60 characters']
      },
      description: {
        type: String,
        trim: true,
        maxlength: [300, 'Description cannot exceed 300 characters'],
        default: ''
      },
      avatar: {
        type: String,
        default: ''
      },
      owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      admins: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        }
      ],
      inviteCode: {
        type: String,
        sparse: true
      },
      inviteExpiresAt: {
        type: Date
      },
      onlyAdminsCanMessage: {
        type: Boolean,
        default: false
      },
      onlyAdminsCanAddMembers: {
        type: Boolean,
        default: false
      },
      customRoles: [
        {
          name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 30
          },
          tag: {
            type: String,
            trim: true,
            maxlength: 24,
            default: ''
          },
          color: {
            type: String,
            trim: true,
            default: '#6366f1'
          },
          permissions: {
            editGroup: { type: Boolean, default: false },
            addMembers: { type: Boolean, default: false },
            removeMembers: { type: Boolean, default: false },
            manageInvite: { type: Boolean, default: false },
            manageRoles: { type: Boolean, default: false },
            deleteMessages: { type: Boolean, default: false },
            pinMessages: { type: Boolean, default: false },
            createStories: { type: Boolean, default: false }
          }
        }
      ],
      memberRoles: {
        type: Map,
        of: String,
        default: {}
      },
      memberTags: {
        type: Map,
        of: String,
        default: {}
      }
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message'
    },
    isEncrypted: {
      type: Boolean,
      default: true
    },
    isOfficial: {
      type: Boolean,
      default: false,
      index: true
    },
    pinnedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    pinnedMessages: [
      {
        message: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Message',
          required: true
        },
        pinnedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true
        },
        pinnedAt: {
          type: Date,
          default: Date.now
        },
        expiresAt: {
          type: Date
        }
      }
    ],
    archivedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    mutedBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        until: {
          type: Date
        }
      }
    ],
    unreadCounts: {
      type: Map,
      of: Number,
      default: {}
    },
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

conversationSchema.index({ participants: 1 });
conversationSchema.index({ updatedAt: -1 });

const Conversation = mongoose.model('Conversation', conversationSchema);
module.exports = Conversation;
