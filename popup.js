const scanBtn = document.getElementById('scanBtn');
const fillBtn = document.getElementById('fillBtn');
const captchaTextArea = document.getElementById('captchaText');
const statusText = document.getElementById('status');
let lastCaptchaText = '';

function updateStatus(message) {
  statusText.textContent = message;
}

function setDetectedText(text) {
  captchaTextArea.value = text;
  lastCaptchaText = text;
  fillBtn.disabled = text.trim().length === 0;
}

async function sendMessageToActiveTab(message) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    throw new Error('Active tab not found');
  }
  return chrome.tabs.sendMessage(tab.id, message);
}

scanBtn.addEventListener('click', async () => {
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
    updateStatus('Captcha text detected. Use Fill captcha to insert it.');
  } catch (error) {
    setDetectedText('');
    updateStatus(`Error: ${error.message || error}`);
  }
});

fillBtn.addEventListener('click', async () => {
  try {
    if (!lastCaptchaText) {
      updateStatus('No captcha text to fill. Scan first.');
      return;
    }
    updateStatus('Filling captcha field...');
    const response = await sendMessageToActiveTab({ action: 'fillCaptcha', text: lastCaptchaText });
    if (response?.filled) {
      updateStatus('Captcha field filled successfully.');
    } else {
      updateStatus('Captcha field not found or could not be filled.');
    }
  } catch (error) {
    updateStatus(`Error: ${error.message || error}`);
  }
});
