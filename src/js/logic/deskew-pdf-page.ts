import { loadPyMuPDF } from '../utils/pymupdf-loader.js';
import type { PyMuPDFInstance } from '@/types';
import { batchDecryptIfNeeded } from '../utils/password-prompt.js';
import { createIcons, icons } from 'lucide';
import { downloadFile, initializeQpdf } from '../utils/helpers';
import { deskewPdfInBatches } from '../utils/deskew.js';
import { isWasmAvailable } from '../config/wasm-cdn-config.js';
import { showWasmRequiredDialog } from '../utils/wasm-provider.js';

import { trText, trHtml, onPageReady } from '../i18n/i18n.js';

interface DeskewResult {
  totalPages: number;
  correctedPages: number;
  angles: number[];
  corrected: boolean[];
}

let selectedFiles: File[] = [];
let pymupdf: PyMuPDFInstance | null = null;

async function initPyMuPDF(): Promise<PyMuPDFInstance> {
  if (!pymupdf) {
    pymupdf = (await loadPyMuPDF()) as PyMuPDFInstance;
  }
  return pymupdf;
}

function showLoader(message: string): void {
  const loader = document.getElementById('loader-modal');
  const text = document.getElementById('loader-text');
  if (loader && text) {
    text.textContent = trText(message);
    loader.classList.remove('hidden');
  }
}

function hideLoader(): void {
  const loader = document.getElementById('loader-modal');
  if (loader) {
    loader.classList.add('hidden');
  }
}

function showAlert(title: string, message: string): void {
  const modal = document.getElementById('alert-modal');
  const titleEl = document.getElementById('alert-title');
  const msgEl = document.getElementById('alert-message');
  if (modal && titleEl && msgEl) {
    titleEl.textContent = trText(title);
    msgEl.textContent = trText(message);
    modal.classList.remove('hidden');
  }
}

function updateFileDisplay(): void {
  const fileDisplayArea = document.getElementById('file-display-area');
  const fileControls = document.getElementById('file-controls');
  const deskewOptions = document.getElementById('deskew-options');
  const resultsArea = document.getElementById('results-area');

  if (!fileDisplayArea || !fileControls || !deskewOptions || !resultsArea)
    return;

  resultsArea.classList.add('hidden');

  if (selectedFiles.length === 0) {
    fileDisplayArea.innerHTML = '';
    fileControls.classList.add('hidden');
    deskewOptions.classList.add('hidden');
    return;
  }

  fileControls.classList.remove('hidden');
  deskewOptions.classList.remove('hidden');

  fileDisplayArea.textContent = '';
  selectedFiles.forEach((file, index) => {
    const row = document.createElement('div');
    row.className =
      'flex items-center justify-between bg-gray-700 p-3 rounded-lg';

    const info = document.createElement('div');
    info.className = 'flex items-center gap-3';

    const fileIcon = document.createElement('i');
    fileIcon.setAttribute('data-lucide', 'file-text');
    fileIcon.className = 'w-5 h-5 text-indigo-400';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'text-gray-200 truncate max-w-xs';
    nameSpan.textContent = file.name;

    const sizeSpan = document.createElement('span');
    sizeSpan.className = 'text-gray-500 text-sm';
    sizeSpan.textContent = trText('({{value}} KB)', {
      value: (file.size / 1024).toFixed(1),
    });

    info.append(fileIcon, nameSpan, sizeSpan);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-file text-gray-400 hover:text-red-400';
    removeBtn.dataset.index = String(index);

    const removeIcon = document.createElement('i');
    removeIcon.setAttribute('data-lucide', 'x');
    removeIcon.className = 'w-5 h-5';
    removeBtn.appendChild(removeIcon);

    row.append(info, removeBtn);
    fileDisplayArea.appendChild(row);
  });

  createIcons({ icons });

  fileDisplayArea.querySelectorAll('.remove-file').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const index = parseInt(
        (e.currentTarget as HTMLElement).dataset.index || '0',
        10
      );
      selectedFiles.splice(index, 1);
      updateFileDisplay();
    });
  });
}

function displayResults(result: DeskewResult): void {
  const resultsArea = document.getElementById('results-area');
  const totalEl = document.getElementById('result-total');
  const correctedEl = document.getElementById('result-corrected');
  const anglesList = document.getElementById('angles-list');

  if (!resultsArea || !totalEl || !correctedEl || !anglesList) return;

  resultsArea.classList.remove('hidden');
  totalEl.textContent = result.totalPages.toString();
  correctedEl.textContent = result.correctedPages.toString();

  anglesList.innerHTML = result.angles
    .map((angle, idx) => {
      const wasCorrected = result.corrected[idx];
      const color = wasCorrected ? 'text-green-400' : 'text-gray-400';
      const icon = wasCorrected ? 'check' : 'minus';
      return `
        <div class="flex items-center gap-2 text-sm py-1">
          <i data-lucide="${icon}" class="w-4 h-4 ${color}"></i>
          <span class="text-gray-300">${trHtml('Page {{n}}:', { n: idx + 1 })}</span>
          <span class="${color}">${angle.toFixed(2)}°</span>
          ${wasCorrected ? `<span class="text-green-400 text-xs">${trHtml('(corrected)')}</span>` : ''}
        </div>
      `;
    })
    .join('');

  createIcons({ icons });
}

async function processDeskew(): Promise<void> {
  if (selectedFiles.length === 0) {
    showAlert('No Files', 'Please select at least one PDF file.');
    return;
  }

  // Check if PyMuPDF is configured
  if (!isWasmAvailable('pymupdf')) {
    showWasmRequiredDialog('pymupdf');
    return;
  }

  const thresholdSelect = document.getElementById(
    'deskew-threshold'
  ) as HTMLSelectElement;
  const dpiSelect = document.getElementById('deskew-dpi') as HTMLSelectElement;

  const threshold = parseFloat(thresholdSelect?.value || '0.5');
  const dpi = parseInt(dpiSelect?.value || '150', 10);

  selectedFiles = await batchDecryptIfNeeded(selectedFiles);

  showLoader('Initializing PyMuPDF...');

  try {
    const pdf = await initPyMuPDF();
    await pdf.load();
    await initializeQpdf().catch((error: unknown) => {
      console.warn('[deskew] qpdf unavailable, continuing without it:', error);
    });

    for (const file of selectedFiles) {
      showLoader(trText('Deskewing {{name}}...', { name: file.name }));

      const { pdf: resultPdf, result } = await deskewPdfInBatches(pdf, file, {
        threshold,
        dpi,
      });

      displayResults(result);

      downloadFile(resultPdf, file.name);
    }

    hideLoader();
    showAlert(
      'Success',
      trText('Deskewed {{length}} file(s). {{value}}', {
        length: selectedFiles.length,
        value:
          selectedFiles.length > 1
            ? trText('Downloads started for all files.')
            : '',
      })
    );
  } catch (error) {
    hideLoader();
    console.error('Deskew error:', error);
    showAlert(
      'Error',
      trText('Failed to deskew PDF: {{error}}', {
        error: error instanceof Error ? error.message : trText('Unknown error'),
      })
    );
  }
}

function initPage(): void {
  const fileInput = document.getElementById('file-input') as HTMLInputElement;
  const dropZone = document.getElementById('drop-zone');
  const addMoreBtn = document.getElementById('add-more-btn');
  const clearFilesBtn = document.getElementById('clear-files-btn');
  const processBtn = document.getElementById('process-btn');
  const alertOk = document.getElementById('alert-ok');
  const backBtn = document.getElementById('back-to-tools');

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      if (fileInput.files) {
        selectedFiles = [...selectedFiles, ...Array.from(fileInput.files)];
        updateFileDisplay();
        fileInput.value = '';
      }
    });
  }

  if (dropZone) {
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('bg-gray-700');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('bg-gray-700');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('bg-gray-700');
      if (e.dataTransfer?.files) {
        const pdfFiles = Array.from(e.dataTransfer.files).filter(
          (f) => f.type === 'application/pdf'
        );
        selectedFiles = [...selectedFiles, ...pdfFiles];
        updateFileDisplay();
      }
    });
  }

  if (addMoreBtn) {
    addMoreBtn.addEventListener('click', () => fileInput?.click());
  }

  if (clearFilesBtn) {
    clearFilesBtn.addEventListener('click', () => {
      selectedFiles = [];
      updateFileDisplay();
    });
  }

  if (processBtn) {
    processBtn.addEventListener('click', processDeskew);
  }

  if (alertOk) {
    alertOk.addEventListener('click', () => {
      document.getElementById('alert-modal')?.classList.add('hidden');
    });
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      window.location.href = import.meta.env.BASE_URL;
    });
  }

  createIcons({ icons });
}

onPageReady(initPage);
