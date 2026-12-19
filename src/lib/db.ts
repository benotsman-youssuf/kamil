import Dexie, { type EntityTable } from 'dexie';
import type { UIMessage } from 'ai';

interface Page {
  id: number;
  name: string;
  description: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  isPinned?: boolean;
  publishedName?: string;
  publishedSlug?: string;
  publishedTitle?: string;
  publishedPath?: string;
  publishedAt?: string;
}

interface AiChatRecord {
  id: string;
  title: string;
  messages: UIMessage[];
  createdAt: string;
  updatedAt: string;
}

const db = new Dexie('PagesDatabase') as Dexie & {
  pages: EntityTable<
    Page,
    'id' // primary key "id" (for the typings only)
  >;
  aiChats: EntityTable<AiChatRecord, 'id'>;
};

// Schema declaration:
db.version(1).stores({
  pages: '++id, name, description, content, createdAt, updatedAt' // primary key "id" (for the runtime!)
});

db.version(2).stores({
  pages: '++id, name, description, content, createdAt, updatedAt, isPinned'
});

db.version(3).stores({
  pages: '++id, name, description, content, createdAt, updatedAt, isPinned',
  aiChats: 'id, updatedAt, createdAt'
});


export type { Page, AiChatRecord };
export { db };
