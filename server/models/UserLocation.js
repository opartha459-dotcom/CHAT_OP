const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema(
  {
    country: { type: String, default: '' },
    state: { type: String, default: '' },
    district: { type: String, default: '' },
    city: { type: String, default: '' },
    area: { type: String, default: '' },
    pinCode: { type: String, default: '' },
    details: { type: String, default: '' }
  },
  { _id: false }
);

const userLocationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    residentialAddress: { type: addressSchema, default: () => ({}) },
    alternativeAddress: { type: addressSchema, default: () => ({}) },
    hasResidential: { type: Boolean, default: false },
    hasAlternative: { type: Boolean, default: false },
    selectedMatchLocation: {
      type: String,
      enum: ['residential', 'alternative'],
      default: 'residential'
    },
    friendMatchEnabled: { type: Boolean, default: true },
    locationConsent: { type: Boolean, default: false }
  },
  { timestamps: true }
);

userLocationSchema.index({ locationConsent: 1, friendMatchEnabled: 1, 'residentialAddress.country': 1, 'residentialAddress.state': 1, 'residentialAddress.city': 1 });
userLocationSchema.index({ locationConsent: 1, friendMatchEnabled: 1, 'alternativeAddress.country': 1, 'alternativeAddress.state': 1, 'alternativeAddress.city': 1 });

module.exports = mongoose.model('UserLocation', userLocationSchema);
