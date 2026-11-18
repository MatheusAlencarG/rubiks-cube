import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import { TutorialNavigationContext } from './TutorialNavigationContext';
import { useTutorials } from './useTutorials';

function TutorialNavigationProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { data } = useTutorials();
  const listOfPages = data?.map(item =>
    item.kind === 'overview'
      ? '/tutorial'
      : item.kind === 'parts'
        ? '/tutorial/parts'
        : `/tutorial/step/${item.stepNumber}`
  ) ?? ['/tutorial'];
  const route = location.pathname === '/' ? '/tutorial' : location.pathname;
  const tutorialRoute = route.startsWith('/tutorial') ? route + location.search : null;
  const lastTutorial = useRef('/tutorial');
  useEffect(() => {
    if (tutorialRoute) lastTutorial.current = tutorialRoute;
  }, [tutorialRoute]);
  const currentTutorial = tutorialRoute ?? lastTutorial.current;
  const [tutorialPathname, tutorialQuery] = currentTutorial.split('?');
  const requestedSize = new URLSearchParams(tutorialQuery).get('cube');
  const currentPageIndex = Math.max(0, listOfPages.indexOf(tutorialPathname));
  const pageState = {
    listOfPages,
    currentPageIndex,
    nextPage: listOfPages[currentPageIndex + 1] ?? '',
    prevPage: listOfPages[currentPageIndex - 1] ?? '',
    tutorialPath:
      requestedSize === '4x4' || requestedSize === '5x5'
        ? currentTutorial
        : (listOfPages[currentPageIndex] ?? '/tutorial'),
  };

  return (
    <TutorialNavigationContext.Provider value={{ pageState }}>
      {children}
    </TutorialNavigationContext.Provider>
  );
}

export default TutorialNavigationProvider;
