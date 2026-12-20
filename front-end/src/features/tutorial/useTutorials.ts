import { useContext } from 'react';
import useSWR from 'swr';
import { useLocation } from 'react-router-dom';
import type { CubeType } from '@rubiks/cube-engine';
import { PreferencesContext } from '../preferences/PreferencesContext';
import { listAll } from '../../shared/api/strapiClient';
import type { Tutorial } from './tutorialTypes';

export function tutorialCubeType(search: string): CubeType {
  const size = new URLSearchParams(search).get('cube');
  return size === '4x4' || size === '5x5' ? size : '3x3';
}

export function useTutorials(cubeType?: CubeType) {
  const { currentLanguage } = useContext(PreferencesContext).language;
  const { search } = useLocation();
  const locale = currentLanguage === 'pt-br' ? 'pt-BR' : 'en-US';
  const size = cubeType ?? tutorialCubeType(search);
  return useSWR(['tutorials', locale, size], ([, language, type]: string[]) =>
    listAll<Tutorial>(
      'tutorials',
      null,
      `locale=${language}&sort[0]=displayOrder:asc&filters[cubeType][$eq]=${type}`
    )
  );
}
