import mongoose from 'mongoose';
import { AiRateLimitState } from '../models/AiRateLimitState.js';

const LIMITER_KEY = 'GLOBAL_VERTEX_AI_LIMITER';
const WINDOW_MS = 60_000;

const localQueue = [];
let localActiveCount = 0;
let localDispatchTimer = null;
const localWindowTimestamps = [];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pruneLocalWindow(now) {
  while (localWindowTimestamps.length > 0 && now - localWindowTimestamps[0] >= WINDOW_MS) {
    localWindowTimestamps.shift();
  }
}

async function tryAcquireDistributedSlot({ maxConcurrency, requestsPerMinute }) {
  if (mongoose.connection.readyState !== 1) {
    return { acquired: true, waitMs: 0 };
  }

  const now = Date.now();

  await AiRateLimitState.updateOne(
    { limiterKey: LIMITER_KEY },
    {
      $setOnInsert: {
        limiterKey: LIMITER_KEY,
        windowStartMs: now,
        windowRequestCount: 0,
        activeWorkers: 0,
        lastDispatchedAtMs: 0,
      },
    },
    { upsert: true }
  );

  // Reset expired 60s window atomically if needed
  await AiRateLimitState.updateOne(
    {
      limiterKey: LIMITER_KEY,
      windowStartMs: { $lte: now - WINDOW_MS },
    },
    {
      $set: {
        windowStartMs: now,
        windowRequestCount: 0,
      },
    }
  );

  const acquiredDoc = await AiRateLimitState.findOneAndUpdate(
    {
      limiterKey: LIMITER_KEY,
      activeWorkers: { $lt: maxConcurrency },
      windowRequestCount: { $lt: requestsPerMinute },
    },
    {
      $inc: {
        activeWorkers: 1,
        windowRequestCount: 1,
      },
      $set: {
        lastDispatchedAtMs: now,
      },
    },
    { new: true }
  ).lean();

  if (acquiredDoc) {
    return { acquired: true, waitMs: 0 };
  }

  const state = await AiRateLimitState.findOne({ limiterKey: LIMITER_KEY }).lean();
  if (!state) return { acquired: false, waitMs: 250 };

  if (state.windowRequestCount >= requestsPerMinute) {
    const remainingWindow = Math.max(150, WINDOW_MS - (now - state.windowStartMs));
    return { acquired: false, waitMs: Math.min(remainingWindow, 5000) };
  }

  return { acquired: false, waitMs: 150 };
}

async function releaseDistributedSlot() {
  if (mongoose.connection.readyState !== 1) return;
  await AiRateLimitState.updateOne(
    { limiterKey: LIMITER_KEY, activeWorkers: { $gt: 0 } },
    { $inc: { activeWorkers: -1 } }
  ).catch(() => {});
}

function scheduleDrain(delayMs) {
  if (localDispatchTimer) return;
  localDispatchTimer = setTimeout(() => {
    localDispatchTimer = null;
    drainLocalQueue();
  }, Math.max(25, delayMs));
}

function drainLocalQueue() {
  while (localQueue.length > 0) {
    const next = localQueue[0];
    const now = Date.now();
    pruneLocalWindow(now);

    if (localActiveCount >= next.maxConcurrency) {
      return;
    }

    if (localWindowTimestamps.length >= next.requestsPerMinute) {
      const oldest = localWindowTimestamps[0];
      const waitMs = Math.max(50, WINDOW_MS - (now - oldest));
      scheduleDrain(waitMs);
      return;
    }

    localQueue.shift();
    localActiveCount += 1;
    localWindowTimestamps.push(now);

    (async () => {
      let distributedAcquired = false;
      try {
        while (!distributedAcquired) {
          const slot = await tryAcquireDistributedSlot({
            maxConcurrency: next.maxConcurrency,
            requestsPerMinute: next.requestsPerMinute,
          });
          if (slot.acquired) {
            distributedAcquired = true;
          } else {
            await sleep(slot.waitMs);
          }
        }

        const result = await next.task();
        next.resolve(result);
      } catch (err) {
        next.reject(err);
      } finally {
        if (distributedAcquired) {
          await releaseDistributedSlot();
        }
        localActiveCount = Math.max(0, localActiveCount - 1);
        drainLocalQueue();
      }
    })();
  }
}

export function enqueueVertexAiRequest({
  maxConcurrency = 1,
  requestsPerMinute = 10,
  task,
}) {
  const safeConcurrency = Math.max(1, Math.min(5, Number(maxConcurrency) || 1));
  const safeRpm = Math.max(1, Math.min(120, Number(requestsPerMinute) || 10));

  return new Promise((resolve, reject) => {
    localQueue.push({
      maxConcurrency: safeConcurrency,
      requestsPerMinute: safeRpm,
      task,
      resolve,
      reject,
    });
    drainLocalQueue();
  });
}

export function getGlobalVertexAiQueueStats() {
  pruneLocalWindow(Date.now());
  return {
    queuedCount: localQueue.length,
    activeCount: localActiveCount,
    recentWindowRequests: localWindowTimestamps.length,
  };
}

export async function resetGlobalVertexAiQueueForTests() {
  localQueue.length = 0;
  localActiveCount = 0;
  localWindowTimestamps.length = 0;
  if (localDispatchTimer) {
    clearTimeout(localDispatchTimer);
    localDispatchTimer = null;
  }
  if (mongoose.connection.readyState === 1) {
    await AiRateLimitState.deleteMany({ limiterKey: LIMITER_KEY }).catch(() => {});
  }
}
