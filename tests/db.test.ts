import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { openDatabase, getAll, putRecord, deleteRecord, countIndex } from '../src/store/db.js';

beforeAll(() => {
  globalThis.indexedDB = new IDBFactory() as unknown as IDBFactory;
});

afterAll(() => {
  delete (globalThis as any).indexedDB;
});

describe('db', () => {
  it('opens the database and creates the stores', async () => {
    const db = await openDatabase();
    expect(db.objectStoreNames.contains('feeds')).toBe(true);
    expect(db.objectStoreNames.contains('articles')).toBe(true);
    expect(db.objectStoreNames.contains('settings')).toBe(true);
  });

  it('adds and reads a record', async () => {
    const db = await openDatabase();
    await putRecord('feeds', { id: 1, url: 'https://a.com/feed', title: 'A', description: '', siteUrl: '', iconUrl: '', lastFetchedAt: 0, lastError: null, refreshIntervalMin: 15 });
    const all = await getAll<any>('feeds');
    expect(all).toHaveLength(1);
    expect(all[0].title).toBe('A');
  });

  it('deletes a record', async () => {
    const db = await openDatabase();
    await putRecord('feeds', { id: 2, url: 'https://b.com/feed', title: 'B', description: '', siteUrl: '', iconUrl: '', lastFetchedAt: 0, lastError: null, refreshIntervalMin: 15 });
    await deleteRecord('feeds', 2);
    const all = await getAll<any>('feeds');
    expect(all.find((f) => f.id === 2)).toBeUndefined();
  });

  it('counts records via an index', async () => {
    const db = await openDatabase();
    for (const id of [1, 2, 3]) {
      await putRecord('articles', { id: String(id), feedId: 1, title: `T${id}`, link: `https://x/${id}`, author: null, publishedAt: id, summary: '', fullContent: null, contentType: 'summary', isRead: false, isFavorite: false, imageUrl: null });
    }
    const byFeed = await countIndex('articles', 'feedId', 1);
    expect(byFeed).toBe(3);
  });
});