import { useEffect, useState } from 'react';
import {
  NO_PACKS_YET,
  bengaliLabel,
  licenceLabel,
  recommendModels,
  type ModelCandidate,
} from '../models';
import { fetchSystemReport, type SystemReport } from '../system';

/**
 * The model table: what speech/AI models could run here, and what stops them.
 *
 * Nothing in this panel installs anything. It exists so a teacher can see the truth before a download
 * is ever offered — and so a release cannot quietly claim a model is present.
 */
export function ModelsCard() {
  const [report, setReport] = useState<SystemReport | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchSystemReport().then((next) => {
      if (alive) setReport(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  const recommendation = recommendModels(report?.ramGB ?? 0);
  const verdictFor = (model: ModelCandidate): string => {
    if (recommendation.fits.some((m) => m.id === model.id)) return 'fits this computer';
    if (recommendation.blockedByLicence.some((m) => m.id === model.id)) return 'licence blocks it';
    return 'too large for this computer';
  };

  return (
    <section className="card models-card">
      <h3>কণ্ঠ ও AI মডেল · speech and AI models</h3>
      <small>{NO_PACKS_YET}</small>
      <small>{recommendation.summary}</small>
      <table>
        <thead>
          <tr>
            <th>model</th>
            <th>for</th>
            <th>size</th>
            <th>RAM</th>
            <th>বাংলা</th>
            <th>licence</th>
            <th>here</th>
          </tr>
        </thead>
        <tbody>
          {[...recommendation.fits, ...recommendation.blockedByLicence, ...recommendation.tooLarge].map((model) => (
            <tr key={model.id} className={verdictFor(model) === 'fits this computer' ? 'model-fits' : 'model-not'}>
              <td>{model.name}</td>
              <td>{model.purpose}</td>
              <td>{model.sizeMb} MB*</td>
              <td>{model.ramMb} MB*</td>
              <td>{bengaliLabel(model.bengali)}</td>
              <td title={model.licenceNote}>{licenceLabel(model.licence)}</td>
              <td>{verdictFor(model)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>* sizes and memory are the publishers' estimates, not measurements on this computer.</small>
    </section>
  );
}
