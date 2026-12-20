import React, { useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { PreferencesContext } from '../preferences/PreferencesContext';
import { tutorialCubeType, useTutorials } from './useTutorials';
import TutorialContentState, { RichText } from './TutorialContentState';
import {
  ACTIONS,
  actionLabel,
  displayKey,
  KeyboardAction,
  UiPreferences,
} from '../preferences/preferences';

const faceActions = ACTIONS.slice(0, 6);
const viewActions = ACTIONS.slice(6, -1);
const keyClass =
  'inline-block min-w-[28px] rounded border border-solid border-accent bg-canvas px-2 py-1 text-center text-sm font-bold text-accent';

function TutorialOverviewPage() {
  const { data, error, isLoading, mutate } = useTutorials();
  const { search } = useLocation();
  const size = tutorialCubeType(search);
  const {
    language: { currentLanguage },
    preferences: { ui },
  } = useContext(PreferencesContext);

  const overview = data?.find(item => item.kind === 'overview');
  const en = currentLanguage === 'en-us';

  if (!overview)
    return <TutorialContentState loading={isLoading} error={error} empty retry={mutate} />;

  return (
    <div className="tutorialContainer box-border flex w-full flex-1 flex-col gap-5 overflow-auto px-[35px] py-5 mobile:px-5">
      <h2 className="m-0 text-center font-medium">{overview.title}</h2>
      <div className="tutorialDescription text-center">
        <RichText value={overview.description} />
      </div>
      <p className="m-0 text-center">
        {en
          ? 'F, R, U, L, D and B are the move-menu labels for front, right, top, left, bottom and back. An apostrophe indicates an inverse turn. A 2 after the face means two quarter turns. The comma-separated formulas use your current keyboard bindings in the default orientation.'
          : 'F, R, U, L, D e B são as letras do menu de movimentos para frente, direita, cima, esquerda, base e trás. O apóstrofo indica um giro inverso. Um 2 após a face indica dois giros. As fórmulas separadas por vírgulas usam seus atalhos atuais na orientação padrão.'}
      </p>
      {size !== '3x3' && (
        <p className="m-0 text-center">
          {en
            ? 'Select Outer for an unprefixed face turn, or layer 2 for a move such as 2R. Rw means R followed by 2R in the same direction; Rw2 means R2 followed by 2R2. Always check the selected layer before the next move.'
            : 'Selecione Externa para um giro sem prefixo, ou a camada 2 para um movimento como 2R. Rw significa R seguido de 2R no mesmo sentido; Rw2 significa R2 seguido de 2R2. Confira a camada selecionada antes de cada movimento.'}
        </p>
      )}
      <section className="space-y-2 text-center">
        <h3 className="m-0">{en ? 'Orientation of the formulas' : 'Orientação das fórmulas'}</h3>
        <p className="m-0">
          {en
            ? 'The arrows rotate the camera. The move menu and keyboard faces keep their original positions. With yellow on top and white on the bottom, use the row matching the face you want to treat as the front of the diagram. U and D stay the same. Keep the inverse signs and number of turns.'
            : 'As setas giram a câmera. As faces do menu e do teclado mantêm suas posições originais. Com amarelo em cima e branco embaixo, use a linha da face que deseja considerar como a frente do desenho. U e D continuam iguais. Preserve os sinais inversos e a quantidade de giros.'}
        </p>
        <table className="mx-auto w-full max-w-md border-collapse text-sm [&_td]:border [&_td]:border-solid [&_td]:border-detail [&_td]:p-1 [&_th]:border [&_th]:border-solid [&_th]:border-detail [&_th]:p-1">
          <thead>
            <tr>
              <th>{en ? 'Front in diagram' : 'Frente no desenho'}</th>
              <th>F</th>
              <th>R</th>
              <th>B</th>
              <th>L</th>
            </tr>
          </thead>
          <tbody>
            {[
              [en ? 'Red / F' : 'Vermelho / F', 'F', 'R', 'B', 'L'],
              [en ? 'Green / R' : 'Verde / R', 'R', 'B', 'L', 'F'],
              [en ? 'Orange / B' : 'Laranja / B', 'B', 'L', 'F', 'R'],
              [en ? 'Blue / L' : 'Azul / L', 'L', 'F', 'R', 'B'],
            ].map(([label, ...faces]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {faces.map((face, index) => (
                  <td key={index}>{face}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 text-sm">
          {en
            ? 'Use the face letters if you changed the cube colors.'
            : 'Use as letras das faces se personalizou as cores do cubo.'}
        </p>
      </section>
      {size !== '3x3' && (
        <section className="space-y-2 text-center">
          <h3 className="m-0">
            {en ? 'Reorienting the whole cube' : 'Reorientando o cubo inteiro'}
          </h3>
          <p className="m-0">
            {en
              ? 'During reduction you may need a different pair of faces on top and in front. To physically reorient the cube in the game, turn all layers of the same axis in the same direction. Reverse every turn for the opposite rotation.'
              : 'Durante a redução, pode ser necessário trocar as faces que ficam em cima e na frente. Para reorientar fisicamente o cubo no jogo, gire todas as camadas de um mesmo eixo no mesmo sentido. Inverta todos os giros para a rotação contrária.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <kbd className={keyClass}>{size === '4x4' ? "R 2R 2L' L'" : "R 2R 3R 2L' L'"}</kbd>
            <kbd className={keyClass}>{size === '4x4' ? "U 2U 2D' D'" : "U 2U 3U 2D' D'"}</kbd>
            <kbd className={keyClass}>{size === '4x4' ? "F 2F 2B' B'" : "F 2F 3F 2B' B'"}</kbd>
          </div>
        </section>
      )}
      <p className="m-0 text-center">
        <kbd className={keyClass}>{displayKey(ui.keyboardBindings.pause)}</kbd>{' '}
        {en ? 'pauses or resumes the timer.' : 'pausa ou retoma o cronômetro.'}
      </p>
      <p className="m-0 text-center">
        {en
          ? 'Each face command turns it 90°. These are your current keyboard controls:'
          : 'Cada comando de face gira 90°. Estes são os seus comandos atuais:'}
      </p>
      <div className="tutorialContent grid grid-cols-2 gap-5 mobile:grid-cols-1">
        <KeyboardCommands
          title={en ? 'Cube faces' : 'Faces do cubo'}
          actions={faceActions}
          bindings={ui.keyboardBindings}
          en={en}
        />
        <KeyboardCommands
          title={en ? 'View rotation' : 'Rotação da visualização'}
          actions={viewActions}
          bindings={ui.keyboardBindings}
          en={en}
        />
      </div>
      <p className="m-0 text-center">
        <kbd className={keyClass}>Shift</kbd> +{' '}
        {en
          ? 'a face key performs its inverse move. View rotations do not change the logical cube state.'
          : 'a tecla de uma face faz o movimento inverso. Girar a visualização não altera o estado lógico do cubo.'}
      </p>
      <p className="m-0 text-center">
        {en
          ? 'Change controls and appearance in settings. Keyboard shortcuts are paused while settings or input fields are active.'
          : 'Altere os comandos e o tema nas configurações. Os atalhos ficam pausados enquanto as configurações ou campos de entrada estão ativos.'}
      </p>
      <p className="m-0 text-center">
        {en
          ? 'Sign in to save and resume games, manage appearance presets and record solved attempts in “Games and appearance”.'
          : 'Entre na sua conta para salvar e retomar partidas, gerenciar presets de aparência e registrar tentativas resolvidas em “Partidas e aparência”.'}
      </p>
    </div>
  );
}

interface KeyboardCommandsProps {
  title: string;
  actions: KeyboardAction[];
  bindings: UiPreferences['keyboardBindings'];
  en: boolean;
}

function KeyboardCommands({ title, actions, bindings, en }: KeyboardCommandsProps) {
  return (
    <section className="flex flex-col items-center">
      <h3 className="mt-0">{title}</h3>
      <dl className="m-0 grid grid-cols-[80px_1fr] gap-x-3 gap-y-2">
        {actions.map(action => (
          <React.Fragment key={action}>
            <dt>
              <kbd className={keyClass}>{displayKey(bindings[action])}</kbd>
            </dt>
            <dd className="m-0">{actionLabel(action, en)}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}

export default TutorialOverviewPage;
