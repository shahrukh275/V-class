import { useCallback, useEffect, useState } from 'react';
import { gatewayAvailable } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';
import { clearHands, fetchHands, lowerHand, type RaisedHand } from '../hands';

function timeLabel(at: number): string {
  try {
    return new Date(at).toLocaleTimeString();
  } catch {
    return '';
  }
}

/** Teacher-side waiting list. The room link is the student credential; names are self-declared. */
export function HandsPanel() {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [gateway, setGateway] = useState(false);
  const [hands, setHands] = useState<RaisedHand[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    void gatewayAvailable().then((ok) => {
      if (!cancelled) setGateway(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const refresh = useCallback(async () => {
    if (!gateway) return;
    setHands(await fetchHands());
  }, [gateway]);

  useEffect(() => {
    if (!gateway) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [gateway, refresh]);

  if (!online || !gateway) return null;

  const lower = async (name: string) => {
    try {
      setHands(await lowerHand(name));
    } catch (err) {
      setNote(`নামানো যায়নি · could not lower: ${err instanceof Error ? err.message : 'unknown'}`);
    }
  };

  const clear = async () => {
    try {
      await clearHands();
      setHands([]);
      setNote('');
    } catch (err) {
      setNote(`মুছতে পারিনি · could not clear: ${err instanceof Error ? err.message : 'unknown'}`);
    }
  };

  return (
    <section className="panel class-hands">
      <header>
        <h3>✋ হাত তোলা · Raised hands</h3>
        <small>{hands.length ? `${hands.length} জন অপেক্ষায় · ${hands.length} waiting` : 'কেউ হাত তোলেনি · nobody waiting'}</small>
      </header>
      {hands.length > 0 && (
        <ul className="hands-list">
          {hands.map((hand) => (
            <li key={hand.name}>
              <strong>{hand.name}</strong>
              <small>{timeLabel(hand.at)}</small>
              <button type="button" onClick={() => void lower(hand.name)}>
                নামাও · lower
              </button>
            </li>
          ))}
        </ul>
      )}
      {hands.length > 0 && (
        <button type="button" onClick={() => void clear()}>
          সব নামাও · clear all
        </button>
      )}
      {note && <small role="status">{note}</small>}
    </section>
  );
}
