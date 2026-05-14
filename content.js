function log(...args) {
  console.debug('[CaptchaReader]', ...args);
}

function isVisible(element) {
  return !!(element.offsetWidth || element.offsetHeight || element.getClientRects().length);
}

function findCaptchaImage() {
  const images = Array.from(document.querySelectorAll('img'));
  const candidates = images.filter((img) => {
    const text = [img.alt, img.title, img.src].filter(Boolean).join(' ').toLowerCase();
    return text.includes('captcha') || /captcha/i.test(img.src) || /captcha/i.test(img.alt) || /captcha/i.test(img.title);
  });
  if (candidates.length) {
    return candidates[0];
  }

  const allImages = images.filter((img) => img.naturalWidth > 60 && img.naturalHeight > 20 && isVisible(img));
  return allImages[0] || null;
}

function findCaptchaInput() {
  const textInputs = Array.from(document.querySelectorAll('input[type="text"], input[type="tel"], input[type="search"], textarea'));
  const labeled = textInputs.find((input) => {
    const label = document.querySelector(`label[for="${input.id}"]`);
    const labelText = label?.innerText?.toLowerCase() || '';
    const placeholder = input.placeholder?.toLowerCase() || '';
    return labelText.includes('captcha') || placeholder.includes('captcha') || input.name?.toLowerCase().includes('captcha');
  });
  if (labeled) {
    return labeled;
  }

  const fromNearbyText = textInputs.find((input) => {
    const parentText = input.closest('form')?.innerText?.toLowerCase() || '';
    return parentText.includes('captcha');
  });
  if (fromNearbyText) {
    return fromNearbyText;
  }

  return textInputs[0] || null;
}

async function imageToDataUrl(img) {
  try {
    const canvas = document.createElement('canvas');
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Invalid image size');
    }
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas context unavailable');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } catch (firstError) {
    log('Direct canvas draw failed, trying fetch fallback', firstError);
    if (!img.src) {
      throw firstError;
    }

    const response = await fetch(img.src, { credentials: 'include' });
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.crossOrigin = 'Anonymous';
    image.src = objectUrl;
    await new Promise((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Failed to load fetched image')); 
    });
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    URL.revokeObjectURL(objectUrl);
    return canvas.toDataURL('image/png');
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'captureCaptcha') {
    const image = findCaptchaImage();
    if (!image) {
      sendResponse({ imageDataUrl: null });
      return true;
    }
    imageToDataUrl(image)
      .then((dataUrl) => sendResponse({ imageDataUrl: dataUrl }))
      .catch((error) => {
        console.error('Captcha capture failed', error);
        sendResponse({ imageDataUrl: null });
      });
    return true;
  }

  if (request.action === 'fillCaptcha') {
    const input = findCaptchaInput();
    if (!input) {
      sendResponse({ filled: false });
      return;
    }
    input.focus();
    input.value = request.text || '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    sendResponse({ filled: true });
    return;
  }
});
