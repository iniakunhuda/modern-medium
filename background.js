// Keyboard shortcut (Alt+Shift+M by default): toggle Modern Medium.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-clean') return;
  const { enabled = true } = await chrome.storage.local.get('enabled');
  await chrome.storage.local.set({ enabled: !enabled });
});
