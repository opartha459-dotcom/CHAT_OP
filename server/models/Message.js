const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    content: {
      type: String,
      default: ''
    },
    isEncrypted: {
      type: Boolean,
      default: false
    },
    encryptionMetadata: {
      iv: { type: String, default: '' },
      senderKeyId: { type: String, default: '' },
      algorithm: { type: String, default: 'AES-GCM' }
    },
    messageType: {
      type: String,
      enum: ['text', 'image', 'video', 'file', 'audio', 'system', 'call', 'poll'],
      default: 'text'
    },
    isPinned: {
      type: Boolean,
      default: false
    },
    poll: {
      question: { type: String, default: '' },
      options: [
        {
          text: { type: String, required: true },
          votes: [
            {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'User'
            }
          ]
        }
      ],
      allowsMultiple: { type: Boolean, default: false },
      isAnonymous: { type: Boolean, default: false },
      expiresAt: { type: Date },
      isClosed: { type: Boolean, default: false }
    },
    callMetadata: {
      callId: { type: String, default: '' },
      callType: { type: String, enum: ['audio', 'video'], default: 'audio' },
      status: {
        type: String,
        enum: ['completed', 'missed', 'rejected', 'busy', 'cancelled'],
        default: 'completed'
      },
      duration: { type: Number, default: 0 } // in seconds
    },
    fileUrl: {
      type: String,
      default: ''
    },
    fileName: {
      type: String,
      default: ''
    },
    fileSize: {
      type: Number,
      default: 0
    },
    fileMimeType: {
      type: String,
      default: ''
    },
    // Optional metadata when 2+ images are packed into a single grid/sprite upload
    spriteGrid: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message'
    },
    storyReply: {
      statusId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Status'
      },
      storyText: { type: String, default: '' },
      storyMediaUrl: { type: String, default: '' },
      storyType: { type: String, default: 'text' },
      authorName: { type: String, default: '' },
      isAdminStory: { type: Boolean, default: false }
    },
    adminResponder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    isOfficialResponse: {
      type: Boolean,
      default: false
    },
    forwardFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message'
    },
    reactions: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true
        },
        emoji: {
          type: String,
          required: true
        },
        createdAt: {
          type: Date,
          default: Date.now
        }
      }
    ],
    readBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        readAt: {
          type: Date,
          default: Date.now
        }
      }
    ],
    deliveredTo: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        deliveredAt: {
          type: Date,
          default: Date.now
        }
      }
    ],
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: {
      type: Date
    },
    isDeletedForEveryone: {
      type: Boolean,
      default: false
    },
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    scheduledDeleteAt: {
      type: Date,
      default: null,
      index: true
    },
    scheduledDeleteType: {
      type: String,
      enum: ['forMe', 'forEveryone', null],
      default: null
    },
    scheduledDeleteBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    mentions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ]
  },
  {
    timestamps: true
  }
);

messageSchema.index({ conversation: 1, createdAt: -1 });

const Message = mongoose.model('Message', messageSchema);
module.exports = Message;
