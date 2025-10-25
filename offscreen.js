// Offscreen document for image processing
console.log('Offscreen document loaded');

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Offscreen received message:', request.action);
  
  if (request.target === 'offscreen' && request.action === 'combineImages') {
    combineImages(request).then((result) => {
      console.log('Images combined successfully');
      sendResponse(result);
    }).catch((error) => {
      console.error('Error combining images:', error);
      sendResponse({ success: false, error: error.message });
    });
    return true; // Keep channel open for async response
  }
});

async function combineImages(request) {
  const { screenshots, width, height, viewportHeight, format } = request;
  
  console.log('Combining', screenshots.length, 'screenshots');
  console.log('Canvas size:', width, 'x', height);
  
  // Create canvas
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  
  // Fill white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  
  // Load and draw each screenshot
  for (let i = 0; i < screenshots.length; i++) {
    console.log('Loading image', i + 1, 'of', screenshots.length);
    const img = await loadImage(screenshots[i]);
    const y = i * viewportHeight;
    const drawHeight = Math.min(viewportHeight, height - y);
    
    console.log('Drawing image at y:', y, 'height:', drawHeight);
    ctx.drawImage(img, 0, 0, img.width, drawHeight, 0, y, width, drawHeight);
  }
  
  console.log('Converting canvas to data URL');
  
  // Convert canvas to data URL
  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpeg' ? 0.92 : undefined;
  const dataUrl = canvas.toDataURL(mimeType, quality);
  
  console.log('Conversion complete, data URL length:', dataUrl.length);
  
  return { success: true, dataUrl: dataUrl };
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      console.log('Image loaded:', img.width, 'x', img.height);
      resolve(img);
    };
    img.onerror = (error) => {
      console.error('Image load error:', error);
      reject(new Error('Failed to load image'));
    };
    img.src = dataUrl;
  });
}