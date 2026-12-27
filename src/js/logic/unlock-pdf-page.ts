import { showAlert } from '../ui.js';
import {
  downloadFile,
  formatBytes,
  readFileAsArrayBuffer,
} from '../utils/helpers.js';
import { deduplicateFileName } from '../utils/deduplicate-filename.js';
import { decryptPdfBytes } from '../utils/pdf-decrypt.js';
import { icons, createIcons } from 'lucide';
import JSZip from 'jszip';
import { DecryptPdfState } from '@/types';

import { trText, onPageReady } from '../i18n/i18n.js';

const pageState: DecryptPdfState = {
  files: [],
};

function resetState() {
  pageState.files = [];

  const fileDisplayArea = document.getElementById('file-display-area');
  if (fileDisplayArea) fileDisplayArea.innerHTML = '';

  const toolOptions = document.getElementById('tool-options');
  if (toolOptions) toolOptions.classList.add('hidden');

  const fileControls = document.getElementById('file-controls');
  if (fileControls) fileControls.classList.add('hidden');

  const fileInput = document.getElementById('file-input') as HTMLInputElement;
  if (fileInput) fileInput.value = '';

  const passwordInput = document.getElementById(
    'password-input'
  ) as HTMLInputElement;
  if (passwordInput) passwordInput.value = '';
}

async function updateUI() {
  const fileDisplayArea = document.getElementById('file-display-area');
  const toolOptions = document.getElementById('tool-options');
  const fileControls = document.getElementById('file-controls');

  if (!fileDisplayArea) return;

  fileDisplayArea.innerHTML = '';

  if (pageState.files.length > 0) {
    pageState.files.forEach((file, index) => {
      const fileDiv = document.createElement('div');
      fileDiv.className =
        'flex items-center justify-between bg-gray-700 p-3 rounded-lg text-sm';

      const infoContainer = document.createElement('div');
      infoContainer.className = 'flex flex-col overflow-hidden';

      const nameSpan = document.createElement('div');
      nameSpan.className = 'truncate font-medium text-gray-200 text-sm mb-1';
      nameSpan.textContent = file.name;

      const metaSpan = document.createElement('div');
      metaSpan.className = 'text-xs text-gray-400';
      metaSpan.textContent = formatBytes(file.size);

      infoContainer.append(nameSpan, metaSpan);

      const removeBtn = document.createElement('button');
      removeBtn.className =
        'ml-4 text-red-400 hover:text-red-300 flex-shrink-0';
      removeBtn.innerHTML = '<i data-lucide="trash-2" class="w-4 h-4"></i>';
      removeBtn.onclick = function () {
        pageState.files.splice(index, 1);
        updateUI();
      };

      fileDiv.append(infoContainer, removeBtn);
      fileDisplayArea.appendChild(fileDiv);
    });

    createIcons({ icons });

    if (toolOptions) toolOptions.classList.remove('hidden');
    if (fileControls) fileControls.classList.remove('hidden');
  } else {
    if (toolOptions) toolOptions.classList.add('hidden');
    if (fileControls) fileControls.classList.add('hidden');
  }
}

function handleFileSelect(files: FileList | null) {
  if (files && files.length > 0) {
    const pdfFiles = Array.from(files).filter(
      (f) =>
        f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfFiles.length > 0) {
      pageState.files.push(...pdfFiles);
      updateUI();
    }
  }
}

async function decryptPdf() {
  if (pageState.files.length === 0) {
    showAlert('No File', 'Please upload at least one PDF file.');
    return;
  }

  const password = (
    document.getElementById('password-input') as HTMLInputElement
  )?.value;

  if (!password) {
    showAlert('Input Required', 'Please enter the PDF password.');
    return;
  }

  const loaderModal = document.getElementById('loader-modal');
  const loaderText = document.getElementById('loader-text');

  try {
    if (loaderModal) loaderModal.classList.remove('hidden');
    if (loaderText)
      loaderText.textContent = trText('Initializing decryption...');

    if (pageState.files.length === 1) {
      // Single file: decrypt and download directly
      const file = pageState.files[0];
      if (loaderText)
        loaderText.textContent = trText('Reading encrypted PDF...');
      const fileBuffer = await readFileAsArrayBuffer(file);
      const uint8Array = new Uint8Array(fileBuffer as ArrayBuffer);

      if (loaderText) loaderText.textContent = trText('Decrypting PDF...');
      const { bytes: decryptedBytes } = await decryptPdfBytes(
        uint8Array,
        password
      );

      if (loaderText) loaderText.textContent = trText('Preparing download...');
      const blob = new Blob([decryptedBytes.slice().buffer], {
        type: 'application/pdf',
      });
      downloadFile(blob, file.name);

      if (loaderModal) loaderModal.classList.add('hidden');
      showAlert(
        'Success',
        'PDF decrypted successfully! Your download has started.',
        'success',
        () => {
          resetState();
        }
      );
    } else {
      // Multiple files: decrypt all and download as ZIP
      const zip = new JSZip();
      const usedNames = new Set<string>();
      let successCount = 0;
      let errorCount = 0;

      for (let i = 0; i < pageState.files.length; i++) {
        const file = pageState.files[i];

        if (loaderText)
          loaderText.textContent = trText(
            'Decrypting {{name}} ({{n}}/{{length}})...',
            { name: file.name, n: i + 1, length: pageState.files.length }
          );

        try {
          const fileBuffer = await readFileAsArrayBuffer(file);
          const uint8Array = new Uint8Array(fileBuffer as ArrayBuffer);
          const { bytes: decryptedBytes } = await decryptPdfBytes(
            uint8Array,
            password
          );

          zip.file(deduplicateFileName(file.name, usedNames), decryptedBytes, {
            binary: true,
          });
          successCount++;
        } catch (fileError: unknown) {
          errorCount++;
          console.error(`Failed to decrypt ${file.name}:`, fileError);
        }
      }

      if (successCount === 0) {
        const error = new Error(
          trText(
            'No PDF files could be decrypted. The password may be incorrect.'
          )
        );
        error.name = 'PasswordError';
        throw error;
      }

      if (loaderText) loaderText.textContent = trText('Generating ZIP file...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadFile(zipBlob, 'decrypted-pdfs.zip');

      let alertMessage = trText(
        '{{successCount}} PDF(s) decrypted successfully.',
        { successCount }
      );
      if (errorCount > 0) {
        alertMessage += ` ${trText('Files that failed: {{errorCount}}.', { errorCount })}`;
      }
      showAlert('Processing Complete', alertMessage, 'success', () => {
        resetState();
      });
    }
  } catch (error: unknown) {
    console.error('Error during PDF decryption:', error);

    const errorMessage = error instanceof Error ? error.message : '';
    if (errorMessage === 'INVALID_PASSWORD') {
      showAlert(
        'Incorrect Password',
        'The password you entered is incorrect. Please try again.'
      );
    } else if (
      error instanceof Error &&
      (error.name === 'PasswordError' || /password/i.test(errorMessage))
    ) {
      showAlert(
        'Password Error',
        'Unable to decrypt the PDF with the provided password.'
      );
    } else {
      showAlert(
        'Decryption Failed',
        trText('An error occurred: {{error}}', {
          error:
            errorMessage ||
            trText(
              'The password you entered is wrong or the file is corrupted.'
            ),
        })
      );
    }
  } finally {
    if (loaderModal) loaderModal.classList.add('hidden');
  }
}

onPageReady(function () {
  const fileInput = document.getElementById('file-input') as HTMLInputElement;
  const dropZone = document.getElementById('drop-zone');
  const processBtn = document.getElementById('process-btn');
  const addMoreBtn = document.getElementById('add-more-btn');
  const clearFilesBtn = document.getElementById('clear-files-btn');
  const backBtn = document.getElementById('back-to-tools');

  if (backBtn) {
    backBtn.addEventListener('click', function () {
      window.location.href = import.meta.env.BASE_URL;
    });
  }

  if (fileInput && dropZone) {
    fileInput.addEventListener('change', function (e) {
      handleFileSelect((e.target as HTMLInputElement).files);
    });

    dropZone.addEventListener('dragover', function (e) {
      e.preventDefault();
      dropZone.classList.add('bg-gray-700');
    });

    dropZone.addEventListener('dragleave', function (e) {
      e.preventDefault();
      dropZone.classList.remove('bg-gray-700');
    });

    dropZone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropZone.classList.remove('bg-gray-700');
      handleFileSelect(e.dataTransfer?.files);
    });

    fileInput.addEventListener('click', function () {
      fileInput.value = '';
    });
  }

  if (processBtn) {
    processBtn.addEventListener('click', decryptPdf);
  }

  if (addMoreBtn) {
    addMoreBtn.addEventListener('click', function () {
      fileInput.value = '';
      fileInput.click();
    });
  }

  if (clearFilesBtn) {
    clearFilesBtn.addEventListener('click', function () {
      resetState();
    });
  }
});
