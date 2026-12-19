/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useRef } from 'react';
import { mountStudio } from './studio/engine.ts';

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    return mountStudio(el);
  }, []);

  return <div ref={rootRef} className="flex flex-col flex-1 min-h-0 w-full h-full" />;
}
