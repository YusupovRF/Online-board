import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  Image as KonvaImage,
  Layer,
  Line,
  Stage,
  Text as KonvaText,
  Transformer,
} from 'react-konva';
import Konva from 'konva';

type Mode = 'select' | 'draw' | 'text';

type StrokeObject = {
  id: string;
  type: 'stroke';
  x: number;
  y: number;
  points: number[];
  color: string;
  strokeWidth: number;
};

type TextObject = {
  id: string;
  type: 'text';
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
};

type ImageObject = {
  id: string;
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
};

type BoardObject = StrokeObject | TextObject | ImageObject;
type BoardSize = { width: number; height: number };

const STORAGE_KEY = 'quickboard-board-v1';
const MIN_BOARD_WIDTH = 320;
const MIN_BOARD_HEIGHT = 360;

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadBoard(): BoardObject[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? (parsed as BoardObject[]) : [];
  } catch {
    return [];
  }
}

type CanvasImageProps = {
  item: ImageObject;
  mode: Mode;
  selected: boolean;
  nodeRef: (node: Konva.Node | null) => void;
  select: (id: string) => void;
  updatePosition: (id: string, x: number, y: number) => void;
  finishTransform: (id: string, node: Konva.Node) => void;
};

function CanvasImage({
  item,
  mode,
  selected,
  nodeRef,
  select,
  updatePosition,
  finishTransform,
}: CanvasImageProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const nextImage = new window.Image();
    nextImage.onload = () => setImage(nextImage);
    nextImage.src = item.src;
    return () => {
      nextImage.onload = null;
    };
  }, [item.src]);

  if (!image) return null;

  return (
    <KonvaImage
      ref={nodeRef}
      image={image}
      x={item.x}
      y={item.y}
      width={item.width}
      height={item.height}
      draggable={mode === 'select'}
      listening={mode === 'select'}
      onClick={() => select(item.id)}
      onTap={() => select(item.id)}
      onDragEnd={(event) => updatePosition(item.id, event.target.x(), event.target.y())}
      onTransformEnd={(event) => finishTransform(item.id, event.target)}
      shadowColor={selected ? '#2563eb' : 'transparent'}
      shadowBlur={selected ? 5 : 0}
    />
  );
}

export default function App() {
  const [mode, setMode] = useState<Mode>('select');
  const [objects, setObjects] = useState<BoardObject[]>(loadBoard);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState('');
  const [fontSizeDraft, setFontSizeDraft] = useState(28);
  const [strokeColor, setStrokeColor] = useState('#202938');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [saveMessage, setSaveMessage] = useState('Saved in this browser');
  const [boardSize, setBoardSize] = useState<BoardSize>({ width: 900, height: 600 });
  const [nodeVersion, setNodeVersion] = useState(0);

  const boardAreaRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const nodeRefs = useRef<Record<string, Konva.Node | null>>({});
  const nodeRefCallbacks = useRef<Record<string, (node: Konva.Node | null) => void>>({});
  const drawingIdRef = useRef<string | null>(null);

  const selectedObject = useMemo(
    () => objects.find((item) => item.id === selectedId) ?? null,
    [objects, selectedId],
  );
  const selectedText = selectedObject?.type === 'text' ? selectedObject : null;

  const registerNode = useCallback((id: string, node: Konva.Node | null) => {
    if (nodeRefs.current[id] !== node) {
      nodeRefs.current[id] = node;
      setNodeVersion((version) => version + 1);
    }
  }, []);

  const getNodeRef = useCallback((id: string) => {
    if (!nodeRefCallbacks.current[id]) {
      nodeRefCallbacks.current[id] = (node) => registerNode(id, node);
    }
    return nodeRefCallbacks.current[id];
  }, [registerNode]);

  const updateObject = useCallback((id: string, patch: Partial<BoardObject>) => {
    setObjects((current) =>
      current.map((item) => (item.id === id ? ({ ...item, ...patch } as BoardObject) : item)),
    );
  }, []);

  const updatePosition = useCallback(
    (id: string, x: number, y: number) => updateObject(id, { x, y }),
    [updateObject],
  );

  const selectObject = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const finishTransform = useCallback(
    (id: string, node: Konva.Node) => {
      const item = objects.find((object) => object.id === id);
      if (!item) return;

      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      const x = node.x();
      const y = node.y();
      node.scaleX(1);
      node.scaleY(1);

      if (item.type === 'image') {
        updateObject(id, {
          x,
          y,
          width: Math.max(24, item.width * scaleX),
          height: Math.max(24, item.height * scaleY),
        });
      } else if (item.type === 'text') {
        updateObject(id, {
          x,
          y,
          fontSize: Math.max(10, Math.round(item.fontSize * Math.max(scaleX, scaleY))),
        });
      } else {
        updateObject(id, {
          x,
          y,
          points: item.points.map((value, index) => value * (index % 2 === 0 ? scaleX : scaleY)),
        });
      }
    },
    [objects, updateObject],
  );

  useEffect(() => {
    const container = boardAreaRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setBoardSize({
        width: Math.max(MIN_BOARD_WIDTH, Math.floor(rect.width)),
        height: Math.max(MIN_BOARD_HEIGHT, Math.floor(rect.height)),
      });
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(objects));
      setSaveMessage('Saved in this browser');
    } catch {
      setSaveMessage('Storage full — remove a large image');
    }
  }, [objects]);

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const node = mode === 'select' && selectedId ? nodeRefs.current[selectedId] : null;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [mode, nodeVersion, objects, selectedId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (isTyping) return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        setObjects((current) => current.filter((item) => item.id !== selectedId));
        setSelectedId(null);
      }
      if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId]);

  const setTool = (nextMode: Mode) => {
    setMode(nextMode);
    setSelectedId(null);
  };

  const handleCanvasDown = (event: any) => {
    const stage = event.target.getStage() as Konva.Stage | null;
    const pointer = stage?.getPointerPosition();
    if (!stage || !pointer) return;

    if (mode === 'select') {
      if (event.target === stage) setSelectedId(null);
      return;
    }

    if (mode === 'draw') {
      const id = makeId();
      const stroke: StrokeObject = {
        id,
        type: 'stroke',
        x: pointer.x,
        y: pointer.y,
        points: [0, 0],
        color: strokeColor,
        strokeWidth,
      };
      setObjects((current) => [...current, stroke]);
      drawingIdRef.current = id;
      setSelectedId(null);
      return;
    }

    if (mode === 'text') {
      const id = makeId();
      const text: TextObject = {
        id,
        type: 'text',
        x: pointer.x,
        y: pointer.y,
        text: textDraft.trim() || 'New text',
        fontSize: fontSizeDraft,
        color: strokeColor,
      };
      setObjects((current) => [...current, text]);
      setSelectedId(id);
      setMode('select');
    }
  };

  const handleCanvasMove = (event: any) => {
    const id = drawingIdRef.current;
    if (!id) return;
    const pointer = (event.target.getStage() as Konva.Stage | null)?.getPointerPosition();
    if (!pointer) return;

    setObjects((current) =>
      current.map((item) => {
        if (item.id !== id || item.type !== 'stroke') return item;
        return {
          ...item,
          points: [...item.points, pointer.x - item.x, pointer.y - item.y],
        };
      }),
    );
  };

  const handleCanvasUp = () => {
    drawingIdRef.current = null;
  };

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveMessage('Please choose an image file');
      return;
    }
    if (file.size > 1_200_000) {
      setSaveMessage('Choose an image smaller than 1.2 MB');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setSaveMessage('Could not read that image');
    reader.onload = () => {
      const src = String(reader.result);
      const image = new window.Image();
      image.onerror = () => setSaveMessage('Could not open that image');
      image.onload = () => {
        const scale = Math.min(1, 340 / image.width, 260 / image.height);
        const width = Math.max(24, image.width * scale);
        const height = Math.max(24, image.height * scale);
        const id = makeId();
        const item: ImageObject = {
          id,
          type: 'image',
          src,
          width,
          height,
          x: Math.max(12, (boardSize.width - width) / 2),
          y: Math.max(12, (boardSize.height - height) / 2),
        };
        setObjects((current) => [...current, item]);
        setSelectedId(id);
        setMode('select');
        setSaveMessage('Image added');
      };
      image.src = src;
    };
    reader.readAsDataURL(file);
  };

  const changeColour = (value: string) => {
    setStrokeColor(value);
    if (selectedText) updateObject(selectedText.id, { color: value });
  };

  const changeText = (value: string) => {
    setTextDraft(value);
    if (selectedText) updateObject(selectedText.id, { text: value });
  };

  const changeFontSize = (value: number) => {
    const nextSize = Math.min(120, Math.max(10, value || 10));
    setFontSizeDraft(nextSize);
    if (selectedText) updateObject(selectedText.id, { fontSize: nextSize });
  };

  const removeSelected = () => {
    if (!selectedId) return;
    setObjects((current) => current.filter((item) => item.id !== selectedId));
    setSelectedId(null);
  };

  const clearBoard = () => {
    if (!objects.length) return;
    if (window.confirm('Clear everything from this whiteboard?')) {
      setObjects([]);
      setSelectedId(null);
    }
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-mark">Q</div>
        <div className="brand-copy">
          <h1>QuickBoard</h1>
          <p>Simple online whiteboard</p>
        </div>
        <div className="header-spacer" />
        <div className="save-indicator" title="Your board is stored in this browser">
          <span className="save-dot" />
          {saveMessage}
        </div>
      </header>

      <section className="toolbar" aria-label="Whiteboard tools">
        <div className="tool-group mode-group" aria-label="Modes">
          <button className={`tool-button ${mode === 'select' ? 'active' : ''}`} onClick={() => setTool('select')}>
            <span className="tool-symbol">↖</span> Select
          </button>
          <button className={`tool-button ${mode === 'draw' ? 'active' : ''}`} onClick={() => setTool('draw')}>
            <span className="tool-symbol">〰</span> Draw
          </button>
          <button className={`tool-button ${mode === 'text' ? 'active' : ''}`} onClick={() => setTool('text')}>
            <span className="tool-symbol text-symbol">T</span> Text
          </button>
        </div>

        <div className="toolbar-divider" />

        <div className="tool-group settings-group">
          <label className="control-label color-control" title="Drawing and text colour">
            <span>Colour</span>
            <input aria-label="Colour" type="color" value={strokeColor} onChange={(event) => changeColour(event.target.value)} />
          </label>
          {mode === 'draw' && (
            <label className="control-label range-control">
              <span>Line</span>
              <input aria-label="Line thickness" type="range" min="1" max="14" value={strokeWidth} onChange={(event) => setStrokeWidth(Number(event.target.value))} />
              <strong>{strokeWidth}px</strong>
            </label>
          )}
          {(mode === 'text' || selectedText) && (
            <>
              <label className="control-label text-control">
                <span>Text</span>
                <input
                  aria-label="Text content"
                  type="text"
                  value={selectedText?.text ?? textDraft}
                  onChange={(event) => changeText(event.target.value)}
                  placeholder="Type text, then click the board"
                />
              </label>
              <label className="control-label size-control">
                <span>Size</span>
                <input
                  aria-label="Font size"
                  type="number"
                  min="10"
                  max="120"
                  value={selectedText?.fontSize ?? fontSizeDraft}
                  onChange={(event) => changeFontSize(Number(event.target.value))}
                />
              </label>
            </>
          )}
        </div>

        <div className="toolbar-spacer" />

        <div className="tool-group action-group">
          <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/*" onChange={handleImageUpload} />
          <button className="tool-button image-button" onClick={() => fileInputRef.current?.click()}>
            <span className="tool-symbol">▧</span> Add image
          </button>
          <button className="tool-button danger-button" onClick={removeSelected} disabled={!selectedId} title="Delete selected object">
            Delete
          </button>
          <button className="tool-button clear-button" onClick={clearBoard} disabled={!objects.length}>
            Clear
          </button>
        </div>
      </section>

      <section className="workspace">
        <div className="board-topline">
          <span className="board-name">Untitled board</span>
          <span className="board-hint">
            {mode === 'select' && 'Select an item to move or resize it'}
            {mode === 'draw' && 'Drag across the board to draw'}
            {mode === 'text' && 'Type your text above, then click anywhere on the board'}
          </span>
        </div>
        <div className="board-area" ref={boardAreaRef}>
          <Stage
            ref={stageRef}
            width={boardSize.width}
            height={boardSize.height}
            onMouseDown={handleCanvasDown}
            onTouchStart={handleCanvasDown}
            onMouseMove={handleCanvasMove}
            onTouchMove={handleCanvasMove}
            onMouseUp={handleCanvasUp}
            onTouchEnd={handleCanvasUp}
            onMouseLeave={handleCanvasUp}
          >
            <Layer>
              {objects.map((item) => {
                const selected = selectedId === item.id;
                if (item.type === 'stroke') {
                  return (
                    <Line
                      key={item.id}
                      ref={getNodeRef(item.id)}
                      x={item.x}
                      y={item.y}
                      points={item.points}
                      stroke={item.color}
                      strokeWidth={item.strokeWidth}
                      tension={0.45}
                      lineCap="round"
                      lineJoin="round"
                      draggable={mode === 'select'}
                      listening={mode === 'select'}
                      onClick={() => selectObject(item.id)}
                      onTap={() => selectObject(item.id)}
                      onDragEnd={(event) => updatePosition(item.id, event.target.x(), event.target.y())}
                      onTransformEnd={(event) => finishTransform(item.id, event.target)}
                    />
                  );
                }

                if (item.type === 'text') {
                  return (
                    <KonvaText
                      key={item.id}
                      ref={getNodeRef(item.id)}
                      x={item.x}
                      y={item.y}
                      text={item.text}
                      fontSize={item.fontSize}
                      fontFamily="Arial, sans-serif"
                      fill={item.color}
                      draggable={mode === 'select'}
                      listening={mode === 'select'}
                      onClick={() => selectObject(item.id)}
                      onTap={() => selectObject(item.id)}
                      onDragEnd={(event) => updatePosition(item.id, event.target.x(), event.target.y())}
                      onTransformEnd={(event) => finishTransform(item.id, event.target)}
                    />
                  );
                }

                return (
                  <CanvasImage
                    key={item.id}
                    item={item}
                    mode={mode}
                    selected={selected}
                    nodeRef={getNodeRef(item.id)}
                    select={selectObject}
                    updatePosition={updatePosition}
                    finishTransform={finishTransform}
                  />
                );
              })}
              <Transformer
                ref={transformerRef}
                rotateEnabled={false}
                keepRatio
                anchorSize={9}
                anchorFill="#ffffff"
                anchorStroke="#2563eb"
                borderStroke="#2563eb"
                borderDash={[4, 3]}
                boundBoxFunc={(oldBox, newBox) => {
                  if (Math.abs(newBox.width) < 20 || Math.abs(newBox.height) < 20) return oldBox;
                  return newBox;
                }}
              />
            </Layer>
          </Stage>
          {objects.length === 0 && mode === 'select' && (
            <div className="empty-hint">
              <div className="empty-icon">✎</div>
              <strong>Your board is empty</strong>
              <span>Choose Draw, Text or Add image to get started.</span>
            </div>
          )}
        </div>
      </section>

      <footer className="app-footer">
        <span>QuickBoard MVP</span>
        <span>Works with mouse, touchscreen and stylus</span>
        <span>{objects.length} {objects.length === 1 ? 'object' : 'objects'}</span>
      </footer>
    </main>
  );
}
