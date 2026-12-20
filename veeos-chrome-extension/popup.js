document.addEventListener('DOMContentLoaded', async () => {
  const titleEl = document.getElementById('title');
  const urlEl = document.getElementById('url');
  const zoneEl = document.getElementById('zone');
  const priorityEl = document.getElementById('priority');
  const projectEl = document.getElementById('project');
  const endpointEl = document.getElementById('endpoint');
  const apiKeyEl = document.getElementById('apiKey');
  const statusEl = document.getElementById('status');

  // Restore saved endpoint & key
  chrome.storage.local.get(['veeosEndpoint', 'veeosApiKey'], (res) => {
    if (res.veeosEndpoint) endpointEl.value = res.veeosEndpoint;
    if (res.veeosApiKey) apiKeyEl.value = res.veeosApiKey;
  });

  // Grab active tab URL and highlighted text
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) urlEl.value = tab.url;
  if (tab?.title) titleEl.value = tab.title;

  if (tab?.id) {
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.getSelection()?.toString() || '',
      });
      if (result && result.trim()) {
        titleEl.value = result.trim().slice(0, 140);
      }
    } catch {
      // Ignore restricted pages (chrome://)
    }
  }

  document.getElementById('captureForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const endpoint = endpointEl.value.trim();
    const apiKey = apiKeyEl.value.trim();
    if (!endpoint) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = 'Please enter your VeeOS Worker endpoint.';
      return;
    }

    chrome.storage.local.set({ veeosEndpoint: endpoint, veeosApiKey: apiKey });
    statusEl.style.color = '#64748b';
    statusEl.textContent = 'Saving...';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          title: titleEl.value.trim(),
          sourceUrl: urlEl.value.trim(),
          zone: zoneEl.value,
          priority: priorityEl.value,
          projectTag: projectEl.value.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      statusEl.style.color = '#059669';
      statusEl.textContent = 'Saved to VeeOS!';
    } catch (err) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = `Error: ${err.message}`;
    }
  });
});
