(() => {
  'use strict';

  const MAX_BYTES = 16 * 1024 * 1024;
  const acceptedTypes = new Set(['image/jpeg', 'image/png']);
  const state = { file: null, objectUrl: null, response: null, selected: null };
  const $ = (selector) => document.querySelector(selector);
  const imageInput = $('#imageInput');
  const dropZone = $('#dropZone');
  const uploadEmpty = $('#uploadEmpty');
  const uploadPreview = $('#uploadPreview');
  const sourcePreview = $('#sourcePreview');
  const fileInfo = $('#fileInfo');
  const generateButton = $('#generateButton');
  const toast = $('#toast');

  function showToast(message, kind = 'error') {
    toast.textContent = message;
    toast.className = `toast ${kind}`;
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => { toast.className = 'toast hidden'; }, 4600);
  }

  function formatBytes(bytes) {
    return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }

  function setFile(file) {
    if (!file) return;
    if (!acceptedTypes.has(file.type) || !/\.(jpe?g|png)$/i.test(file.name)) {
      showToast('Please select a JPG, JPEG, or PNG image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      showToast('This image is larger than the 16 MB upload limit.');
      return;
    }
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.file = file;
    state.objectUrl = URL.createObjectURL(file);
    sourcePreview.src = state.objectUrl;
    uploadEmpty.classList.add('hidden');
    uploadPreview.classList.remove('hidden');
    fileInfo.innerHTML = `<span class="file-icon">⌁</span><div><b>${escapeHtml(file.name)}</b><small>${formatBytes(file.size)} · ready for processing</small></div>`;
    dropZone.classList.remove('is-dragging');
  }

  function escapeHtml(value) {
    const element = document.createElement('span');
    element.textContent = value;
    return element.innerHTML;
  }

  imageInput.addEventListener('change', () => setFile(imageInput.files[0]));
  ['dragenter', 'dragover'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add('is-dragging');
  }));
  ['dragleave', 'drop'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
  }));
  dropZone.addEventListener('drop', (event) => setFile(event.dataTransfer.files[0]));

  function refreshActiveCount() {
    const total = [...document.querySelectorAll('.augmentation-row input[type="checkbox"]')].filter((input) => input.checked).length;
    $('.button-detail').textContent = `${total} active`;
  }
  document.querySelectorAll('.augmentation-row').forEach((row) => {
    const checkbox = row.querySelector('input[type="checkbox"]');
    const range = row.querySelector('input[type="range"]');
    const output = row.querySelector('output');
    const update = () => { output.value = range.value; output.textContent = range.value; };
    checkbox.addEventListener('change', refreshActiveCount);
    range.addEventListener('input', update);
    update();
  });
  refreshActiveCount();

  $('#randomSeed').addEventListener('click', () => {
    $('#seedInput').value = String(Math.floor(Math.random() * 4294967295));
  });

  function buildSettings() {
    const operations = {};
    document.querySelectorAll('.augmentation-row').forEach((row) => {
      const checkbox = row.querySelector('input[type="checkbox"]');
      const range = row.querySelector('input[type="range"]');
      const direction = row.querySelector('.direction');
      operations[row.dataset.operation] = {
        enabled: checkbox.checked,
        intensity: Number(range.value),
        ...(direction ? { direction: direction.value } : {})
      };
    });
    const seed = $('#seedInput').value.trim();
    return { variations: Number($('#variationCount').value), seed: seed === '' ? null : Number(seed), operations };
  }

  function setLoading(isLoading) {
    generateButton.disabled = isLoading;
    generateButton.classList.toggle('is-loading', isLoading);
    $('.button-text').textContent = isLoading ? 'Generating dataset…' : 'Generate variations';
  }

  generateButton.addEventListener('click', async () => {
    if (!state.file) {
      showToast('Upload a construction-site image before generating variations.');
      dropZone.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const settings = buildSettings();
    if (!Object.values(settings.operations).some((operation) => operation.enabled)) {
      showToast('Enable at least one augmentation technique.');
      return;
    }
    setLoading(true);
    const formData = new FormData();
    formData.append('image', state.file);
    formData.append('settings', JSON.stringify(settings));
    try {
      const response = await fetch('/augment', { method: 'POST', body: formData });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'The augmentation request could not be completed.');
      state.response = payload;
      state.selected = payload.results[0];
      renderResults(payload);
      showToast(`${payload.results.length} variation${payload.results.length === 1 ? '' : 's'} generated successfully.`, 'success');
      $('#results-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      showToast(error.message || 'Something went wrong while generating the images.');
    } finally {
      setLoading(false);
    }
  });

  function renderResults(payload) {
    const grid = $('#resultGrid');
    grid.innerHTML = '';
    $('#resultCount').textContent = `(${payload.results.length})`;
    $('#zipDownload').href = payload.zip_url;
    payload.results.forEach((result, index) => {
      const card = document.createElement('article');
      card.className = 'result-card';
      card.dataset.id = result.id;
      const chips = result.operations.map((operation) => `<span>${escapeHtml(operation.name)}</span>`).join('');
      card.innerHTML = `
        <button class="image-button" type="button" aria-label="Compare ${escapeHtml(result.name)}"><img src="${result.image_url}" alt="${escapeHtml(result.name)}"></button>
        <div class="result-content"><div class="result-title"><div><small>OUTPUT ${String(index + 1).padStart(2, '0')}</small><h3>${escapeHtml(result.name)}</h3></div><a href="${result.download_url}" download title="Download ${escapeHtml(result.name)}">⇩</a></div>
        <div class="operation-chips">${chips}</div>
        <div class="metrics"><span><b>${result.metrics.ssim}</b> SSIM</span><span><b>${result.metrics.psnr}</b> dB PSNR</span><span><b>${result.metrics.augmented_mean}</b> mean</span></div>
        <button class="compare-button" type="button">Compare image <span>→</span></button></div>`;
      card.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => selectResult(result)));
      grid.appendChild(card);
    });
    $('#results-section').classList.remove('hidden');
    $('#compare-section').classList.remove('hidden');
    selectResult(payload.results[0], false);
  }

  function selectResult(result, shouldScroll = true) {
    if (!state.response) return;
    state.selected = result;
    $('#compareOriginal').src = state.response.source.image_url;
    $('#compareAugmented').src = result.image_url;
    $('#comparisonTitle').textContent = result.name;
    $('#compareOperations').innerHTML = result.operations.map((operation) => `<span>${escapeHtml(operation.name)} · ${operation.intensity}%</span>`).join('');
    document.querySelectorAll('.result-card').forEach((card) => card.classList.toggle('selected', card.dataset.id === result.id));
    if (shouldScroll) $('#compare-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('#comparisonSlider').addEventListener('input', (event) => {
    $('#compareCanvas').style.setProperty('--reveal', `${event.target.value}%`);
  });

  $('#resetButton').addEventListener('click', () => {
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.file = null; state.objectUrl = null; state.response = null; state.selected = null;
    imageInput.value = '';
    sourcePreview.removeAttribute('src');
    uploadPreview.classList.add('hidden'); uploadEmpty.classList.remove('hidden');
    fileInfo.innerHTML = '<span class="file-icon">⌁</span><div><b>No image selected</b><small>Upload a construction-site frame to begin</small></div>';
    $('#resultGrid').innerHTML = '';
    $('#results-section').classList.add('hidden'); $('#compare-section').classList.add('hidden');
    $('#seedInput').value = '';
    showToast('Workspace reset. Generated files remain available until automatic cleanup.', 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
