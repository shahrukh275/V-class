/**
 * Finds the optional local AI service once per window and attaches it to the classroom.
 *
 * Nothing here is required for teaching: without the service the classroom keeps its own exact
 * engine. The result of the probe is reported so the teacher can see which engine is answering.
 */
import { aiBaseFrom, makeAiClient, probeAiService, type AiClient } from './engine/ai-client';
import type { Classroom } from './engine/classroom';

export type AiStatus = 'checking' | 'ready' | 'absent';

export async function attachAiService(classroom: Classroom, search = window.location.search): Promise<AiStatus> {
  const base = aiBaseFrom(search, document);
  if (!base) return 'absent';
  if (!(await probeAiService(base))) return 'absent';
  const client: AiClient = makeAiClient(base);
  classroom.setAiService({ math: client.solve, intent: client.classify });
  return 'ready';
}
