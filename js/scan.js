/*
 * Barcode scanning with the platform BarcodeDetector (Android Chrome). Needs a secure context
 * (HTTPS or localhost) and camera permission. Nothing is looked up online.
 */

export const canScan = () =>
  typeof window !== 'undefined' && window.isSecureContext === true && 'BarcodeDetector' in window &&
  !!navigator.mediaDevices?.getUserMedia;

/** Resolves with the code read from the camera, or null when cancelled, denied or unavailable. */
export async function scanBarcode({ cancel, hint }) {
  if (!canScan()) return null;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    return null;
  }
  const overlay = document.createElement('div');
  overlay.className = 'scanOverlay';
  overlay.innerHTML = `<video playsinline muted></video><p>${hint}</p><button type="button" class="btn">${cancel}</button>`;
  document.body.append(overlay);
  const video = overlay.querySelector('video');
  video.srcObject = stream;
  await video.play().catch(() => {});
  const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });

  return new Promise((resolve) => {
    let done = false;
    const timer = setInterval(async () => {
      if (done) return;
      try {
        const found = await detector.detect(video);
        if (found.length) finish(String(found[0].rawValue).trim());
      } catch { /* keep trying on the next frame */ }
    }, 350);
    const finish = (code) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      overlay.remove();
      resolve(code);
    };
    overlay.querySelector('button').onclick = () => finish(null);
  });
}
