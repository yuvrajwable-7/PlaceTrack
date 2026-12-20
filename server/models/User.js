const mongoose = require('mongoose');

function removePasswordHash(doc, result) {
  delete result.passwordHash;
  return result;
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      match: [
        /^\$2[aby]\$(?:0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/,
        'Invalid bcrypt hash.',
      ],
    },
  },
  {
    timestamps: true,
    toJSON: { transform: removePasswordHash },
    toObject: { transform: removePasswordHash },
  }
);

module.exports = mongoose.model('User', userSchema);
