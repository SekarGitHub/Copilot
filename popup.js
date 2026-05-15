const captchaTextArea = document.getElementById('captchaText');
const statusText = document.getElementById('status');
let lastCaptchaText = '';

function updateStatus(message) {
  statusText.textContent = message;
}

function setDetectedText(text) {
  captchaTextArea.value = text;
  lastCaptchaText = text;
}

async function sendMessageToActiveTab(message) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    throw new Error('Active tab not found');
  }
  return chrome.tabs.sendMessage(tab.id, message);
}

async function scanCaptcha() {
  try {
    updateStatus('Locating captcha...');
    const response = await sendMessageToActiveTab({ action: 'captureCaptcha' });
    if (!response || !response.imageDataUrl) {
      setDetectedText('');
      updateStatus('Captcha image not found on this page.');
      return;
    }
    updateStatus('Recognizing captcha locally...');
    const text = await recognizeCaptcha(response.imageDataUrl, 'eng');
    setDetectedText(text);
    updateStatus('Filling captcha field...');
    const fillResponse = await sendMessageToActiveTab({ action: 'fillCaptcha', text: text });
    if (fillResponse?.filled) {
      updateStatus('Captcha detected and filled successfully.');
    } else {
      updateStatus('Captcha text detected but could not be filled.');
    }
  } catch (error) {
    setDetectedText('');
    updateStatus(`Error: ${error.message || error}`);
  }
}

scanCaptcha();
