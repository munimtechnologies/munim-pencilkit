import {
  createPaperKitDocument,
  PaperKitUtils,
  type PaperKitElement,
  type PaperKitHistoryEvent,
  type PaperKitSelectionEvent,
  type PaperKitViewRef,
} from 'munim-pencilkit';
import type { SelfTestChecker } from './SelfTest';

export interface PaperKitEventLog {
  changes: PaperKitHistoryEvent[];
  selections: PaperKitSelectionEvent[];
  errors: string[];
}

/** A one-page PDF (200 x 100 pt) with a blue rectangle in its top-left corner. */
export const makePdf = (): ArrayBuffer => {
  const content = '0 0 1 rg 0 50 100 50 re f';
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]/Contents 4 0 R>>',
    `<</Length ${content.length}>>stream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj${body}endobj\n`;
    return offset;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach(offset => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  return Uint8Array.from(pdf, char => char.charCodeAt(0)).buffer;
};

/**
 * What a 20 x 20 pt region of one color renders to. JS cannot decode a PNG, so
 * the placement check compares bytes with this.
 */
const solidPng = async (color: string): Promise<string> => {
  const document = createPaperKitDocument({
    bounds: { x: 0, y: 0, width: 20, height: 20 },
  });
  return signature(await document.render({ backgroundColor: color }));
};

const signature = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer)).join();

const isPng = (buffer: ArrayBuffer): boolean =>
  signature(buffer.slice(0, 4)) === '137,80,78,71';

const delay = (ms: number) =>
  new Promise<void>(resolve => setTimeout(() => resolve(), ms));

const describe = (elements: PaperKitElement[]): string =>
  elements.map(element => element.type).join();

export async function runPaperKitSelfTest(
  { check, expect }: SelfTestChecker,
  canvas: PaperKitViewRef | null,
  pdf: PaperKitViewRef | null,
  events: PaperKitEventLog,
  strokes: Parameters<PaperKitViewRef['appendStrokes']>[0],
): Promise<void> {
  const capabilities = PaperKitUtils.getCapabilities();
  await check('PaperKit: capabilities', async () =>
    expect(
      capabilities.supported &&
        capabilities.elements &&
        (capabilities.shapes?.length ?? 0) >= 8,
      JSON.stringify(capabilities),
    ),
  );
  if (!capabilities.supported) return;

  const page = { x: 0, y: 0, width: 400, height: 300 };
  const document = createPaperKitDocument({ bounds: page });
  let ids: string[] = [];

  await check(
    'PaperKit document: insert shape, line, text, strokes',
    async () => {
      const shape = await document.insertShape({
        shape: { type: 'star', points: 6, innerRadius: 0.5 },
        frame: { x: 0, y: 0, width: 100, height: 50 },
        fillColor: '#FF0000',
        strokeColor: '#0000FF',
        lineWidth: 3,
        opacity: 0.5,
        interactions: ['move', 'select'],
      });
      const line = await document.insertLine({
        from: { x: 10, y: 200 },
        to: { x: 200, y: 250 },
        endMarker: true,
      });
      const text = await document.insertTextBox({
        text: [{ text: 'Hello ' }, { text: 'PaperKit', bold: true }],
        textStyle: { fontSize: 24, color: '#00AA00' },
        frame: { x: 100, y: 100, width: 250, height: 40 },
      });
      const ink = await document.appendStrokes(strokes.slice(0, 2));
      ids = [...shape, ...line, ...text, ...ink];
      const elements = await document.getElements({ includeStrokes: true });
      return expect(
        ids.length === 5 &&
          describe(elements) === 'shape,shape,shape,stroke,stroke',
        `${ids.length} ids; ${describe(elements)}`,
      );
    },
  );

  await check('PaperKit document: element properties round-trip', async () => {
    const [star, line, text] = await document.getElements();
    const pass =
      star?.type === 'shape' &&
      star.shape.type === 'star' &&
      star.shape.points === 6 &&
      star.fillColor === '#FF0000FF' &&
      star.strokeColor === '#0000FFFF' &&
      star.lineWidth === 3 &&
      Math.abs(star.opacity - 0.5) < 0.01 &&
      star.interactions.join() === 'move,select' &&
      line?.type === 'shape' &&
      line.shape.type === 'line' &&
      line.endMarker &&
      !line.startMarker &&
      text?.type === 'shape' &&
      text.text === 'Hello PaperKit' &&
      text.textRuns.length === 2 &&
      text.textRuns[1]?.bold === true &&
      text.textRuns[1]?.fontSize === 24;
    return expect(pass, JSON.stringify([star, line, text]));
  });

  await check('PaperKit document: updateElement', async () => {
    const id = ids[0]!;
    await document.updateElement(id, {
      frame: { x: 20, y: 20, width: 80, height: 60 },
      rotation: 0.5,
      shape: 'ellipse',
      fillColor: null,
      text: 'Hi',
    });
    const [element] = await document.getElements({ ids: [id] });
    return expect(
      element?.type === 'shape' &&
        element.frame.width === 80 &&
        Math.abs(element.rotation - 0.5) < 0.001 &&
        element.shape.type === 'ellipse' &&
        element.fillColor === null &&
        element.text === 'Hi',
      JSON.stringify(element),
    );
  });

  await check(
    'PaperKit document: updateElement rejects foreign keys',
    async () => {
      try {
        await document.updateElement(ids[0]!, { url: 'https://example.com' });
        return expect(false, 'resolved');
      } catch (error) {
        return expect(String(error).includes('url'), String(error));
      }
    },
  );

  await check('PaperKit document: reorder and remove elements', async () => {
    const elements = await document.getElements();
    const before = elements.map(element => element.id);
    await document.reorderElements([...before].reverse());
    // PaperKit keeps ink above everything else.
    const reversed = [
      ...elements.filter(element => element.type !== 'stroke').reverse(),
      ...elements.filter(element => element.type === 'stroke').reverse(),
    ].map(element => element.id);
    const after = (await document.getElements()).map(element => element.id);
    await document.removeElements([after[0]!]);
    const left = (await document.getElements()).map(element => element.id);
    return expect(
      after.join() === reversed.join() && left.join() === after.slice(1).join(),
      `${before.length} reversed: ${after.join() === reversed.join()}, ${left.length} left`,
    );
  });

  await check(
    'PaperKit document: save and load keep content and ids',
    async () => {
      const data = await document.getData();
      const copy = createPaperKitDocument({ data });
      const [a, b] = [await document.getElements(), await copy.getElements()];
      const info = await copy.getInfo();
      return expect(
        a.length > 0 &&
          a.map(element => element.id).join() ===
            b.map(element => element.id).join() &&
          info.bounds.width === 400,
        `${data.byteLength} bytes, ${b.length} elements, ${JSON.stringify(info)}`,
      );
    },
  );

  await check('PaperKit document: loading garbage rejects', async () => {
    try {
      await createPaperKitDocument({
        data: new Uint8Array([1, 2, 3]).buffer,
      }).getInfo();
      return expect(false, 'resolved');
    } catch (error) {
      return expect(String(error).includes('PaperKit markup'), String(error));
    }
  });

  await check('PaperKit document: indexable content', async () => {
    const text = await document.getIndexableContent();
    return expect(text?.includes('Hi') === true, JSON.stringify(text));
  });

  await check(
    'PaperKit document: background color, bounds, transform',
    async () => {
      const other = createPaperKitDocument({ bounds: page });
      const [id] = await other.insertShape({
        frame: { x: 10, y: 10, width: 20, height: 20 },
        fillColor: '#123456',
      });
      await other.setBackgroundColor('#ABCDEF');
      await other.setBounds({ x: 0, y: 0, width: 800, height: 600 });
      await other.transformContent({ a: 2, b: 0, c: 0, d: 2, tx: 5, ty: 0 });
      const info = await other.getInfo();
      const [element] = await other.getElements({ ids: [id!] });
      return expect(
        info.backgroundColor === '#ABCDEFFF' &&
          info.bounds.width === 800 &&
          element?.frame.x === 25 &&
          element.frame.width === 40,
        JSON.stringify({ info, frame: element?.frame }),
      );
    },
  );

  await check('PaperKit document: append another document', async () => {
    const other = createPaperKitDocument({ bounds: page });
    await other.insertShape({ fillColor: '#FF00FF' });
    const before = (await document.getElements()).length;
    await document.appendMarkup(await other.getData());
    const after = (await document.getElements()).length;
    return expect(after === before + 1, `${before} -> ${after}`);
  });

  await check('PaperKit document: remove unsupported content', async () => {
    const copy = createPaperKitDocument({ data: await document.getData() });
    await copy.removeUnsupportedContent({ exclude: ['drawing'] });
    const kinds = describe(await copy.getElements());
    return expect(!kinds.includes('stroke') && kinds.length > 0, kinds);
  });

  await check('PaperKit document: images', async () => {
    const png = await document.render({ region: page });
    const other = createPaperKitDocument({ bounds: page });
    const [id] = await other.insertImage(png, {
      frame: { x: 0, y: 0, width: 200, height: 150 },
      accessibilityDescription: 'A page',
    });
    const [element] = await other.getElements();
    const image = await other.getElementImage(id!);
    await other.replaceElementImage(id!, await document.render({ scale: 0.5 }));
    const replaced = await other.getElementImage(id!);
    return expect(
      element?.type === 'image' &&
        element.accessibilityDescription === 'A page' &&
        isPng(image) &&
        isPng(replaced) &&
        replaced.byteLength !== image.byteLength,
      `${JSON.stringify(element)}; ${image.byteLength} -> ${replaced.byteLength} bytes`,
    );
  });

  // The OS decides whether these can be added from code; both outcomes are
  // valid, but a refusal must be reported rather than dropped.
  await check('PaperKit document: link and loupe (OS-dependent)', async () => {
    const other = createPaperKitDocument({ bounds: page });
    const attempt = async (insert: () => Promise<string[]>) => {
      try {
        return `accepted (${(await insert()).length} id)`;
      } catch (error) {
        return String(error);
      }
    };
    const link = await attempt(() =>
      other.insertLink({ url: 'https://example.com' }),
    );
    const loupe = await attempt(() => other.insertLoupe({ magnification: 2 }));
    const known = (outcome: string) =>
      outcome.startsWith('accepted') || outcome.includes('did not accept');
    return expect(
      known(link) && known(loupe),
      `link: ${link}; loupe: ${loupe}`,
    );
  });

  await check(
    'PaperKit document: render is upright and at the right place',
    async () => {
      const other = createPaperKitDocument({ bounds: page });
      await other.insertShape({
        frame: { x: 300, y: 0, width: 100, height: 50 },
        fillColor: '#FF0000',
      });
      const sample = async (x: number, y: number) =>
        signature(
          await other.render({
            region: { x, y, width: 20, height: 20 },
            backgroundColor: '#FFFFFF',
          }),
        );
      const [red, white] = [
        await solidPng('#FF0000'),
        await solidPng('#FFFFFF'),
      ];
      const topRight = (await sample(340, 15)) === red;
      const bottomRight = (await sample(340, 260)) === white;
      const topLeft = (await sample(20, 15)) === white;
      return expect(
        topRight && bottomRight && topLeft,
        JSON.stringify({ topRight, bottomRight, topLeft }),
      );
    },
  );

  await check('PaperKit document: render png, jpeg, pdf, file', async () => {
    const png = await document.render({ scale: 2 });
    const jpeg = await document.render({ format: 'jpeg', region: 'content' });
    const pdf = await document.render({ format: 'pdf' });
    const file = await document.renderToFile({ scale: 2 });
    const pdfHeader = String.fromCharCode(...new Uint8Array(pdf.slice(0, 5)));
    return expect(
      isPng(png) &&
        signature(jpeg.slice(0, 2)) === '255,216' &&
        pdfHeader === '%PDF-' &&
        file.width === 800 &&
        file.fileUrl.startsWith('file://'),
      `png ${png.byteLength}, jpeg ${jpeg.byteLength}, pdf ${pdf.byteLength}, ${JSON.stringify(file)}`,
    );
  });

  if (canvas == null || pdf == null) {
    await check('PaperKitView: mounted', async () =>
      expect(false, 'the PaperKitView ref is missing'),
    );
    return;
  }

  await check('PaperKitView: becomes ready with the view size', async () => {
    const info = await Promise.race([
      canvas.getInfo(),
      delay(10000).then(() => null),
    ]);
    return expect(
      info != null && info.bounds.width > 100 && events.errors.length === 0,
      JSON.stringify({ info, errors: events.errors }),
    );
  });

  await check(
    'PaperKitView: insert picks a visible place, undo, redo',
    async () => {
      const [id] = await canvas.insertShape({ fillColor: '#22C55E' });
      const [element] = await canvas.getElements({ ids: [id!] });
      const history = await canvas.getHistory();
      const undone = await canvas.undo();
      const afterUndo = (await canvas.getElements()).length;
      const redone = await canvas.redo();
      const afterRedo = await canvas.getElements();
      return expect(
        element != null &&
          history.canUndo &&
          undone &&
          afterUndo === 0 &&
          redone &&
          afterRedo.length === 1 &&
          afterRedo[0]?.id === id,
        JSON.stringify({
          frame: element?.frame,
          history,
          undone,
          afterUndo,
          redone,
          afterRedo: afterRedo.length,
        }),
      );
    },
  );

  await check('PaperKitView: onMarkupChange reports edits', async () => {
    const before = events.changes.length;
    await canvas.insertTextBox({ text: 'Event' });
    await delay(300);
    const added = events.changes.slice(before);
    return expect(
      added.length >= 1 && added.length <= 3 && added[0]!.canUndo,
      JSON.stringify(added),
    );
  });

  await check('PaperKitView: selection', async () => {
    const [first] = await canvas.getElements();
    const before = events.selections.length;
    // PaperKit drops the selection while an ink tool is active.
    await canvas.setTool({ type: 'lasso' });
    await canvas.setSelection([first!.id]);
    await delay(300);
    const selected = await canvas.getSelection();
    const data = await canvas.getSelectedMarkup();
    const copy =
      data && (await createPaperKitDocument({ data }).getElements()).length;
    const reported = events.selections.slice(before).at(-1)?.ids;
    await canvas.setSelection([]);
    const cleared = await canvas.getSelectedMarkup();
    return expect(
      selected.join() === first!.id &&
        reported?.join() === first!.id &&
        copy === 1 &&
        cleared === null,
      JSON.stringify({ selected, reported, copy, cleared: cleared === null }),
    );
  });

  await check('PaperKitView: tools', async () => {
    await canvas.setTool({
      type: 'ink',
      inkType: 'marker',
      color: '#FF8800',
      width: 20,
    });
    const tool = await canvas.getTool();
    await canvas.setTool({ type: 'lasso' });
    const lasso = await canvas.getTool();
    return expect(
      tool.type === 'ink' &&
        tool.inkType === 'marker' &&
        tool.color === '#FF8800FF' &&
        lasso.type === 'lasso',
      JSON.stringify({ tool, lasso }),
    );
  });

  await check(
    'PaperKitView: viewport, suggested frame, adornment',
    async () => {
      const viewport = await canvas.getViewport();
      await canvas.setViewport({ zoomScale: 2 });
      const zoomed = await canvas.getViewport();
      await canvas.setViewport({ zoomScale: 1 });
      const suggested = await canvas.getSuggestedFrame({
        x: 10,
        y: 10,
        width: 50,
        height: 50,
      });
      const pin = await canvas.getAdornmentFrame('pin');
      const missing = await canvas.getAdornmentFrame('nope');
      return expect(
        viewport.visibleFrame.width > 0 &&
          Math.abs((zoomed.zoomScale ?? 0) - 2) < 0.01 &&
          suggested.width === 50 &&
          pin != null &&
          missing === null,
        JSON.stringify({ viewport, zoomed, suggested, pin, missing }),
      );
    },
  );

  await check(
    'PaperKitView: PDF background is upright and rendered',
    async () => {
      const info = await pdf.getInfo();
      const sample = async (x: number, y: number) =>
        signature(
          await pdf.render({ region: { x, y, width: 20, height: 20 } }),
        );
      const [blue, white] = [
        await solidPng('#0000FF'),
        await solidPng('#FFFFFF'),
      ];
      const topLeft = (await sample(20, 10)) === blue;
      const bottomLeft = (await sample(20, 70)) === white;
      const topRight = (await sample(150, 10)) === white;
      return expect(
        info.bounds.width === 200 &&
          info.bounds.height === 100 &&
          topLeft &&
          bottomLeft &&
          topRight,
        JSON.stringify({ bounds: info.bounds, topLeft, bottomLeft, topRight }),
      );
    },
  );

  await check('PaperKitView: insert menu opens and closes', async () => {
    await canvas.showInsertMenu();
    await delay(800);
    await canvas.dismissInsertMenu();
    await delay(600);
    return 'ok';
  });

  await check(
    'PaperKitView: setData replaces the document, clears undo',
    async () => {
      await canvas.setData(await document.getData());
      const count = (await canvas.getElements()).length;
      const expected = (await document.getElements()).length;
      const history = await canvas.getHistory();
      return expect(
        count === expected && !history.canUndo,
        JSON.stringify({ count, expected, history }),
      );
    },
  );
}
