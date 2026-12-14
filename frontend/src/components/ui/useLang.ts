import { useSyncExternalStore } from 'react';
import { getLang, subscribeLang, type Lang } from '../../core/i18n';

/** Re-renders the component when the language changes; returns the active one. */
export const useLang = (): Lang => useSyncExternalStore(subscribeLang, getLang, getLang);
