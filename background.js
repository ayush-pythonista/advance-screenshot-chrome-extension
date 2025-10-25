// Background script - handle scrolling capture
chrome.runtime.onInstalled.addListener(() => {
  console.log('Screenshot extension installed');
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'scrollingCaptureEndPoint') {
    console.log('Received end point:', request.endY, 'from tab:', sender.tab.id);
    
    // Immediately start the capture process
    performScrollingCapture(request.endY, sender.tab.id);
    
    sendResponse({ success: true });
  } else if (request.action === 'combineImages') {
    // Message from offscreen document
    sendResponse({ success: true });
  }
  return true;
});

// Setup offscreen document
async function setupOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL('offscreen.html');
  
  // Check if already exists
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [offscreenUrl]
  });

  if (existingContexts.length > 0) {
    return;
  }

  // Create offscreen document
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['BLOBS'],
    justification: 'Combine multiple screenshots into a single image'
  });
}

// Perform the scrolling capture
async function performScrollingCapture(endY, tabId) {
  try {
    console.log('Starting scrolling capture for tab:', tabId, 'endY:', endY);
    
    // Get format from storage or default to png
    const format = 'png';
    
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
    
    console.log('Scrolling animation complete');
    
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
    console.log('Dimensions:', dimensions);
    
    // Calculate how many screenshots needed
    const screenshots = [];
    const scrollStep = dimensions.viewportHeight;
    const numScreenshots = Math.ceil(endY / scrollStep);
    
    console.log('Capturing', numScreenshots, 'sections');
    
    // Capture screenshots (with longer delay to respect rate limits)
    for (let i = 0; i < numScreenshots; i++) {
      const scrollY = i * scrollStep;
      
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: (y) => window.scrollTo(0, y),
        args: [scrollY]
      });
      
      // Wait for scroll to settle
      await sleep(300);
      
      // Capture with rate limit handling
      const dataUrl = await new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab(null, { format: format }, (result) => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else {
            resolve(result);
          }
        });
      });
      
      screenshots.push(dataUrl);
      console.log('Captured section', i + 1, 'of', numScreenshots);
      
      // Add delay between captures to respect rate limit (max 2 per second)
      await sleep(600);
    }
    
    // Restore to top
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => window.scrollTo(0, 0)
    });
    
    console.log('Combining screenshots...');
    
    // Setup offscreen document for combining
    await setupOffscreenDocument();
    
    // Send to offscreen document
    const response = await chrome.runtime.sendMessage({
      target: 'offscreen',
      action: 'combineImages',
      screenshots: screenshots,
      width: dimensions.width,
      height: endY,
      viewportHeight: dimensions.viewportHeight,
      format: format
    });
    
    console.log('Combined screenshot ready, downloading...');
    
    // Generate filename with timestamp
    const date = new Date();
    const timestamp = date.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const filename = `screenshot_scrolling_${timestamp}.${format}`;
    
    // Download
    await chrome.downloads.download({
      url: response.dataUrl,
      filename: filename,
      saveAs: false
    });
    
    console.log('Download complete!');
    
  } catch (error) {
    console.error('Scrolling capture error:', error);
    console.error('Error stack:', error.stack);
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}