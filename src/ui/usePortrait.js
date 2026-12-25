import { useSyncExternalStore } from 'react'

const query = window.matchMedia('(orientation: portrait)')
const subscribe = (fn) => {
  query.addEventListener('change', fn)
  return () => query.removeEventListener('change', fn)
}

export const usePortrait = () => useSyncExternalStore(subscribe, () => query.matches)
