import { ClassicPreset } from 'rete';
import { BaseWorkflowNode } from './base-node';
import { pdfSocket } from '../sockets';
import type { SocketData } from '../types';
import { requirePdfInput, processBatch } from '../types';
import { posterizePdf } from '../../utils/posterize.js';

export class PosterizeNode extends BaseWorkflowNode {
  readonly category = 'Organize & Manage' as const;
  readonly icon = 'ph-notepad';
  readonly description = 'Split pages into tile grid for poster printing';

  constructor() {
    super('Posterize');
    this.addInput('pdf', new ClassicPreset.Input(pdfSocket, 'PDF'));
    this.addOutput(
      'pdf',
      new ClassicPreset.Output(pdfSocket, 'Posterized PDF')
    );
    this.addControl(
      'rows',
      new ClassicPreset.InputControl('number', { initial: 2 })
    );
    this.addControl(
      'cols',
      new ClassicPreset.InputControl('number', { initial: 2 })
    );
  }

  async data(
    inputs: Record<string, SocketData[]>
  ): Promise<Record<string, SocketData>> {
    const pdfInputs = requirePdfInput(inputs, 'Posterize');

    const rowsCtrl = this.controls['rows'] as
      | ClassicPreset.InputControl<'number'>
      | undefined;
    const colsCtrl = this.controls['cols'] as
      | ClassicPreset.InputControl<'number'>
      | undefined;
    const rows = Math.max(1, Math.min(8, rowsCtrl?.value ?? 2));
    const cols = Math.max(1, Math.min(8, colsCtrl?.value ?? 2));

    return {
      pdf: await processBatch(pdfInputs, async (input) => {
        // No sheet size: every tile keeps its natural size (a 2x2 grid of
        // an A4 page gives four A5 sheets), drawn as vector content.
        const newDoc = await posterizePdf(input.bytes, { rows, cols });

        const pdfBytes = new Uint8Array(await newDoc.save());
        return {
          type: 'pdf',
          document: newDoc,
          bytes: pdfBytes,
          filename: input.filename.replace(/\.pdf$/i, '_posterized.pdf'),
        };
      }),
    };
  }
}
