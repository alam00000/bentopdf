import { showAlert } from '../ui.js';
import {
  downloadFile,
  formatBytes,
  initializeQpdf,
  readFileAsArrayBuffer,
} from '../utils/helpers.js';
import { deduplicateFileName } from '../utils/deduplicate-filename.js';
import { icons, createIcons } from 'lucide';
import JSZip from 'jszip';
import { RemoveRestrictionsState, QpdfInstanceExtended } from '@/types';

import { trText, onPageReady } from '../i18n/i18n.js';

const pageState: RemoveRestrictionsState = {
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
    'owner-password-remove'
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

function removeFileRestrictions(
  qpdf: QpdfInstanceExtended,
  input: Uint8Array,
  password: string
): Uint8Array {
  const inputPath = '/input.pdf';
  const outputPath = '/output.pdf';

  const args = [inputPath];
  if (password) {
    args.push(`--password=${password}`);
  }
  args.push('--decrypt', '--remove-restrictions', '--', outputPath);

  try {
    qpdf.FS.writeFile(inputPath, input);
    qpdf.callMain(args);
    const output = qpdf.FS.readFile(outputPath, { encoding: 'binary' });
    if (!output || output.length === 0) {
      throw new Error(trText('Operation resulted in an empty file.'));
    }
    return new Uint8Array(output);
  } catch (error) {
    throw new Error(
      trText(
        'Failed to remove restrictions. The PDF may require the correct owner password.'
      ),
      { cause: error }
    );
  } finally {
    for (const path of [inputPath, outputPath]) {
      try {
        qpdf.FS.unlink(path);
      } catch (e) {
        console.warn(`Failed to unlink ${path}:`, e);
      }
    }
  }
}

async function removeRestrictions() {
  if (pageState.files.length === 0) {
    showAlert('No File', 'Please upload at least one PDF file.');
    return;
  }

  const files = [...pageState.files];
  const password =
    (document.getElementById('owner-password-remove') as HTMLInputElement)
      ?.value || '';

  const loaderModal = document.getElementById('loader-modal');
  const loaderText = document.getElementById('loader-text');

  try {
    const qpdf = await initializeQpdf();

    if (loaderModal) loaderModal.classList.remove('hidden');

    const results: { name: string; bytes: Uint8Array }[] = [];
    const failedFiles: File[] = [];
    let lastError: unknown;

    for (const [index, file] of files.entries()) {
      if (loaderText) {
        const progress =
          files.length > 1 ? ` (${index + 1}/${files.length})` : '';
        loaderText.textContent = trText('Removing restrictions...') + progress;
      }

      try {
        const input = new Uint8Array(
          (await readFileAsArrayBuffer(file)) as ArrayBuffer
        );
        const bytes = removeFileRestrictions(qpdf, input, password);
        results.push({ name: file.name, bytes });
      } catch (error) {
        console.error(
          `Failed to remove restrictions from ${file.name}:`,
          error
        );
        failedFiles.push(file);
        lastError = error;
      }
    }

    if (results.length === 0) {
      throw lastError;
    }

    if (loaderText) loaderText.textContent = trText('Preparing download...');

    if (files.length === 1) {
      downloadFile(
        new Blob([new Uint8Array(results[0].bytes)], {
          type: 'application/pdf',
        }),
        results[0].name
      );
      showAlert(
        'Success',
        'PDF restrictions removed successfully! The file is now fully editable and printable.',
        'success',
        resetState
      );
      return;
    }

    const zip = new JSZip();
    const usedNames = new Set<string>();
    for (const { name, bytes } of results) {
      zip.file(deduplicateFileName(name, usedNames), bytes);
    }
    downloadFile(
      await zip.generateAsync({ type: 'blob' }),
      'unrestricted-pdfs.zip'
    );

    let message = trText('Processed {{processedCount}} PDFs.', {
      processedCount: results.length,
    });
    if (failedFiles.length > 0) {
      message += ` ${trText('Processing failed for {{name}}.', {
        name: failedFiles.map((file) => file.name).join(', '),
      })}`;
    }
    showAlert(
      'Processing Complete',
      message,
      failedFiles.length > 0 ? 'warning' : 'success',
      () => {
        resetState();
        pageState.files = failedFiles;
        updateUI();
      }
    );
  } catch (error: unknown) {
    console.error('Error during restriction removal:', error);
    showAlert(
      'Operation Failed',
      trText('An error occurred: {{error}}', {
        error:
          error instanceof Error
            ? error.message
            : trText('The PDF might be corrupted or password-protected.'),
      })
    );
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
    processBtn.addEventListener('click', removeRestrictions);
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
