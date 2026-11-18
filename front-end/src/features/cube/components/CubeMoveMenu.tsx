import { Eye, EyeOff, Undo2 } from 'lucide-react';
import { layers } from '@rubiks/cube-engine';
import type { Face } from '@rubiks/cube-engine';
import { buttonClass } from '../../../shared/ui/controlStyles';
import { displayKey } from '../../preferences/preferences';
import type { KeyboardBindings } from '../../preferences/preferences';
import type { CubeSession } from '../model/CubeSession';
import { faceActions } from './CubeHints';
import { appearanceKeys } from './GridCubeView';

const faces = ['U', 'D', 'L', 'R', 'F', 'B'] as const;
const menuActionClass = `${buttonClass} inline-flex items-center gap-1 !px-1.5 !py-1 !text-[11px]`;
const names = {
  U: ['Cima', 'Top'],
  D: ['Base', 'Bottom'],
  L: ['Esquerda', 'Left'],
  R: ['Direita', 'Right'],
  F: ['Frente', 'Front'],
  B: ['Trás', 'Back'],
};

export default function CubeMoveMenu({
  session,
  depth,
  setDepth,
  onTurn,
  onUndo,
  busy,
  visible,
  onToggle,
  bindings,
  en,
}: {
  session: CubeSession;
  depth: number;
  setDepth: (depth: number) => void;
  onTurn: (face: Face, depth: number, inverse: boolean) => void;
  onUndo: () => void;
  busy: boolean;
  visible: boolean;
  onToggle: () => void;
  bindings: KeyboardBindings;
  en: boolean;
}) {
  const size = Number(session.cubeType[0]);
  return (
    <section
      data-cube-controls
      aria-label={en ? 'Cube moves' : 'Movimentos do cubo'}
      className="box-border w-full space-y-1.5 rounded-xl border border-solid border-detail bg-canvas p-2 text-xs text-on-canvas shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <button
          type="button"
          className={menuActionClass}
          disabled={busy || !session.canUndo}
          onClick={onUndo}
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          {en ? 'Undo' : 'Desfazer'}
        </button>
        <div className="flex items-center gap-1.5">
          {size > 3 && (
            <label className="flex items-center gap-1">
              {en ? 'Layer' : 'Camada'}
              <select
                data-cube-layer
                className="rounded border border-solid border-detail bg-surface p-0.5 text-[11px] text-ink"
                value={depth}
                disabled={busy}
                onChange={event => setDepth(Number(event.target.value))}
              >
                {Array.from({ length: layers(size) }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {index === 0 ? (en ? 'Outer' : 'Externa') : index + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className={menuActionClass}
            aria-expanded={visible}
            aria-controls="cube-move-buttons"
            onClick={onToggle}
          >
            {visible ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {visible
              ? en
                ? 'Hide moves'
                : 'Ocultar movimentos'
              : en
                ? 'Show moves'
                : 'Mostrar movimentos'}
          </button>
        </div>
      </div>
      {visible && (
        <div id="cube-move-buttons" className="space-y-1">
          {[false, true].map(inverse => (
            <div
              key={String(inverse)}
              className="grid grid-cols-[3.25rem_repeat(6,minmax(0,1fr))] gap-1"
            >
              <span className="self-center text-[10px] font-semibold text-muted-ink">
                {inverse ? (en ? 'Inverse' : 'Inverso') : en ? 'Clockwise' : 'Horário'}
              </span>
              {faces.map(face => {
                const command = (depth > 1 ? String(depth) : '') + face + (inverse ? "'" : '');
                const name = names[face][en ? 1 : 0];
                const key = displayKey(bindings[faceActions[face]]);
                return (
                  <button
                    key={face}
                    type="button"
                    className="flex min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-md border border-solid border-detail bg-surface px-0.5 py-1 text-ink hover:border-accent focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={busy}
                    aria-label={`${name} ${command}`}
                    title={`${name} · ${inverse ? 'Shift + ' : ''}${key}`}
                    onClick={() => onTurn(face, depth, inverse)}
                  >
                    <span className="flex items-center gap-1 font-bold">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full border border-solid border-detail"
                        style={{ backgroundColor: session.appearance[appearanceKeys[face]] }}
                      />
                      {command}
                    </span>
                    <span className="max-w-full truncate text-[9px] text-muted-ink mobile:sr-only">
                      {name}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
