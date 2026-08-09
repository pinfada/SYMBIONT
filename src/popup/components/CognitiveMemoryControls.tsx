import React, { useCallback, useEffect, useState } from 'react';
import { KnowledgeStore, getCognitivePrivacy, setCognitivePrivacy, type CognitivePrivacySettings } from '@shared/comprehension';
import type { Claim } from '@shared/comprehension';

const button: React.CSSProperties = { border: '1px solid rgba(0,224,255,.25)', borderRadius: 6, background: 'transparent', color: '#67e8f9', padding: '5px 8px', cursor: 'pointer', fontSize: 11 };

export const CognitiveMemoryControls: React.FC = () => {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [privacy, setPrivacyState] = useState<CognitivePrivacySettings>({ paused: false, excludedDomains: [] });
  const [domain, setDomain] = useState('');
  const store = React.useMemo(() => new KnowledgeStore(), []);

  const reload = useCallback(async () => {
    setClaims((await store.load()).all().sort((a, b) => b.lastSeen - a.lastSeen));
    setPrivacyState(await getCognitivePrivacy());
  }, [store]);
  useEffect(() => { void reload(); }, [reload]);

  const updatePrivacy = async (next: CognitivePrivacySettings) => { await setCognitivePrivacy(next); setPrivacyState(next); };
  const addDomain = async () => {
    const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!clean) return;
    await updatePrivacy({ ...privacy, excludedDomains: [...new Set([...privacy.excludedDomains, clean])] });
    setDomain('');
  };
  const exportMemory = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), claims }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'symbiont-memory.json'; anchor.click();
    URL.revokeObjectURL(url);
  };

  return <section style={{ marginTop: 18, padding: 14, border: '1px solid rgba(0,224,255,.15)', borderRadius: 10, background: 'rgba(0,224,255,.04)' }}>
    <h3 style={{ color: '#e1e8ed', fontSize: 14, margin: '0 0 4px' }}>Mémoire cognitive</h3>
    <p style={{ color: '#8899a6', fontSize: 11 }}>{claims.length} croyance(s), conservées uniquement sur cet appareil.</p>
    <label style={{ display: 'flex', justifyContent: 'space-between', color: '#e1e8ed', fontSize: 12, marginBottom: 10 }}>
      Suspendre toute nouvelle lecture
      <input type="checkbox" checked={privacy.paused} onChange={(event) => void updatePrivacy({ ...privacy, paused: event.target.checked })} />
    </label>
    <div style={{ display: 'flex', gap: 5 }}>
      <input value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="domaine à exclure" style={{ minWidth: 0, flex: 1, borderRadius: 6, border: '1px solid rgba(255,255,255,.15)', background: '#0f1419', color: '#e1e8ed', padding: 6 }} />
      <button style={button} onClick={() => void addDomain()}>Exclure</button>
    </div>
    {privacy.excludedDomains.map((item) => <div key={item} style={{ color: '#94a3b8', fontSize: 11, marginTop: 5 }}>{item} <button style={{ ...button, border: 0 }} onClick={() => void updatePrivacy({ ...privacy, excludedDomains: privacy.excludedDomains.filter((d) => d !== item) })}>réautoriser</button><button style={{ ...button, border: 0, color: '#fb7185' }} onClick={() => void store.removeDomain(item).then(reload)}>oublier ses données</button></div>)}
    <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
      <button style={button} onClick={exportMemory}>Exporter</button>
      <button style={{ ...button, color: '#fb7185' }} onClick={() => { if (window.confirm('Effacer définitivement toute la mémoire cognitive et ses murmures ?')) void (async () => {
        await store.clear();
        await chrome.storage.local.remove(['symbiont_surface_journal', 'symbiont_cognitive_murmurs', 'symbiont_diet_log', 'symbiont_navigation_learning_queue']);
        const raw = await chrome.storage.local.get('organism_state');
        if (raw.organism_state) await chrome.storage.local.set({ organism_state: { ...raw.organism_state, knowledgeGained: 0, lastUpdate: Date.now() } });
        await chrome.action?.setBadgeText?.({ text: '' });
        await reload();
      })(); }}>Tout oublier</button>
    </div>
    <details style={{ marginTop: 10 }}>
      <summary style={{ color: '#67e8f9', cursor: 'pointer', fontSize: 12 }}>Inspecter les croyances</summary>
      {claims.slice(0, 100).map((claim) => <div key={claim.id} style={{ padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,.06)', color: '#e1e8ed', fontSize: 11 }}>
        {claim.text}
        <div style={{ color: '#64748b' }}>{claim.sources.join(', ') || 'source inconnue'} · saillance {claim.salience}</div>
        <button style={{ ...button, border: 0, color: '#fb7185', paddingLeft: 0 }} onClick={() => void store.removeClaim(claim.id).then(reload)}>oublier cette croyance</button>
      </div>)}
    </details>
  </section>;
};
