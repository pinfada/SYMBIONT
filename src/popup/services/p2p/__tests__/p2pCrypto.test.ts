/**
 * Chiffrement hybride P2P (RSA-OAEP + AES-GCM).
 *
 * Contexte : l'ancienne implémentation chiffrait directement en RSA-OAEP,
 * plafonné à ~190 octets — tout message plus gros (organism_update…) levait
 * une erreur et repartait EN CLAIR silencieusement. Ces tests verrouillent :
 * 1) le round-trip sur des payloads larges, 2) le fail-closed (jamais de
 * repli en clair), 3) le format d'enveloppe versionné.
 */
import { webcrypto } from 'crypto';
import {
  generateEncryptionKeyPair,
  exportPublicKey,
  importPublicKey,
  hybridEncrypt,
  hybridDecrypt,
  isEncryptedEnvelope,
} from '../p2pCrypto';

beforeAll(() => {
  // jsdom n'expose pas WebCrypto : on branche celui de Node.
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

describe('p2pCrypto — chiffrement hybride', () => {
  it('round-trips a payload far beyond the RSA-OAEP 190-byte limit', async () => {
    // Arrange
    const alice = await generateEncryptionKeyPair();
    const bob = await generateEncryptionKeyPair();
    const bobPublic = await importPublicKey(await exportPublicKey(bob.publicKey));
    const bigPayload = JSON.stringify({
      type: 'organism_update',
      dna: 'ATGC'.repeat(256),
      traits: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`trait${i}`, 0.5])),
    });
    expect(bigPayload.length).toBeGreaterThan(1000);

    // Act
    const envelope = await hybridEncrypt(bobPublic, bigPayload);
    const decrypted = await hybridDecrypt(bob.privateKey, envelope);

    // Assert
    expect(decrypted).toBe(bigPayload);
    // L'enveloppe ne doit jamais contenir le texte en clair
    expect(envelope).not.toContain('organism_update');
    expect(isEncryptedEnvelope(envelope)).toBe(true);
    void alice;
  });

  it('round-trips unicode content', async () => {
    const bob = await generateEncryptionKeyPair();
    const msg = 'Conscience éveillée 🧬🔐 — çà et là';
    const envelope = await hybridEncrypt(bob.publicKey, msg);
    expect(await hybridDecrypt(bob.privateKey, envelope)).toBe(msg);
  });

  it('throws when decrypting with the wrong private key (fail closed, no plaintext echo)', async () => {
    const alice = await generateEncryptionKeyPair();
    const bob = await generateEncryptionKeyPair();
    const envelope = await hybridEncrypt(bob.publicKey, 'secret');

    await expect(hybridDecrypt(alice.privateKey, envelope)).rejects.toThrow();
  });

  it('throws on garbage input instead of returning it verbatim', async () => {
    const bob = await generateEncryptionKeyPair();
    await expect(hybridDecrypt(bob.privateKey, 'pas une enveloppe')).rejects.toThrow();
    await expect(hybridDecrypt(bob.privateKey, '{"v":99}')).rejects.toThrow();
  });

  it('produces distinct ciphertexts for identical plaintexts (fresh key+IV per message)', async () => {
    const bob = await generateEncryptionKeyPair();
    const a = await hybridEncrypt(bob.publicKey, 'même message');
    const b = await hybridEncrypt(bob.publicKey, 'même message');
    expect(a).not.toBe(b);
  });

  it('public key survives export/import round-trip', async () => {
    const bob = await generateEncryptionKeyPair();
    const exported = await exportPublicKey(bob.publicKey);
    expect(typeof exported).toBe('string');
    const reimported = await importPublicKey(exported);
    const envelope = await hybridEncrypt(reimported, 'via clé réimportée');
    expect(await hybridDecrypt(bob.privateKey, envelope)).toBe('via clé réimportée');
  });

  it('isEncryptedEnvelope rejects plaintext and legacy formats', () => {
    expect(isEncryptedEnvelope('hello')).toBe(false);
    expect(isEncryptedEnvelope(JSON.stringify({ foo: 1 }))).toBe(false);
    expect(isEncryptedEnvelope('')).toBe(false);
  });
});
