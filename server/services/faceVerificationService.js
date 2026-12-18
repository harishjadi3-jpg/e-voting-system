import { z } from 'zod';
import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';

const responseSchema = z.object({
  verified: z.boolean(),
  confidence: z.number().finite().optional(),
  reason: z.string().optional(),
  distance: z.number().finite().nullable().optional(),
  threshold: z.number().finite().nullable().optional(),
});

/**
 * Public, non-secret description of the face factor, shown in the UI.
 * status: 'not_enabled' | 'not_configured' | 'enabled'
 */
export function faceStatus() {
  const configured = !!(env.FACE_API_URL && env.FACE_API_SECRET);
  return {
    required: env.FACE_REQUIRED,
    configured,
    status: !env.FACE_REQUIRED ? 'not_enabled' : configured ? 'enabled' : 'not_configured',
  };
}

/**
 * Calls the FastAPI Face & Liveness service (`POST /verify-face`).
 * FAILS CLOSED: any network error, timeout, non-2xx, or malformed body throws 503 so voting is blocked.
 * Frames/embeddings are never stored by the backend.
 * Returns { ok, reason, detail, confidence }.
 */
export async function verifyFace({ frames, referenceImage }) {
  if (!env.FACE_API_URL || !env.FACE_API_SECRET)
    throw new HttpError(503, 'Face verification service is not configured', 'FACE_SERVICE_UNAVAILABLE');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  let raw;
  try {
    const res = await fetch(`${env.FACE_API_URL}/verify-face`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Secret': env.FACE_API_SECRET,
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({
        id_photo_base64: referenceImage.toString('base64'),
        live_frames_base64: frames, // 3 base64 webcam frames
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    raw = await res.json();
  } catch (e) {
    console.error('Face service error:', e.message);
    throw new HttpError(503, 'Face verification is temporarily unavailable. Voting is blocked until it recovers.', 'FACE_SERVICE_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }

  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success)
    throw new HttpError(503, 'Face verification returned an invalid response', 'FACE_SERVICE_INVALID');

  const r = parsed.data;
  if (!r.verified) {
    const msg = (r.reason || '').toLowerCase();
    if (msg.includes('no clear face') || msg.includes('no face')) {
      return { ok: false, reason: 'NO_FACE', detail: r.reason };
    }
    if (msg.includes('liveness') || msg.includes('blink')) {
      return { ok: false, reason: 'LIVENESS_FAILED', detail: r.reason };
    }
    if (msg.includes('ai comparison error')) {
      throw new HttpError(503, r.reason || 'Face AI comparison error.', 'FACE_SERVICE_ERROR');
    }
    return { ok: false, reason: 'NO_MATCH', detail: r.reason };
  }

  // Optional backend-side distance cap if the FastAPI service returns distance
  if (typeof r.distance === 'number' && r.distance > env.FACE_DISTANCE_THRESHOLD) {
    return { ok: false, reason: 'NO_MATCH', detail: 'Face distance exceeded security threshold.' };
  }

  return { ok: true, confidence: r.confidence };
}
