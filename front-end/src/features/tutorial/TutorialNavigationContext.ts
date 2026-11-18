import { createContext } from 'react';
export interface PageState {
  currentPageIndex: number;
  listOfPages: string[];
  nextPage: string;
  prevPage: string;
  tutorialPath: string;
}
export const TutorialNavigationContext = createContext<{ pageState: PageState }>({
  pageState: {
    currentPageIndex: 0,
    listOfPages: ['/tutorial'],
    nextPage: '',
    prevPage: '',
    tutorialPath: '/tutorial',
  },
});
