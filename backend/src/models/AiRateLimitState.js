import mongoose from 'mongoose';

const aiRateLimitStateSchema = new mongoose.Schema(
  {
    limiterKey: {
      type: String,
      required: true,
      unique: true,
      default: 'GLOBAL_VERTEX_AI_LIMITER',
    },
    windowStartMs: {
      type: Number,
      required: true,
      default: () => Date.now(),
    },
    windowRequestCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    activeWorkers: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    lastDispatchedAtMs: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export const AiRateLimitState = mongoose.model('AiRateLimitState', aiRateLimitStateSchema);
