/**
 * @file Mongoose schema persisting a user's attached CV/resume text and extracted skill analysis
 * for personalized interview preparation inside MiniAI.
 */
const mongoose = require('mongoose');

const userResumeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, default: '' },
    fileSize: { type: Number, default: 0 },
    rawText: { type: String, required: true },
    analysis: {
      skills: { type: [String], default: [] },
      roleHint: { type: String, default: 'Software Developer' },
      experienceYears: { type: String, default: 'Fresher / Entry-Level' },
      projects: { type: [String], default: [] },
      education: { type: [String], default: [] },
      sections: {
        hasSummary: { type: Boolean, default: false },
        hasSkills: { type: Boolean, default: false },
        hasProjects: { type: Boolean, default: false },
        hasExperience: { type: Boolean, default: false },
        hasEducation: { type: Boolean, default: false },
        hasMetrics: { type: Boolean, default: false },
      },
      atsScore: { type: Number, default: 0 },
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
    },
    uploadedAt: { type: Number, required: true, default: () => Date.now() },
  },
  { versionKey: false }
);

module.exports = mongoose.model('UserResume', userResumeSchema);
