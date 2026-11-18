import React, { useContext, useId, useState } from 'react';
import { Keyboard, Lightbulb, Palette } from 'lucide-react';
import { buttonClass, inputClass } from '../../shared/ui/controlStyles';
import { PreferencesContext } from './PreferencesContext';
import SettingsSection from './SettingsSection';
import {
  ACTIONS,
  actionLabel,
  DEFAULT_BINDINGS,
  displayKey,
  KeyboardAction,
  normalizeKey,
  rebind,
  ThemeMode,
} from './preferences';

const shortcutGroups = [
  {
    label: ['Giros das faces · 3x3, 4x4 e 5x5', 'Face turns · 3x3, 4x4 and 5x5'],
    actions: ACTIONS.slice(0, 6),
  },
  { label: ['Visualização', 'View'], actions: ACTIONS.slice(6, 10) },
  { label: ['Cronômetro', 'Timer'], actions: ACTIONS.slice(10) },
];

export default function PreferenceSections() {
  const {
    language: { currentLanguage },
    preferences: { ui, update, loading },
  } = useContext(PreferencesContext);

  const en = currentLanguage === 'en-us';
  const themeId = useId();
  const [keyError, setKeyError] = useState('');

  const colors = [
    ['themePrimaryColor', en ? 'Page background' : 'Fundo da página'],
    ['themeSurfaceColor', en ? 'Panels' : 'Painéis'],
    ['themeSecondaryColor', en ? 'Text' : 'Texto'],
    ['themeAccentColor', en ? 'Accent' : 'Destaque'],
  ] as const;

  function saveColors(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    update({
      themeMode: 'custom',
      themePrimaryColor: String(form.get('themePrimaryColor')),
      themeSurfaceColor: String(form.get('themeSurfaceColor')),
      themeSecondaryColor: String(form.get('themeSecondaryColor')),
      themeAccentColor: String(form.get('themeAccentColor')),
    });
  }

  function assignShortcut(action: KeyboardAction, event: React.KeyboardEvent<HTMLInputElement>) {
    if (
      ['Tab', 'Escape', 'Shift'].includes(event.key) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    const key = normalizeKey(event.key);

    if (!key) {
      setKeyError(en ? 'Use a letter, number or arrow key.' : 'Use uma letra, número ou seta.');
      return;
    }

    setKeyError('');
    update({ keyboardBindings: rebind(ui.keyboardBindings, action, key) });
  }

  function resetShortcuts() {
    setKeyError('');
    update({ keyboardBindings: { ...DEFAULT_BINDINGS } });
  }

  return (
    <>
      <SettingsSection title={en ? 'Theme' : 'Tema'} icon={Palette}>
        <label htmlFor={themeId}>{en ? 'Appearance' : 'Aparência'}</label>
        <select
          id={themeId}
          className={inputClass}
          value={ui.themeMode}
          onChange={event => update({ themeMode: event.target.value as ThemeMode })}
        >
          <option value="dark">{en ? 'Dark' : 'Escuro'}</option>
          <option value="light">{en ? 'Light' : 'Claro'}</option>
          <option value="custom">{en ? 'Custom' : 'Personalizado'}</option>
        </select>
        {ui.themeMode === 'custom' && (
          <form
            key={colors.map(([key]) => ui[key]).join()}
            className="mt-3 grid grid-cols-2 gap-3"
            onSubmit={saveColors}
          >
            {colors.map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  className={`${inputClass} h-10`}
                  type="color"
                  name={key}
                  defaultValue={ui[key]}
                />
              </label>
            ))}
            <button className={`${buttonClass} col-span-2`} disabled={loading}>
              {en ? 'Apply colors' : 'Aplicar cores'}
            </button>
          </form>
        )}
      </SettingsSection>
      <SettingsSection title={en ? 'Keyboard controls' : 'Comandos do teclado'} icon={Keyboard}>
        <p>
          {en
            ? 'Choose a field and press a key. Shift reverses a turn. On 4x4 and 5x5, select the layer on the game screen before using the same face shortcuts.'
            : 'Selecione um campo e pressione uma tecla. Shift inverte o giro. No 4x4 e no 5x5, escolha a camada na tela do jogo e use os mesmos atalhos de face.'}
        </p>
        <div className="space-y-3">
          {shortcutGroups.map(({ label, actions }) => (
            <fieldset
              key={label[0]}
              className="m-0 min-w-0 rounded-lg border border-solid border-detail p-3"
            >
              <legend className="px-1 font-semibold">{label[en ? 1 : 0]}</legend>
              <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
                {actions.map(action => {
                  const label = actionLabel(action, en);

                  return (
                    <label key={action}>
                      {label}
                      <input
                        className={`${inputClass} text-center`}
                        readOnly
                        aria-label={label}
                        value={displayKey(ui.keyboardBindings[action])}
                        onKeyDown={event => assignShortcut(action, event)}
                      />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {keyError && <p role="alert">{keyError}</p>}
        <button className={`${buttonClass} mt-3`} onClick={resetShortcuts}>
          {en ? 'Reset keyboard controls' : 'Restaurar comandos padrão'}
        </button>
      </SettingsSection>
      <SettingsSection title={en ? 'Hints' : 'Dicas'} icon={Lightbulb}>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={ui.hintsEnabled}
            onChange={event => update({ hintsEnabled: event.target.checked })}
          />
          {en ? 'Hints mode' : 'Modo dicas'}
        </label>
        <p>
          {en
            ? 'Shows the face shortcuts and the current tutorial step next to the cube.'
            : 'Mostra os atalhos de face e a etapa atual do tutorial ao lado do cubo.'}
        </p>
      </SettingsSection>
    </>
  );
}
