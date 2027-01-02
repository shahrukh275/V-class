import { useEffect, useRef, useState } from 'react';
import {
  claimIdentity,
  loadIdentity,
  loadRoster,
  joinViaGateway,
  saveIdentity,
  clearIdentity,
  type StudentIdentity,
} from '../roster';

/**
 * The student's side of the roll (ADR-116): type the six-character code once and the device remembers the name, so
 * a check-in, a quiz and a homework paper all land on the same student.
 */
export function JoinCard({
  room,
  initialCode,
  onJoined,
}: {
  room: string;
  /** The code a printed card carried in the link; claimed once, so a scan joins and names the child in one step. */
  initialCode?: string;
  onJoined?: (identity: StudentIdentity) => void;
}) {
  const [identity, setIdentity] = useState<StudentIdentity | null>(() => loadIdentity(room));
  const [code, setCode] = useState(initialCode ?? '');
  const [note, setNote] = useState('');
  const auto = useRef(false);

  const join = async (typed: string = code) => {
    // the gateway answers the name and a token when the class runs on a server roll (ADR-117)
    const claimedOnServer = await joinViaGateway(typed);
    if (claimedOnServer) {
      saveIdentity(room, claimedOnServer);
      setIdentity(claimedOnServer);
      setCode('');
      setNote(`স্বাগতম · welcome, ${claimedOnServer.name}`);
      onJoined?.(claimedOnServer);
      return;
    }
    const roster = loadRoster(room);
    if (!roster) {
      setNote('শিক্ষক এখনো রোল বানাননি · the teacher has not made the roll yet');
      return;
    }
    const claimed = claimIdentity(roster, typed);
    if (!claimed) {
      setNote('কোডটি মেলেনি · that code is not on the roll');
      return;
    }
    saveIdentity(room, claimed);
    setIdentity(claimed);
    setCode('');
    setNote(`স্বাগতম · welcome, ${claimed.name}`);
    onJoined?.(claimed);
  };

  useEffect(() => {
    // a card's code is claimed once, and only while this device has no name for the class yet
    if (auto.current || identity || !initialCode) return;
    auto.current = true;
    setCode(initialCode);
    void join(initialCode);
  }, [identity, initialCode]);

  const leave = () => {
    clearIdentity(room);
    setIdentity(null);
    setNote('এই ডিভাইস থেকে নাম মুছে গেল · the name is cleared from this device');
  };

  if (identity) {
    return (
      <div className="join-card joined">
        <span className="join-name">🧾 {identity.name}</span>
        <button type="button" className="chip" onClick={leave} title="এই ডিভাইস থেকে নাম মুছুন · clear this device">
          ✕
        </button>
      </div>
    );
  }

  return (
    <div className="join-card">
      <input
        className="chip"
        value={code}
        onChange={(event) => setCode(event.target.value.toUpperCase())}
        placeholder="কোড · code"
        aria-label="যোগ দেওয়ার কোড · join code"
        maxLength={8}
      />
      <button type="button" className="chip" onClick={() => void join()}>
        যোগ দাও · Join
      </button>
      {note && <span className="join-note">{note}</span>}
    </div>
  );
}
