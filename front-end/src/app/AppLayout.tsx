import React, { Suspense, useContext } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';

import AppHeader from './AppHeader';
import AppFooter from './AppFooter';
import AccountDialog from '../features/account/AccountDialog';
import PreferencesDialog from '../features/preferences/PreferencesDialog';
import TutorialNavigationProvider from '../features/tutorial/TutorialNavigationProvider';
import { PreferencesContext } from '../features/preferences/PreferencesContext';
import CubeSizeSelector from '../shared/ui/CubeSizeSelector';

function AppLayout() {
  const { currentLanguage, allLanguages } = useContext(PreferencesContext).language;
  const { projectTitle } = allLanguages[currentLanguage].global;
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const requestedSize = new URLSearchParams(search).get('cube');
  const tutorialSize = requestedSize === '4x4' || requestedSize === '5x5' ? requestedSize : '3x3';
  const tutorial =
    pathname === '/' || pathname === '/tutorial' || pathname.startsWith('/tutorial/');
  const en = currentLanguage === 'en-us';

  return (
    <div className="pageRender relative box-border flex h-[100svh] w-full flex-col items-center gap-3 py-4">
      <AccountDialog />
      <PreferencesDialog />
      <h1 className="projectTitle m-0 shrink-0 text-center text-[clamp(1.1rem,3vw,2rem)] font-normal capitalize text-on-canvas mobile:max-w-[calc(100%-110px)] mobile:text-sm">
        {projectTitle}
      </h1>
      <div className="pageContainer flex min-h-0 w-[70vw] flex-1 flex-col items-center justify-between overflow-hidden rounded-[15px] border-2 border-solid border-accent bg-surface short-screen:w-[90vw] mobile:w-[90vw]">
        <TutorialNavigationProvider>
          <AppHeader />
          {tutorial && (
            <div className="flex w-full justify-center pb-2">
              <CubeSizeSelector
                value={tutorialSize}
                label={en ? 'Tutorial cube size' : 'Tamanho do cubo no tutorial'}
                onChange={type => {
                  if (type !== tutorialSize)
                    navigate(type === '3x3' ? '/tutorial' : `/tutorial?cube=${type}`);
                }}
              />
            </div>
          )}
          <Suspense
            fallback={
              <p role="status">{currentLanguage === 'en-us' ? 'Loading…' : 'Carregando…'}</p>
            }
          >
            {tutorial && tutorialSize !== '3x3' ? (
              <section
                aria-label={`Tutorial ${tutorialSize}`}
                className="flex w-full flex-1 items-center justify-center"
              >
                <h2 className="text-lg font-semibold">Tutorial {tutorialSize}</h2>
              </section>
            ) : (
              <Outlet />
            )}
          </Suspense>
          <AppFooter />
        </TutorialNavigationProvider>
      </div>
    </div>
  );
}

export default AppLayout;
