import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import { TutorialNavigationContext } from './TutorialNavigationContext';
import { tutorialCubeType, useTutorials } from './useTutorials';
import { useCubeSession } from '../cube/state/CubeSessionContext';

function TutorialNavigationProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { session, selectCubeType } = useCubeSession();
  const route = location.pathname === '/' ? '/tutorial' : location.pathname;
  const tutorialRoute = route.startsWith('/tutorial') ? route + location.search : null;
  const size = tutorialRoute ? tutorialCubeType(location.search) : session.cubeType;
  const lastTutorial = useRef('/tutorial');
  useEffect(() => {
    if (tutorialRoute) lastTutorial.current = tutorialRoute;
  }, [tutorialRoute]);
  useEffect(() => {
    if (tutorialRoute && session.cubeType !== size) {
      selectCubeType(size, { interruptAnimation: true });
    }
  }, [tutorialRoute, size, session.cubeType, selectCubeType]);

  const [lastPathname, lastQuery = ''] = lastTutorial.current.split('?');
  const tutorialPathname = tutorialRoute
    ? route
    : tutorialCubeType(lastQuery) === size
      ? lastPathname
      : '/tutorial';
  const { data } = useTutorials(size);
  const query = size === '3x3' ? '' : `?cube=${size}`;
  const listOfPages = (
    data?.map(item =>
      item.kind === 'overview'
        ? '/tutorial'
        : item.kind === 'parts'
          ? '/tutorial/parts'
          : `/tutorial/step/${item.stepNumber}`
    ) ?? ['/tutorial']
  ).map(page => page + query);
  const currentPage = tutorialPathname + query;
  const currentPageIndex = Math.max(0, listOfPages.indexOf(currentPage));
  const pageState = {
    listOfPages,
    currentPageIndex,
    nextPage: listOfPages[currentPageIndex + 1] ?? '',
    prevPage: listOfPages[currentPageIndex - 1] ?? '',
    tutorialPath:
      data && !listOfPages.includes(currentPage)
        ? (listOfPages[0] ?? '/tutorial' + query)
        : currentPage,
  };

  return (
    <TutorialNavigationContext.Provider value={{ pageState }}>
      {children}
    </TutorialNavigationContext.Provider>
  );
}

export default TutorialNavigationProvider;
