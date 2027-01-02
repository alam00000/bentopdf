import { onPageReady, trText } from '../i18n/i18n';

onPageReady(() => {
  const messages: Record<string, string> = {
    intro: trText(
      'Read Content Credentials locally. No uploads, remote manifests or online certificate checks.'
    ),
    choose: trText('Choose or drop one file'),
    clear: trText('Clear'),
    details: trText('Full manifest report'),
    download: trText('Download JSON report'),
    sensitive: trText(
      'Reports can include personal information. Review before sharing.'
    ),
    copy: trText('Download a copy without the embedded manifest'),
    caution: trText(
      'Credentials describe recorded history. Their presence or absence cannot prove that content is true or AI-generated. Only JPEG, PNG and WebP copies support removal.'
    ),
    found: trText('C2PA manifest found'),
    absent: trText(
      'No embedded manifest detected. Encrypted files or unsupported structures may hide credentials.'
    ),
    remote: trText(
      'External manifest referenced. Its location was not contacted.'
    ),
    unreadable: trText(
      'Could not read the file or its credentials. The result is inconclusive.'
    ),
    error: trText('Inspection failed. Try again with a supported file.'),
    unsupported: trText(
      'Unrecognized file. Choose a PDF, JPEG, PNG, WebP or .c2pa file.'
    ),
    large: trText('File exceeds 50 MiB.'),
    reading: trText('Inspecting locally…'),
    standalone: trText(
      'Standalone manifest. Its link to the original file cannot be verified here.'
    ),
    trusted: trText(
      'Local checks passed and the signer is trusted by the local reader. Revocation was not checked online.'
    ),
    valid: trText(
      'Integrity checks passed. The local reader could not establish trust in the signer.'
    ),
    invalid: trText(
      'Validation failed or is incomplete. Treat claims as unverified. See the report for details.'
    ),
    signer: trText('Signer'),
    issuer: trText('Certificate issuer'),
    time: trText('Signing time'),
    software: trText('Software'),
    actions: trText('Recorded actions'),
    checks: trText('Diagnostics'),
    remove: trText(
      'Removing the manifest breaks the provenance chain. The copy keeps the original image data and may still contain EXIF, XMP, watermarks or external references.'
    ),
    pdf: trText(
      'Inspection only. Rewriting a PDF can invalidate document signatures.'
    ),
    sidecar: trText(
      'This file is itself a manifest. There is no image to clean.'
    ),
    unsafe: trText(
      'A copy without the embedded manifest could not be verified. No image was exported.'
    ),
  };
  const label = (key: string) => messages[key];
  document
    .querySelectorAll<HTMLElement>('[data-credential-text]')
    .forEach((element) => {
      element.textContent = label(element.dataset.credentialText!);
    });
  const input = document.querySelector<HTMLInputElement>('#credential-file')!;
  const status = document.getElementById('status')!;
  const results = document.getElementById('results')!;
  const clear = document.getElementById('clear')!;
  const fields = document.getElementById('fields')!;
  const json = document.getElementById('json')!;
  const report = document.querySelector<HTMLAnchorElement>('#report')!;
  const copy = document.querySelector<HTMLAnchorElement>('#copy')!;
  let worker: Worker | undefined;

  function reset() {
    worker?.terminate();
    worker = undefined;
    input.value = '';
    status.textContent = json.textContent = '';
    fields.replaceChildren();
    results.hidden = clear.hidden = copy.hidden = true;
    for (const link of [report, copy]) {
      if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
      link.removeAttribute('href');
      link.removeAttribute('download');
    }
  }

  function field(key: string, value: unknown) {
    if (typeof value !== 'string' || !value) return;
    const term = document.createElement('dt');
    term.className = 'text-gray-400';
    term.textContent = label(key);
    const description = document.createElement('dd');
    description.textContent = value;
    fields.append(term, description);
  }

  function display(file: File, format: string, raw: string, image?: Blob) {
    const data = JSON.parse(raw);
    const active = data.manifests[data.active_manifest];
    const state = data.validation_state;
    const standalone = format === 'application/c2pa';
    document.getElementById('validation')!.textContent = standalone
      ? label('standalone')
      : state === 'Trusted'
        ? label('trusted')
        : state === 'Valid'
          ? label('valid')
          : label('invalid');
    field('signer', active.signature_info?.common_name);
    field('issuer', active.signature_info?.issuer);
    field('time', active.signature_info?.time);
    field(
      'software',
      active.claim_generator_info
        ?.map((item: { name: string }) => item.name)
        .join(', ') || active.claim_generator
    );
    field(
      'actions',
      active.assertions
        ?.flatMap((a: { data?: { actions?: { action: string }[] } }) =>
          Array.isArray(a.data?.actions)
            ? a.data.actions.map((item) => item?.action)
            : []
        )
        .join(', ')
    );
    field(
      'checks',
      data.validation_status
        ?.map((item: { code: string }) => item.code)
        .join(', ')
    );
    json.textContent = raw;
    report.href = URL.createObjectURL(
      new Blob([raw], { type: 'application/json' })
    );
    report.download = file.name + '.c2pa.json';
    document.getElementById('limits')!.textContent = label(
      image
        ? 'remove'
        : format === 'application/pdf'
          ? 'pdf'
          : standalone
            ? 'sidecar'
            : 'unsafe'
    );
    if (image) {
      copy.href = URL.createObjectURL(image);
      copy.download =
        file.name.replace(/\.[^.]*$/, '') +
        '-without-c2pa.' +
        format.split('/')[1];
      copy.hidden = false;
    }
    results.hidden = false;
  }

  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    reset();
    clear.hidden = false;
    const show = (key: string) => {
      status.textContent = file.name + ' — ' + label(key);
    };
    if (file.size > 50 * 1024 * 1024) return show('large');
    show('reading');
    const fail = () => {
      worker?.terminate();
      show('error');
    };
    try {
      worker = new Worker(new URL('../c2pa.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        worker?.terminate();
        try {
          show(data.status);
          if (data.report) display(file, data.format, data.report, data.copy);
        } catch {
          fail();
        }
      };
      worker.postMessage(file);
    } catch {
      fail();
    }
  };
  clear.onclick = reset;
});
