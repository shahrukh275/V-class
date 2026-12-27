import { useEffect, useState } from 'react';
import { fetchSystemReport, profileLine, summarise, verdictLabel, type SystemReport } from '../system';

const ROWS: { key: 'classroom' | 'maths' | 'voice'; label: string }[] = [
  { key: 'classroom', label: 'ক্লাসরুম / classroom' },
  { key: 'maths', label: 'গণিত সেবা / maths service' },
  { key: 'voice', label: 'কণ্ঠ (ASR/TTS) / voice' },
];

/** What this computer can do, from the launcher's own report. Silent when there is nothing to say. */
export function SystemCard() {
  const [report, setReport] = useState<SystemReport | null>(null);

  useEffect(() => {
    void fetchSystemReport().then(setReport);
  }, []);

  if (!report) return null;

  return (
    <div className="panel system">
      <h3>This computer</h3>
      <small className="muted">
        {report.os.platform} {report.os.arch} · {summarise(report)}
      </small>
      {report.profile && <small className="muted">প্রোফাইল / profile: {profileLine(report.profile)}</small>}
      <div className="system-rows">
        {ROWS.map(({ key, label }) => {
          const verdict = report.verdicts[key];
          const { text, tone } = verdictLabel(verdict.status);
          return (
            <div key={key} className="system-row">
              <span className="system-area">{label}</span>
              <span className={`system-tag ${tone}`}>{text}</span>
              <em>{verdict.wouldNeed ?? verdict.why}</em>
            </div>
          );
        })}
      </div>
      <small className="muted">These verdicts are estimates for choosing hardware, not measurements.</small>
    </div>
  );
}
