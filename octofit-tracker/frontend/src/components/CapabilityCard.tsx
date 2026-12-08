import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Props = {
  title: string;
  description: string;
  endpoint: string;
  dataKey: string;
  emptyMessage: string;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; items: Record<string, unknown>[] };

function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(displayValue).join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value ?? '');
}

export function CapabilityCard({ title, description, endpoint, dataKey, emptyMessage }: Props) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    getJson<Record<string, unknown>>(endpoint)
      .then((response) => {
        const items = response[dataKey];
        if (!Array.isArray(items) || items.some((item) => !item || typeof item !== 'object')) {
          throw new Error(`Invalid ${dataKey} response`);
        }
        if (active) setState({ status: 'loaded', items: items as Record<string, unknown>[] });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [dataKey, endpoint]);

  return (
    <section className="card h-100">
      <div className="card-body">
        <h2 className="h4">{title}</h2>
        <p>{description}</p>
        {state.status === 'loading' && <p role="status">Loading {title.toLowerCase()}...</p>}
        {state.status === 'error' && <p role="alert">Unable to load {title.toLowerCase()}. Please try again.</p>}
        {state.status === 'loaded' && state.items.length === 0 && <p>{emptyMessage}</p>}
        {state.status === 'loaded' && state.items.length > 0 && (
          <ul className="list-group">
            {state.items.map((item, index) => (
              <li className="list-group-item" key={`${String(item._id ?? '')}-${index}`}>
                {Object.entries(item).map(([key, value]) => (
                  <span className="me-3" key={key}>
                    <strong>{key}:</strong> {displayValue(value)}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
