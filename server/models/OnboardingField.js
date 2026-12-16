const mongoose = require('mongoose');

const onboardingFieldSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    label: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    placeholder: {
      type: String,
      default: '',
      trim: true
    },
    fieldType: {
      type: String,
      enum: ['text', 'number', 'email', 'phone', 'dropdown', 'multiselect', 'date', 'checkbox', 'file'],
      default: 'text'
    },
    options: {
      type: [String],
      default: []
    },
    defaultValue: {
      type: mongoose.Schema.Types.Mixed,
      default: ''
    },
    validation: {
      minLength: { type: Number, default: null },
      maxLength: { type: Number, default: null },
      min: { type: Number, default: null },
      max: { type: Number, default: null },
      pattern: { type: String, default: '' }
    },
    displayOrder: {
      type: Number,
      default: 0,
      index: true
    },
    step: {
      type: Number,
      default: 1,
      min: 1
    },
    enabled: {
      type: Boolean,
      default: true,
      index: true
    },
    visible: {
      type: Boolean,
      default: true
    },
    required: {
      type: Boolean,
      default: false
    },
    applicableBusinessTypes: {
      type: [String],
      default: []
    },
    applicableModules: {
      type: [String],
      default: []
    },
    applicableRoles: {
      type: [String],
      default: []
    },
    applicableUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('OnboardingField', onboardingFieldSchema);
