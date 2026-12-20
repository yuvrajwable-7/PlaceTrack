const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    company: { type: String, required: true, trim: true },
    position: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Applied', 'Assessment', 'Interview', 'Selected', 'Rejected'],
      default: 'Applied',
      required: true,
    },
    appliedAt: Date,
    deadline: Date,
    assessmentDate: Date,
    interviewDate: Date,
    applicationLink: {
      type: String,
      trim: true,
      validate: {
        validator(value) {
          if (!value) return true;
          try {
            const url = new URL(value);
            return ['http:', 'https:'].includes(url.protocol);
          } catch {
            return false;
          }
        },
        message: 'Enter an HTTP or HTTPS application link.',
      },
    },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

jobApplicationSchema.index({ userId: 1, status: 1 });
jobApplicationSchema.index({ userId: 1, deadline: 1 });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);
