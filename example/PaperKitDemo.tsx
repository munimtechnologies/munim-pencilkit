import React, { useState, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  PaperKitView,
  type PaperKitAdornment,
  type PaperKitBackground,
  type PaperKitViewRef,
} from 'munim-pencilkit';
import { makePdf, type PaperKitEventLog } from './PaperKitSelfTest';

const PDF_BACKGROUND: PaperKitBackground = { data: makePdf() };

/** A PaperKit canvas with a few of its calls behind buttons. */
export function PaperKitDemo({
  canvasRef,
  pdfRef,
  events,
  onStatus,
}: {
  canvasRef: RefObject<PaperKitViewRef | null>;
  /** A small second canvas over a PDF page, for the self-test. */
  pdfRef: RefObject<PaperKitViewRef | null>;
  events: PaperKitEventLog;
  onStatus: (status: string) => void;
}): React.JSX.Element {
  const [touchMode, setTouchMode] = useState<'drawing' | 'selection'>(
    'drawing',
  );
  const [background, setBackground] = useState<PaperKitBackground | null>(null);
  const [adornments, setAdornments] = useState<PaperKitAdornment[]>([
    {
      id: 'pin',
      location: { x: 60, y: 60 },
      systemImage: 'mappin.circle.fill',
      tintColor: '#DC2626',
      size: { width: 32, height: 32 },
      draggable: true,
    },
  ]);

  const run = async (
    action: (canvas: PaperKitViewRef) => Promise<string>,
  ): Promise<void> => {
    try {
      if (canvasRef.current) onStatus(await action(canvasRef.current));
    } catch (error) {
      onStatus(String(error));
    }
  };

  const buttons: Array<[string, () => void]> = [
    [
      'Note',
      () =>
        run(async canvas => {
          await canvas.insertShape({
            shape: { type: 'rectangle', cornerRadius: 12 },
            frame: { width: 180, height: 120 },
            fillColor: '#FEF08A',
            text: 'A note',
          });
          return 'Inserted a note';
        }),
    ],
    [
      'Arrow',
      () =>
        run(async canvas => {
          await canvas.insertLine({
            from: { x: 40, y: 40 },
            to: { x: 220, y: 120 },
            strokeColor: '#DC2626',
            endMarker: true,
          });
          return 'Inserted an arrow';
        }),
    ],
    [
      'Insert menu',
      () =>
        run(async canvas => {
          await canvas.showInsertMenu();
          return 'Insert menu';
        }),
    ],
    [
      `Finger: ${touchMode}`,
      () =>
        setTouchMode(mode => (mode === 'drawing' ? 'selection' : 'drawing')),
    ],
    [
      background ? 'No PDF' : 'PDF page',
      () =>
        setBackground(value =>
          value
            ? null
            : {
                ...PDF_BACKGROUND,
                frame: { x: 0, y: 0, width: 600, height: 300 },
              },
        ),
    ],
    [
      'Export PDF',
      () =>
        run(async canvas => {
          const file = await canvas.renderToFile({ format: 'pdf' });
          return `${file.byteLength} bytes at ${file.fileUrl}`;
        }),
    ],
    [
      'Undo',
      () =>
        run(async canvas =>
          (await canvas.undo()) ? 'Undone' : 'Nothing to undo',
        ),
    ],
  ];

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {buttons.map(([label, onPress]) => (
          <Pressable key={label} style={styles.button} onPress={onPress}>
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <PaperKitView
        ref={canvasRef}
        style={styles.canvas}
        touchMode={touchMode}
        background={background}
        zoomRange={{ min: 0.5, max: 4 }}
        scroll={{ indicators: 'both', bounces: 'both' }}
        adornments={adornments}
        insertMenuActions={[
          { id: 'date', title: 'Date stamp', systemImage: 'calendar' },
        ]}
        fallback={<Text>PaperKit needs iOS 26</Text>}
        onReady={() => onStatus('PaperKit ready')}
        onMarkupChange={event => events.changes.push(event)}
        onSelectionChange={event => events.selections.push(event)}
        onInsertMenuAction={({ id }) =>
          run(async canvas => {
            await canvas.insertTextBox({ text: new Date().toDateString() });
            return `Insert menu: ${id}`;
          })
        }
        onAdornmentPress={({ id }) => onStatus(`Pressed ${id}`)}
        onAdornmentMove={({ id, location }) =>
          setAdornments(items =>
            items.map(item => (item.id === id ? { ...item, location } : item)),
          )
        }
        onError={error => {
          events.errors.push(error.message);
          onStatus(error.message);
        }}
      />
      <PaperKitView
        ref={pdfRef}
        style={styles.pdf}
        background={PDF_BACKGROUND}
        editable={false}
        onError={error => events.errors.push(error.message)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  button: {
    backgroundColor: '#0f766e',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  label: {
    color: '#fff',
    fontSize: 13,
  },
  canvas: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  pdf: {
    width: 100,
    height: 50,
    marginTop: 8,
  },
});
