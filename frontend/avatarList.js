export const AVATAR_OPTIONS = [

  { id: 'felt-hoodie', file: 'Cheerful Felt Hoodie Avatar.png', label: 'Cozy Hoodie Boy' },

  { id: 'joyful-girl', file: 'Joyful Felt Girl Badge.png', label: 'Joyful Girl' },

  { id: 'plush-heart-gesture', file: 'Cute Plush Heart Gesture Avatar.png', label: 'Heart Gesture Boy' },

  { id: 'needle-felt-heart', file: 'Needle-Felt Heart Gesture Avatar.png', label: 'Heart Gesture Girl' },

  { id: 'felt-boy', file: 'Cute Felt Boy Avatar Badge.png', label: 'Finger Heart Boy' },

  { id: 'plush-finger-heart', file: 'Plush Finger-Heart Avatar Badge.png', label: 'Finger Heart Girl' },

  { id: 'plush-boy-peace', file: 'Plush Boy Peace Sign Avatar (1).png', label: 'Peace Sign Boy' },

  { id: 'winking-plush', file: 'Winking Plush Avatar Badge.png', label: 'Peace Sign Girl' },

  { id: 'plush-boy-thumbs', file: 'Cheerful Plush Boy Thumbs-Up Badge.png', label: 'Thumbs Up Boy' },

  { id: 'felt-girl-waving', file: 'Cheerful Felt Girl Waving Badge.png', label: 'Waving Girl' }
];

export function getAvatarUrl(fileOrId) {
  if (!fileOrId) return `/avatar/${encodeURIComponent(AVATAR_OPTIONS[0].file)}`;
  const found = AVATAR_OPTIONS.find(a => a.id === fileOrId || a.file === fileOrId);
  const file = found ? found.file : fileOrId;
  return `/avatar/${encodeURIComponent(file)}`;
}

export function renderAvatarSelectorHtml(containerId, selectedAvatarFile = AVATAR_OPTIONS[0].file, inputId = 'selected-avatar-input') {
  const currentIndex = Math.max(0, AVATAR_OPTIONS.findIndex(av => av.file === selectedAvatarFile));
  const currentCountText = `${currentIndex + 1} of ${AVATAR_OPTIONS.length}`;
  return `
    <div class="avatar-picker-wrap" id="${containerId}">
      <div class="avatar-picker-header">
        <span class="avatar-picker-title">Choose your avatar</span>
        <span class="avatar-picker-count" id="${containerId}-count">${currentCountText}</span>
      </div>
      <p class="avatar-picker-subtitle">Pick the little character that feels like you.</p>
      <input type="hidden" id="${inputId}" value="${selectedAvatarFile || AVATAR_OPTIONS[0].file}">
      <div class="avatar-grid-selector">
        ${AVATAR_OPTIONS.map((av, idx) => {
          const isSelected = (av.file === selectedAvatarFile || (!selectedAvatarFile && idx === 0));
          const url = `/avatar/${encodeURIComponent(av.file)}`;
          return `
            <button type="button"
                    class="avatar-option-btn ${isSelected ? 'selected' : ''}"
                    data-avatar-file="${av.file}"
                    title="${av.label}"
                    aria-label="${av.label}">
              <img src="${url}" class="avatar-option-img" alt="${av.label}">
              <span class="avatar-selected-check">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
              </span>
            </button>
          `;
        }).join('')}
      </div>
      <p class="hero-avatar-selected-note" id="${containerId}-status">Selected: Your first avatar</p>
    </div>
  `;
}

export function initAvatarSelectorEvents(containerId, inputId, onSelectCallback = null) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const input = document.getElementById(inputId);
  const buttons = container.querySelectorAll('.avatar-option-btn');

  buttons.forEach((btn, idx) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      buttons.forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      const file = btn.dataset.avatarFile;
      if (input) input.value = file;
      const countEl = document.getElementById(`${containerId}-count`);
      if (countEl) countEl.textContent = `${idx + 1} of ${buttons.length}`;
      const statusEl = document.getElementById(`${containerId}-status`) || document.getElementById('hero-avatar-selected-status');
      if (statusEl) {
        statusEl.textContent = btn.title ? `Selected: ${btn.title}` : 'Selected: Your first avatar';
      }
      if (onSelectCallback) onSelectCallback(file);
    });
  });
}
