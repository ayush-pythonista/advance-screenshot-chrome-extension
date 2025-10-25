// Get settings from storage or use defaults
function getSettings() {
  return {
    includeTimestamp: document.getElementById('includeTimestamp').checked,
    autoDownload: document.getElementById('autoDownload').checked,
    format: document.getElementById('format').value
  };
}

// Show status message
function showStatus(message, isError = false) {
  const statusEl = document.getElementById('status');
  statusEl.textContent = message;
  statusEl.className = `status ${isError ? 'error' : 'success'}`;
  
  setTimeout(() => {
    statusEl.style.display = 'none';
  }, 3000);
}

// Generate filename with optional timestamp
function generateFilename(prefix) {
  const settings = getSettings();
  let filename = prefix;
  
  if (settings.includeTimestamp) {
    const date = new Date();
    const timestamp = date.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    filename += `_${timestamp}`;
  }
  
  filename += `.${settings.format}`;
  return filename;
}

// Download the image
function downloadImage(dataUrl, filename) {
  chrome.downloads.download({
    url: dataUrl,
    filename: filename,
    saveAs: false
  });
}

// Capture visible area
document.getElementById('captureVisible').addEventListener('click', async () => {
  try {
    chrome.tabs.captureVisibleTab(null, { format: getSettings().format }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        showStatus('Error: ' + chrome.runtime.lastError.message, true);
        return;
      }
      
      const filename = generateFilename('screenshot_visible');
      
      if (getSettings().autoDownload) {
        downloadImage(dataUrl, filename);
        showStatus('Screenshot captured successfully!');
      } else {
        chrome.tabs.create({ url: dataUrl });
        showStatus('Screenshot opened in new tab');
      }
    });
  } catch (error) {
    showStatus('Error capturing screenshot: ' + error.message, true);
  }
});

// Capture full page - SIMPLIFIED VERSION
document.getElementById('captureFullPage').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const settings = getSettings();
    
    showStatus('Capturing full page...');
    
    // Get page dimensions
    const [dimensionsResult] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        return {
          width: Math.max(
            document.body.scrollWidth,
            document.documentElement.scrollWidth,
            document.body.offsetWidth,
            document.documentElement.offsetWidth,
            document.documentElement.clientWidth
          ),
          height: Math.max(
            document.body.scrollHeight,
            document.documentElement.scrollHeight,
            document.body.offsetHeight,
            document.documentElement.offsetHeight,
            document.documentElement.clientHeight
          ),
          scrollX: window.scrollX,
          scrollY: window.scrollY,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight
        };
      }
    });
    
    const dimensions = dimensionsResult.result;
    
    // If page fits in one viewport, just capture it
    if (dimensions.height <= dimensions.viewportHeight) {
      chrome.tabs.captureVisibleTab(null, { format: settings.format }, (dataUrl) => {
        const filename = generateFilename('screenshot_fullpage');
        if (settings.autoDownload) {
          downloadImage(dataUrl, filename);
          showStatus('Full page screenshot captured!');
        } else {
          chrome.tabs.create({ url: dataUrl });
          showStatus('Screenshot opened in new tab');
        }
      });
      return;
    }
    
    // Multiple screenshots needed
    const screenshots = [];
    const scrollStep = dimensions.viewportHeight;
    const numScreenshots = Math.ceil(dimensions.height / scrollStep);
    
    // Scroll to top first
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.scrollTo(0, 0)
    });
    
    await sleep(300);
    
    // Capture screenshots (with rate limiting)
    for (let i = 0; i < numScreenshots; i++) {
      const scrollY = i * scrollStep;
      
      // Scroll to position
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (y) => window.scrollTo(0, y),
        args: [scrollY]
      });
      
      await sleep(300);
      
      // Capture with error handling
      const dataUrl = await new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab(null, { format: settings.format }, (result) => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else {
            resolve(result);
          }
        });
      });
      
      screenshots.push(dataUrl);
      
      // Rate limit: max 2 captures per second
      if (i < numScreenshots - 1) {
        await sleep(600);
      }
    }
    
    // Restore scroll position
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (x, y) => window.scrollTo(x, y),
      args: [dimensions.scrollX, dimensions.scrollY]
    });
    
    // Combine screenshots using a temporary image element
    showStatus('Combining screenshots...');
    
    const combinedDataUrl = await combineScreenshots(
      screenshots, 
      dimensions.width, 
      dimensions.height, 
      dimensions.viewportHeight,
      settings.format
    );
    
    const filename = generateFilename('screenshot_fullpage');
    if (settings.autoDownload) {
      downloadImage(combinedDataUrl, filename);
      showStatus('Full page screenshot captured!');
    } else {
      chrome.tabs.create({ url: combinedDataUrl });
      showStatus('Screenshot opened in new tab');
    }
    
  } catch (error) {
    showStatus('Error: ' + error.message, true);
    console.error('Full page error:', error);
  }
});

// Combine multiple screenshots into one
async function combineScreenshots(screenshots, width, height, viewportHeight, format) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    
    let loaded = 0;
    const images = [];
    
    // Load all images
    screenshots.forEach((dataUrl, index) => {
      const img = new Image();
      img.onload = () => {
        images[index] = img;
        loaded++;
        
        // When all loaded, draw them
        if (loaded === screenshots.length) {
          images.forEach((img, i) => {
            const y = i * viewportHeight;
            const drawHeight = Math.min(viewportHeight, height - y);
            ctx.drawImage(img, 0, 0, img.width, drawHeight, 0, y, width, drawHeight);
          });
          
          const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
          const quality = format === 'jpeg' ? 0.92 : undefined;
          resolve(canvas.toDataURL(mimeType, quality));
        }
      };
      img.onerror = () => reject(new Error('Failed to load screenshot'));
      img.src = dataUrl;
    });
  });
}

// Sleep helper
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Capture with scrolling animation
document.getElementById('captureScrolling').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    showStatus('Click where you want to stop capturing...');
    
    // Inject UI to let user select end point
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        // Create overlay UI
        const overlay = document.createElement('div');
        overlay.id = 'screenshot-capture-overlay';
        overlay.style.cssText = `
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(102, 126, 234, 0.1);
          z-index: 999999;
          cursor: crosshair;
        `;
        
        const instructionBox = document.createElement('div');
        instructionBox.style.cssText = `
          position: fixed;
          top: 20px;
          left: 50%;
          transform: translateX(-50%);
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 16px 32px;
          border-radius: 12px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          font-size: 16px;
          font-weight: 600;
          box-shadow: 0 8px 32px rgba(0,0,0,0.3);
          z-index: 9999999;
          text-align: center;
        `;
        instructionBox.innerHTML = `
          📸 Click anywhere to mark the END of capture<br>
          <span style="font-size: 13px; font-weight: 400; opacity: 0.9;">
            Or press ESC to capture entire page
          </span>
        `;
        
        document.body.appendChild(overlay);
        document.body.appendChild(instructionBox);
        
        // Handle click to set end point
        overlay.addEventListener('click', (e) => {
          const clickY = e.clientY + window.scrollY;
          
          // Remove UI
          overlay.remove();
          instructionBox.remove();
          
          // Show processing message
          const processingBox = document.createElement('div');
          processingBox.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 16px 32px;
            border-radius: 12px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 16px;
            font-weight: 600;
            box-shadow: 0 8px 32px rgba(0,0,0,0.3);
            z-index: 9999999;
            text-align: center;
          `;
          processingBox.innerHTML = '⏳ Starting capture...';
          document.body.appendChild(processingBox);
          
          // Send end point back
          chrome.runtime.sendMessage({
            action: 'scrollingCaptureEndPoint',
            endY: clickY
          }, () => {
            console.log('End point sent:', clickY);
          });
          
          // Remove processing message after a while
          setTimeout(() => {
            if (processingBox.parentNode) {
              processingBox.remove();
            }
          }, 2000);
        });
        
        // Handle ESC to capture full page
        const escHandler = (e) => {
          if (e.key === 'Escape') {
            overlay.remove();
            instructionBox.remove();
            document.removeEventListener('keydown', escHandler);
            
            const fullHeight = Math.max(
              document.body.scrollHeight,
              document.documentElement.scrollHeight
            );
            
            const processingBox = document.createElement('div');
            processingBox.style.cssText = `
              position: fixed;
              top: 20px;
              left: 50%;
              transform: translateX(-50%);
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
              padding: 16px 32px;
              border-radius: 12px;
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              font-size: 16px;
              font-weight: 600;
              box-shadow: 0 8px 32px rgba(0,0,0,0.3);
              z-index: 9999999;
              text-align: center;
            `;
            processingBox.innerHTML = '⏳ Starting capture...';
            document.body.appendChild(processingBox);
            
            chrome.runtime.sendMessage({
              action: 'scrollingCaptureEndPoint',
              endY: fullHeight
            }, () => {
              console.log('End point sent (full page):', fullHeight);
            });
            
            setTimeout(() => {
              if (processingBox.parentNode) {
                processingBox.remove();
              }
            }, 2000);
          }
        };
        document.addEventListener('keydown', escHandler);
      }
    });
    
    // Close the popup so the page can receive clicks
    // The background script will handle the rest
    window.close();
    
  } catch (error) {
    showStatus('Error: ' + error.message, true);
  }
});

// Listen for scrolling capture end point selection
chrome.runtime.onMessage.addListener(async (request, sender, sendResponse) => {
  if (request.action === 'startScrollingCapture') {
    const endY = request.endY;
    const tabId = request.tabId;
    
    await performScrollingCapture(endY, tabId);
  }
});

// Perform the scrolling capture
async function performScrollingCapture(endY, tabId) {
  try {
    showStatus('Starting scrolling capture...');
    
    // Perform scrolling animation to end point
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: async (targetY) => {
        const viewportHeight = window.innerHeight;
        const scrollStep = viewportHeight * 0.7;
        let currentScroll = 0;
        
        window.scrollTo(0, 0);
        await new Promise(resolve => setTimeout(resolve, 300));
        
        while (currentScroll < targetY) {
          currentScroll += scrollStep;
          window.scrollTo(0, Math.min(currentScroll, targetY));
          await new Promise(resolve => setTimeout(resolve, 350));
        }
        
        // Scroll back to top
        await new Promise(resolve => setTimeout(resolve, 500));
        window.scrollTo(0, 0);
      },
      args: [endY]
    });
    
    // Wait for animation to complete
    await sleep(800);
    
    // Get dimensions
    const [dimensionsResult] = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        return {
          width: Math.max(
            document.body.scrollWidth,
            document.documentElement.scrollWidth,
            document.body.offsetWidth,
            document.documentElement.offsetWidth,
            document.documentElement.clientWidth
          ),
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight
        };
      }
    });
    
    const dimensions = dimensionsResult.result;
    const settings = getSettings();
    
    // Calculate how many screenshots needed
    const screenshots = [];
    const scrollStep = dimensions.viewportHeight;
    const numScreenshots = Math.ceil(endY / scrollStep);
    
    showStatus(`Capturing ${numScreenshots} sections...`);
    
    // Capture screenshots
    for (let i = 0; i < numScreenshots; i++) {
      const scrollY = i * scrollStep;
      
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: (y) => window.scrollTo(0, y),
        args: [scrollY]
      });
      
      await sleep(200);
      
      const dataUrl = await new Promise((resolve) => {
        chrome.tabs.captureVisibleTab(null, { format: settings.format }, resolve);
      });
      
      screenshots.push(dataUrl);
    }
    
    // Restore to top
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => window.scrollTo(0, 0)
    });
    
    // Combine screenshots
    showStatus('Combining screenshots...');
    
    const combinedDataUrl = await combineScreenshots(
      screenshots,
      dimensions.width,
      endY,
      dimensions.viewportHeight,
      settings.format
    );
    
    const filename = generateFilename('screenshot_scrolling');
    if (settings.autoDownload) {
      downloadImage(combinedDataUrl, filename);
      showStatus('Scrolling screenshot complete!');
    } else {
      chrome.tabs.create({ url: combinedDataUrl });
      showStatus('Screenshot opened in new tab');
    }
    
  } catch (error) {
    showStatus('Error: ' + error.message, true);
    console.error('Scrolling capture error:', error);
  }
}