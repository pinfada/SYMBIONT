import React, { useCallback, useEffect, useState } from 'react';
import { CognitiveMurmurStore, getCognitiveStatus, getMurmurFeedback, recordMurmurFeedback, type CognitiveMurmur, type CognitiveStatus, type MurmurFeedback } from '@shared/comprehension';
import { logger } from '@shared/utils/secureLogger';

const labels: Record<CognitiveMurmur['kind'], string> = {
  contredit: 'Une tension apparaît',
  déplace: 'Ton regard se déplace',
  complète: 'Une idée se précise',
  confirme: 'Une idée se confirme',
  nouveau: 'Une graine est assimilée',
};

export const CognitiveMurmurs: React.FC = () => {
  const [murmurs, setMurmurs] = useState<CognitiveMurmur[]>([]);
  const [status, setStatus] = useState<CognitiveStatus | null>(null);
  const [feedback, setFeedback] = useState<Record<string, MurmurFeedback>>({});
  const store = React.useMemo(() => new CognitiveMurmurStore(), []);

  const reload = useCallback(async () => {
    try {
      setMurmurs(await store.load());
      setStatus(await getCognitiveStatus());
      setFeedback(await getMurmurFeedback());
    } catch (error) {
      logger.warn('Lecture des murmures cognitifs échouée', error as Error);
    }
  }, [store]);

  useEffect(() => {
    void reload();
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && (changes.symbiont_cognitive_murmurs || changes.symbiont_cognitive_status || changes.symbiont_cognitive_feedback)) void reload();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [reload]);

  const unread = murmurs.filter((item) => !item.read).length;
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const today = murmurs.filter((item) => item.ts >= todayStart).slice(0, 3);

  const acknowledge = async () => {
    await store.markAllRead();
    await chrome.action?.setBadgeText?.({ text: '' });
    await reload();
  };

  const vote = async (id: string, value: MurmurFeedback) => {
    await recordMurmurFeedback(id, value);
    await reload();
  };

  return (
    <section style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px solid rgba(168,85,247,.35)', background: 'rgba(76,29,149,.14)' }} aria-label="Murmures cognitifs">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ color: '#c4b5fd', fontSize: 13 }}>{today.length ? `🌅 ${today.length} chose${today.length > 1 ? 's' : ''} ont bougé aujourd’hui` : '💭 Activité cognitive'}</strong>
        {unread > 0 && <span style={{ color: '#fff', background: '#7c3aed', borderRadius: 10, padding: '1px 7px', fontSize: 10 }}>{unread}</span>}
      </div>
      {status && <div style={{ color: status.state === 'error' ? '#fb7185' : '#94a3b8', fontSize: 10, marginBottom: 8 }}>● {status.message}{status.queued ? ` · ${status.queued} en attente` : ''}</div>}
      {murmurs.slice(0, 3).map((murmur) => (
        <article key={murmur.id} style={{ opacity: murmur.read ? .68 : 1, marginTop: 8 }}>
          <div style={{ color: '#a78bfa', fontSize: 11 }}>{labels[murmur.kind]}{murmur.domain ? ` · ${murmur.domain}` : ''}</div>
          <div style={{ color: '#e5e7eb', fontSize: 12, lineHeight: 1.4 }}>{murmur.text}</div>
          {murmur.rationale && <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 2 }}>{murmur.rationale}</div>}
          {(murmur.excerpt || murmur.sourceUrl) && <details style={{ marginTop: 4, color: '#94a3b8', fontSize: 10 }}>
            <summary style={{ cursor: 'pointer' }}>Pourquoi ce murmure ?</summary>
            {murmur.excerpt && <div style={{ marginTop: 4, fontStyle: 'italic' }}>« {murmur.excerpt} »</div>}
            {murmur.sourceUrl && <a href={murmur.sourceUrl} target="_blank" rel="noreferrer" style={{ color: '#67e8f9' }}>{murmur.sourceTitle || 'Revoir la source'}</a>}
          </details>}
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button disabled={Boolean(feedback[murmur.id])} onClick={() => void vote(murmur.id, 'useful')} style={{ border: 0, background: 'transparent', color: feedback[murmur.id] === 'useful' ? '#4ade80' : '#94a3b8', cursor: 'pointer', fontSize: 10 }}>✓ Juste</button>
            <button disabled={Boolean(feedback[murmur.id])} onClick={() => void vote(murmur.id, 'wrong')} style={{ border: 0, background: 'transparent', color: feedback[murmur.id] === 'wrong' ? '#fb7185' : '#94a3b8', cursor: 'pointer', fontSize: 10 }}>× À côté</button>
          </div>
        </article>
      ))}
      {unread > 0 && <button onClick={() => void acknowledge()} style={{ marginTop: 10, border: 0, background: 'transparent', color: '#c4b5fd', cursor: 'pointer', fontSize: 11 }}>J’ai entendu</button>}
    </section>
  );
};
