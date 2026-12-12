/**
 * @file Browser camera/microphone acquisition helpers with automatic audio-only fallback.
 */

/** Stops every track in a MediaStream to release hardware camera/mic locks. */
export function stopMediaStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  });
}

/**
 * Requests user media for `'audio'` or `'video'` calls.
 * Falls back to audio-only if camera hardware is missing or busy.
 */
export async function acquireLocalMedia(mediaType, onFallbackNotice) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error(
      'Camera/mic requires HTTPS or localhost. Open MiniWhatsApp via https:// to use calls.'
    );
  }

  if (mediaType === 'video') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { facingMode: 'user' },
      });
      return { stream, actualVideo: true };
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        throw new Error('Camera/microphone permission denied. Please allow access in your browser.');
      }
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        if (typeof onFallbackNotice === 'function') {
          onFallbackNotice('Camera unavailable — switched to audio only');
        }
        return { stream: audioStream, actualVideo: false };
      } catch {
        throw new Error('Could not access microphone or camera.');
      }
    }
  }

  try {
    const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    return { stream: audioStream, actualVideo: false };
  } catch (err) {
    if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
      throw new Error('Microphone permission denied. Please allow mic access in your browser.');
    }
    throw new Error('Could not access microphone.');
  }
}
