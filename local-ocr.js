const OCR_LIBRARY_PATH = chrome.runtime.getURL('tesseract.min.js');
let ocrLibraryPromise = null;

function loadLocalTesseract() {
  if (window.Tesseract) {
    return Promise.resolve(window.Tesseract);
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = OCR_LIBRARY_PATH;
    script.onload = () => {
      if (window.Tesseract) {
        resolve(window.Tesseract);
      } else {
        reject(new Error('Local Tesseract library loaded but did not expose window.Tesseract.'));
      }
    };
    script.onerror = () => reject(new Error('Failed to load local Tesseract library from ' + OCR_LIBRARY_PATH));
    document.head.appendChild(script);
  });
}

function ensureLocalTesseract() {
  if (!ocrLibraryPromise) {
    ocrLibraryPromise = loadLocalTesseract();
  }
  return ocrLibraryPromise;
}

async function recognizeCaptcha(imageDataUrl, language = 'eng') {
  const Tesseract = await ensureLocalTesseract();
  if (!Tesseract || typeof Tesseract.recognize !== 'function') {
    throw new Error('Local OCR library is unavailable or incompatible.');
  }

  const result = await Tesseract.recognize(imageDataUrl, language);
  const parsedText = result?.data?.text?.trim() || '';
  if (!parsedText) {
    throw new Error('OCR did not detect readable text. Ensure the local OCR library is installed and the image is visible.');
  }
  return parsedText;
}
