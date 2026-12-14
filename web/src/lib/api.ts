import { useEffect, useRef } from 'react';
import type { Message, Snapshot } from './types';

export async function fetchSnapshot(): Promise<Snapshot> {
  const res = await fetch('/api/bootstrap', { cache: 'no-store' });
  if (!res.ok) throw new Error(`bootstrap ${res.status}`);
  return res.json();
}

type LiveHandler = (payload: {
  messages?: Message[];
  stats?: Snapshot['live'];
}) => void;

export function useLive(onEvent: LiveHandler) {
  const ref = useRef(onEvent);
  ref.current = onEvent;

  useEffect(() => {
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      es = new EventSource('/api/events');
      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === 'conversation') {
            ref.current({ messages: data.messages });
          } else if (data.type === 'hello' || data.type === 'state') {
            ref.current({ stats: data.state?.live });
          }
        } catch {
          /* ignore malformed frame */
        }
      };
      es.onerror = () => {
        es?.close();
        if (!closed) retry = setTimeout(connect, 2500);
      };
    };

    connect();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      es?.close();
    };
  }, []);
}
